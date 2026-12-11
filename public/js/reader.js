/* =====================================================================
   LXO MDT — liseuse : affiche un document généré en feuilles A4
   (en-tête officiel, pagination auto, tableaux coupés par lignes,
   annexes photos) ; impression / export PDF par le navigateur
   ===================================================================== */
'use strict';

const Reader = (() => {
  const PAGE_H = 1123;
  const OK_TAGS = new Set(['B', 'I', 'U', 'STRONG', 'EM', 'P', 'DIV', 'BR', 'SPAN', 'UL', 'OL', 'LI', 'H1', 'H2', 'H3', 'HR', 'FONT', 'S', 'STRIKE', 'SUB', 'SUP',
    'TABLE', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'TD', 'TH', 'BLOCKQUOTE', 'SMALL', 'MARK']);
  const DROP = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'LINK', 'META', 'TEMPLATE', 'IMG']);
  const OK_STYLE = ['text-align', 'font-size', 'font-weight', 'font-style', 'text-decoration', 'text-decoration-line', 'color', 'background-color'];
  const OK_CLASS = new Set(['lx-kv', 'lx-sec', 'lx-tot', 'lx-note', 'lx-muted', 'lx-callout', 'lx-center', 'lx-sigzone']);
  const ACCENTS = { marine: '#1f3a5f' };
  const HEADINGS = /^H[1-3]$/;

  const e = (v) => String(v ?? '').replace(/[&<>'"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[c]));
  const longDate = (ts) => new Date((ts || Date.now() / 1000) * 1000).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  const accColor = (a) => (/^#[0-9a-f]{6}$/i.test(a || '') ? a : ACCENTS.marine);

  function fingerprint(str) {
    let h1 = 0x811c9dc5, h2 = 0x1b873593;
    for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619); h2 = Math.imul(h2 ^ c, 2246822507); }
    return ((h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0')).toUpperCase().replace(/(.{4})/g, '$1 ').trim();
  }

  function walk(src, dst) {
    src.childNodes.forEach((n) => {
      if (n.nodeType === 3) { dst.appendChild(document.createTextNode(n.textContent)); return; }
      if (n.nodeType !== 1 || DROP.has(n.tagName)) return;
      if (!OK_TAGS.has(n.tagName)) { walk(n, dst); return; }
      const el = document.createElement(n.tagName);
      const cls = (n.getAttribute('class') || '').split(/\s+/).filter((c) => OK_CLASS.has(c));
      if (cls.length) el.className = cls.join(' ');
      if (n.tagName === 'TD' || n.tagName === 'TH') {
        ['colspan', 'rowspan'].forEach((a) => { const v = n.getAttribute(a); if (/^\d{1,2}$/.test(v || '')) el.setAttribute(a, v); });
      }
      OK_STYLE.forEach((p) => {
        const v = n.style && n.style.getPropertyValue(p);
        if (v && /^[#\w\s%.,()\-]+$/.test(v)) el.style.setProperty(p, v);
      });
      if (n.tagName === 'FONT') {
        const sz = n.getAttribute('size'); if (/^[1-7]$/.test(sz || '')) el.setAttribute('size', sz);
        const col = n.getAttribute('color'); if (/^#?[\w]+$/.test(col || '')) el.setAttribute('color', col);
      }
      dst.appendChild(el);
      walk(n, el);
    });
  }
  function sanitize(html) {
    const parsed = new DOMParser().parseFromString(`<body>${html || ''}</body>`, 'text/html');
    const out = document.createElement('div');
    walk(parsed.body, out);
    return out.innerHTML;
  }

  /* ---------------------------- Feuille A4 ---------------------------- */
  function buildPaper(doc, model, idx, total) {
    const st = doc.settings || {};
    const p = document.createElement('section');
    p.className = 'lr-paper';
    p.style.setProperty('--acc', accColor(st.accent));
    const ref = doc.ref || '';
    const entity = st.entity || 'Document officiel';
    let head;
    if (idx === 0) {
      head = `<div class="lr-letterhead">
          <div class="lr-id"><div class="lr-emblem">${e(st.emblem || '★')}</div>
            <div><b>${e(entity)}</b><small>${e(st.subtitle || '')}</small>${st.motto ? `<em>${e(st.motto)}</em>` : ''}</div></div>
          <div class="lr-meta"><strong>${e(ref)}</strong><br>Établi le ${longDate(doc.created)}${st.issuer ? `<br>Par ${e(st.issuer)}` : ''}</div>
        </div>
        <div class="lr-title">${st.docType ? `<div class="lr-kind">${e(st.docType)}</div>` : ''}<h1>${e(doc.title || '')}</h1><div class="lr-rule">◆</div></div>`;
    } else {
      head = `<div class="lr-run"><span><b>${e(entity)}</b> — ${e(doc.title || '')}</span><span>${e(ref)}</span></div>`;
    }
    const fp = fingerprint(`${ref}|${doc.title}|${doc.ownerName || ''}|${doc.created}`);
    p.innerHTML = `<div class="lr-head">${head}</div><div class="lr-body"></div>
      <div class="lr-foot"><span>${e(entity)} — ${e(ref)} · Empreinte ${fp}</span><span>Page <span class="lr-n">${idx + 1}</span> / <span class="lr-t">${total}</span></span></div>`;
    const body = $('.lr-body', p);
    if (model.type === 'text') {
      body.innerHTML = sanitize(model.html) || '<p><br></p>';
    } else if (model.type === 'image') {
      body.classList.add('media');
      if (model.src) { const img = document.createElement('img'); img.src = model.src; body.appendChild(img); }
      else if (model.imageId) { body.innerHTML = imgTag(model.imageId); hydrateImages(body); }
    } else if (model.type === 'gallery') {
      // Planche de 1 à 4 photos : la grille s'adapte au nombre, chaque photo garde ses proportions
      const items = (model.items || []).slice(0, 4);
      body.classList.add('gallery', `g${Math.max(1, items.length)}`);
      body.innerHTML = `<h2>${e(model.title || '')}</h2><div class="lr-grid">${items.map((it) => `<figure class="lr-fig"><div class="lr-ph">${imgTag(it.imageId)}</div>${it.caption ? `<figcaption>${e(it.caption)}</figcaption>` : ''}</figure>`).join('')}</div>`;
      hydrateImages(body);
    }
    return p;
  }

  /* ---------------------------- Pagination A4 ---------------------------- */
  function paginateText(doc, model, startIdx, host) {
    const pages = [];
    const idx = () => startIdx + pages.length;
    let paper, body;
    const fresh = () => {
      paper = buildPaper(doc, { type: 'text', html: '' }, idx(), 1);
      body = $('.lr-body', paper);
      body.innerHTML = '';
      host.innerHTML = '';
      host.appendChild(paper);
    };
    const fits = () => body.scrollHeight <= body.clientHeight + 1;
    const isEmpty = () => body.childNodes.length === 0;
    const flush = () => {
      let carry = null;
      const last = body.lastElementChild;
      if (last && HEADINGS.test(last.tagName) && body.children.length > 1) { carry = last; body.removeChild(last); }
      pages.push({ type: 'text', html: body.innerHTML });
      fresh();
      if (carry) body.appendChild(carry);
    };

    const splitTable = (table) => {
      const head = table.querySelector('thead');
      const foot = table.querySelector('tfoot');
      const rows = [...table.querySelectorAll('tbody > tr, :scope > tr')];
      const newShell = () => {
        const t = table.cloneNode(false);
        if (head) t.appendChild(head.cloneNode(true));
        const tb = document.createElement('tbody');
        t.appendChild(tb);
        return { t, tb };
      };
      let shell = newShell();
      body.appendChild(shell.t);
      rows.forEach((row) => {
        shell.tb.appendChild(row.cloneNode(true));
        if (fits()) return;
        shell.tb.removeChild(shell.tb.lastChild);
        if (!shell.tb.children.length) {
          body.removeChild(shell.t);
          if (!isEmpty()) flush();
          shell = newShell();
          body.appendChild(shell.t);
          shell.tb.appendChild(row.cloneNode(true));
          return;
        }
        flush();
        shell = newShell();
        body.appendChild(shell.t);
        shell.tb.appendChild(row.cloneNode(true));
      });
      if (foot) {
        const f = foot.cloneNode(true);
        shell.t.appendChild(f);
        if (!fits()) { shell.t.removeChild(f); flush(); const s2 = newShell(); body.appendChild(s2.t); s2.t.appendChild(f); }
      }
    };
    const splitList = (list) => {
      let shell = list.cloneNode(false);
      body.appendChild(shell);
      [...list.children].forEach((li) => {
        shell.appendChild(li.cloneNode(true));
        if (fits()) return;
        shell.removeChild(shell.lastChild);
        if (!shell.children.length) body.removeChild(shell);
        if (!isEmpty()) flush();
        shell = list.cloneNode(false);
        body.appendChild(shell);
        shell.appendChild(li.cloneNode(true));
      });
    };
    const splitText = (block) => {
      const atoms = [];
      block.childNodes.forEach((n) => {
        if (n.nodeType === 3) n.textContent.split(/(\s+)/).forEach((w) => { if (w) atoms.push(document.createTextNode(w)); });
        else atoms.push(n);
      });
      let shell = block.cloneNode(false);
      body.appendChild(shell);
      atoms.forEach((a) => {
        shell.appendChild(a.cloneNode(true));
        if (fits()) return;
        shell.removeChild(shell.lastChild);
        if (!shell.childNodes.length) body.removeChild(shell);
        if (!isEmpty()) flush();
        shell = block.cloneNode(false);
        body.appendChild(shell);
        shell.appendChild(a.cloneNode(true));
      });
    };
    const place = (node) => {
      const copy = node.cloneNode(true);
      body.appendChild(copy);
      if (fits()) return;
      body.removeChild(copy);
      const keep = HEADINGS.test(node.tagName) || (node.tagName === 'TABLE' && node.querySelectorAll('tr').length <= 8);
      if (keep && !isEmpty()) {
        flush();
        body.appendChild(node.cloneNode(true));
        if (fits()) return;
        body.removeChild(body.lastChild);
      }
      if (node.tagName === 'TABLE') splitTable(node);
      else if (node.tagName === 'UL' || node.tagName === 'OL') splitList(node);
      else if (node.tagName === 'HR') { if (!isEmpty()) flush(); }
      else splitText(node);
    };

    const src = document.createElement('div');
    src.innerHTML = sanitize(model.html);
    let wrap = null;
    [...src.childNodes].forEach((n) => {
      const block = n.nodeType === 1 && /^(P|DIV|UL|OL|H1|H2|H3|HR|TABLE|BLOCKQUOTE)$/.test(n.tagName);
      if (block) { wrap = null; return; }
      if (n.nodeType === 3 && !n.textContent.trim()) return;
      if (!wrap) { wrap = document.createElement('p'); src.insertBefore(wrap, n); }
      wrap.appendChild(n);
    });
    fresh();
    [...src.children].forEach(place);
    pages.push({ type: 'text', html: body.innerHTML });
    return pages;
  }

  function paginate(doc) {
    const host = document.createElement('div');
    host.className = 'lr-measure';
    document.body.appendChild(host);
    const out = [];
    try {
      doc.pages.forEach((m) => {
        if (m.type === 'text' && m.auto) out.push(...paginateText(doc, m, out.length, host));
        else out.push(m);
      });
    } finally { host.remove(); }
    return out;
  }

  /* ---------------------------- Liseuse ---------------------------- */
  let current = null;

  function close() {
    if (!current) return false;
    current.el.remove();
    current = null;
    return true;
  }

  function open(doc, opts) {
    opts = opts || {};
    close();
    const el = document.createElement('div');
    el.className = 'lr';
    el.innerHTML = `
      <header class="lr-bar">
        <div class="lr-info"><b>${e(doc.title)}</b><span class="muted small lr-sub"></span></div>
        <div class="lr-tools">
          <button class="icon-btn" data-z="out" title="Réduire">−</button><span class="lr-zoom"></span><button class="icon-btn" data-z="in" title="Agrandir">+</button>
          <button class="icon-btn" data-z="fit" title="Page entière">${icon('search')}</button>
        </div>
        <div class="lr-actions">
          <button class="btn primary sm" data-a="print" disabled>${icon('print')}Imprimer / PDF</button>
          <button class="icon-btn" data-a="close" title="Fermer (Échap)">${icon('x')}</button>
        </div>
      </header>
      <div class="lr-scroll"><div class="lr-pages"><div class="loading-row">Mise en page…</div></div></div>`;
    document.body.appendChild(el);
    current = { el };
    const scroll = $('.lr-scroll', el);
    const box = $('.lr-pages', el);
    let zoom = 1;
    const fit = () => Math.max(0.4, Math.min(1.2, (window.innerHeight - 90) / PAGE_H));
    const setZoom = (z) => {
      zoom = Math.max(0.4, Math.min(2, z));
      box.style.zoom = zoom;
      $('.lr-zoom', el).textContent = `${Math.round(zoom * 100)} %`;
    };
    $$('[data-z]', el).forEach((b) => b.onclick = () => setZoom(b.dataset.z === 'fit' ? fit() : zoom * (b.dataset.z === 'in' ? 1.2 : 1 / 1.2)));
    $('[data-a=close]', el).onclick = close;
    // Impression du navigateur (feuilles A4, « Enregistrer en PDF » possible)
    const printBtn = $('[data-a=print]', el);
    // une image MDT est prête quand son vrai fichier (pas le pixel d'attente) est chargé
    const loaded = (img) => img.complete && (!img.dataset.img || img.naturalWidth > 1 || img.classList.contains('broken'));
    const imagesReady = () => Promise.all($$('img', box).map((img) => (loaded(img) ? null : new Promise((r) => {
      const t = setInterval(() => { if (loaded(img)) { clearInterval(t); r(); } }, 150);
      setTimeout(() => { clearInterval(t); r(); }, 8000);
    }))));
    const doPrint = async () => {
      printBtn.disabled = true;
      await imagesReady();
      document.body.classList.add('printing');
      const z = box.style.zoom;
      box.style.zoom = 1;
      const done = () => { document.body.classList.remove('printing'); box.style.zoom = z; printBtn.disabled = false; window.removeEventListener('afterprint', done); };
      window.addEventListener('afterprint', done);
      window.print();
      setTimeout(() => { if (document.body.classList.contains('printing')) done(); }, 1500);
    };
    printBtn.onclick = doPrint;

    // mise en page après affichage (les polices doivent être prêtes pour mesurer juste)
    const ready = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    ready.then(() => new Promise((r) => requestAnimationFrame(r))).then(() => {
      if (!current || current.el !== el) return;
      const pages = paginate(doc);
      box.innerHTML = '';
      pages.forEach((m, i) => box.appendChild(buildPaper(doc, m, i, pages.length)));
      $('.lr-sub', el).textContent = `${doc.ref || ''} · ${pages.length} page${pages.length > 1 ? 's' : ''}`;
      setZoom(fit());
      scroll.scrollTop = 0;
      printBtn.disabled = false;
      if (opts.autoPrint) doPrint();
    });
    return { close };
  }

  return { open, close, isOpen: () => !!current };
})();
