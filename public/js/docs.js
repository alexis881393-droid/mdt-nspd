/* =====================================================================
   LXO MDT — Documents officiels : galerie, visionneuse plein écran
   (images + PDF), éditeur avec dépôt de fichiers, impression / PDF
   ===================================================================== */
'use strict';

/* ------------------------------ PDF (pdf.js chargé à la demande) ------------------------------ */
const PDFJS_VERSION = '3.11.174';
let pdfLibPromise = null;
function loadPdfLib() {
  if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
  if (pdfLibPromise) return pdfLibPromise;
  pdfLibPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${PDFJS_VERSION}/pdf.min.js`;
    s.onload = () => {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${PDFJS_VERSION}/pdf.worker.min.js`;
      resolve(window.pdfjsLib);
    };
    s.onerror = () => { pdfLibPromise = null; reject(new Error('Lecteur PDF indisponible (connexion requise).')); };
    document.head.appendChild(s);
  });
  return pdfLibPromise;
}
const PdfCache = {};   // imageId -> promise(pdf)
function openPdf(imageId) {
  if (PdfCache[imageId]) return PdfCache[imageId];
  PdfCache[imageId] = (async () => {
    const [lib, url] = await Promise.all([loadPdfLib(), imageUrl(imageId)]);
    if (!url) throw new Error('Fichier introuvable.');
    const src = url.startsWith('data:')
      ? { data: Uint8Array.from(atob(url.split(',')[1]), (c) => c.charCodeAt(0)) }
      : { url };
    return lib.getDocument(src).promise;
  })().catch((e) => { delete PdfCache[imageId]; throw e; });
  return PdfCache[imageId];
}
async function drawPdfPage(pdf, n, canvas, cssWidth) {
  const page = await pdf.getPage(n);
  const base = page.getViewport({ scale: 1 });
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const vp = page.getViewport({ scale: (cssWidth / base.width) * dpr });
  canvas.width = Math.floor(vp.width);
  canvas.height = Math.floor(vp.height);
  canvas.style.width = `${Math.round(cssWidth)}px`;
  canvas.style.height = `${Math.round(vp.height / dpr)}px`;
  await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
}

/* ------------------------------ Envoi de fichiers ------------------------------ */
const isPdfFile = (f) => f && (f.type === 'application/pdf' || /\.pdf$/i.test(f.name || ''));
async function uploadPdfFile(file) {
  const max = (MDT.boot.images && MDT.boot.images.maxPdfBytes) || 7000000;
  if (file.size > max * 0.72) throw new Error(`PDF trop lourd (${Math.floor(max * 0.72 / 1048576)} Mo max).`);
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  if (String.fromCharCode(...head) !== '%PDF') throw new Error('PDF invalide.');
  return uploadBlob(new Blob([file], { type: 'application/pdf' }), 'pdf');
}
const fmtSize = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} Mo` : `${Math.max(1, Math.round(n / 1024))} Ko`);

/* ------------------------------ Page « Documents officiels » ------------------------------ */
Pages.documents = async (main) => {
  const r = await apiOk('documents:list');
  if (!r) return;
  const docs = r.documents || [];
  const state = { q: '', cat: '' };
  const cats = [...new Set(docs.map((d) => d.category))].sort((a, b) => a.localeCompare(b, 'fr'));
  main.innerHTML = `
    <div class="toolbar">
      <div class="search-box">${icon('search')}<input class="input" placeholder="Rechercher un document…"></div>
      <div class="grow"></div>
      ${r.canCreate ? `<button class="btn primary add">${icon('plus')}Nouveau document</button>` : ''}
    </div>
    <div class="cat-chips"></div>
    <div class="odoc-host"></div>`;
  const host = $('.odoc-host', main);

  const coverHtml = (d) => {
    if (d.cover && d.cover.kind === 'image') return imgTag(d.cover.imageId);
    if (d.cover && d.cover.kind === 'pdf') return '<canvas class="odoc-pdf"></canvas>';
    return `<div class="odoc-ph">${icon('file', 'huge')}</div>`;
  };
  const render = () => {
    const q = state.q.toLowerCase();
    const list = docs.filter((d) => (!state.cat || d.category === state.cat)
      && (!q || `${d.title} ${d.description || ''} ${d.category} ${d.created_by_name || ''}`.toLowerCase().includes(q)));
    $('.cat-chips', main).innerHTML = [`<button class="cat-chip ${state.cat ? '' : 'on'}" data-c="">Tous <span>${docs.length}</span></button>`]
      .concat(cats.map((c) => `<button class="cat-chip ${state.cat === c ? 'on' : ''}" data-c="${esc(c)}">${esc(c)} <span>${docs.filter((d) => d.category === c).length}</span></button>`)).join('');
    $$('.cat-chip', main).forEach((b) => b.onclick = () => { state.cat = b.dataset.c; render(); });
    if (!list.length) { host.innerHTML = `<div class="empty">${docs.length ? 'Aucun résultat.' : 'Aucun document officiel pour le moment.'}</div>`; return; }
    const groups = {};
    list.forEach((d) => { (groups[d.category] = groups[d.category] || []).push(d); });
    host.innerHTML = Object.entries(groups).map(([cat, items]) => `
      <h3 class="section-title">${esc(cat)}</h3>
      <div class="odoc-grid">${items.map((d) => `
        <button class="odoc" data-id="${d.id}">
          <div class="odoc-cover">${coverHtml(d)}
            <span class="odoc-badges">${d.pdfCount ? `<i class="pdf">PDF${d.pdfCount > 1 ? ` ×${d.pdfCount}` : ''}</i>` : ''}${d.fileCount - d.pdfCount > 0 ? `<i>${d.fileCount - d.pdfCount} image${d.fileCount - d.pdfCount > 1 ? 's' : ''}</i>` : ''}${d.hasText ? '<i>Texte</i>' : ''}</span>
          </div>
          <div class="odoc-info"><b>${esc(d.title)}</b>
            ${d.description ? `<span class="odoc-desc">${esc(d.description)}</span>` : ''}
            <span class="muted small">${esc(fmtDate(d.updated_at))} · ${esc(d.updated_by_name || d.created_by_name || '')}</span></div>
        </button>`).join('')}</div>`).join('');
    hydrateImages(host);
    $$('.odoc', host).forEach((b) => b.onclick = () => openDocViewer(Number(b.dataset.id), () => Pages.documents(main)));
    // miniatures PDF (première page), une à la fois
    const pdfCards = list.filter((d) => d.cover && d.cover.kind === 'pdf');
    (async () => {
      for (const d of pdfCards) {
        const canvas = $(`.odoc[data-id="${d.id}"] canvas.odoc-pdf`, host);
        if (!canvas) continue;
        try { const pdf = await openPdf(d.cover.imageId); await drawPdfPage(pdf, 1, canvas, 300); }
        catch (e) { const cover = canvas.parentNode; canvas.remove(); cover.insertAdjacentHTML('afterbegin', `<div class="odoc-ph pdf">${icon('file', 'huge')}<b>PDF</b></div>`); }
      }
    })();
  };
  $('.search-box input', main).addEventListener('input', debounce((e) => { state.q = e.target.value.trim(); render(); }, 150));
  const add = $('.add', main);
  if (add) add.onclick = () => editOfficialDoc(null, [], () => Pages.documents(main), cats);
  render();
};

/* ------------------------------ Visionneuse plein écran ------------------------------ */
function closeDocViewer() {
  const v = $('.dv');
  if (!v) return false;
  v.remove();
  return true;
}

async function openDocViewer(id, onChange) {
  const res = await apiOk('documents:get', { id });
  if (!res) return;
  const doc = res.document;
  const files = res.files || [];
  closeDocViewer();
  const hasText = !!((doc.description && doc.description.trim()) || (doc.content && doc.content.replace(/<[^>]+>/g, '').trim()));
  const items = [];
  if (hasText || !files.length) items.push({ kind: 'text' });
  files.forEach((f) => items.push(f));
  let cur = 0;

  const v = document.createElement('div');
  v.className = 'dv';
  v.innerHTML = `
    <header class="dv-head">
      <div class="dv-title"><h2>${esc(doc.title)}</h2>
        <div class="muted small">${esc(doc.category)} · mis à jour le ${esc(fmtDateTime(doc.updated_at))} par ${esc(doc.updated_by_name || '')}</div></div>
      <div class="dv-actions">
        <button class="btn sm primary" data-a="generate">${icon('file')}Générer</button>
        <button class="btn sm" data-a="print">${icon('print')}Imprimer / PDF</button>
        ${doc.canEdit ? `<button class="btn sm" data-a="edit">${icon('edit')}Modifier</button><button class="btn sm ghost danger-txt" data-a="del">${icon('trash')}</button>` : ''}
        <button class="icon-btn" data-a="close" title="Fermer (Échap)">${icon('x')}</button>
      </div>
    </header>
    <div class="dv-body">
      <aside class="dv-rail ${items.length < 2 ? 'solo' : ''}"></aside>
      <section class="dv-stage"></section>
    </div>`;
  document.body.appendChild(v);
  const rail = $('.dv-rail', v);
  const stage = $('.dv-stage', v);

  rail.innerHTML = items.map((it, i) => `
    <button class="dv-thumb" data-i="${i}">
      <span class="dv-tn">${it.kind === 'text' ? `<span class="dv-ico">${icon('file', 'big')}</span>`
        : it.kind === 'image' ? imgTag(it.imageId) : `<canvas></canvas><b class="dv-pdf">PDF</b>`}</span>
      <small>${esc(it.kind === 'text' ? 'Texte' : (it.name || (it.kind === 'pdf' ? 'Document PDF' : `Image ${i + 1}`)))}</small>
    </button>`).join('');
  hydrateImages(rail);
  items.forEach((it, i) => {
    if (it.kind !== 'pdf') return;
    const canvas = $(`.dv-thumb[data-i="${i}"] canvas`, rail);
    openPdf(it.imageId).then((pdf) => drawPdfPage(pdf, 1, canvas, 120)).catch(() => { canvas.remove(); });
  });
  $$('.dv-thumb', rail).forEach((b) => b.onclick = () => show(Number(b.dataset.i)));

  const toolbar = (inner) => `<div class="dv-tools">${inner}</div>`;

  function showText() {
    stage.innerHTML = `<div class="dv-scroll"><article class="dv-paper">
      <h1>${esc(doc.title)}</h1>
      ${doc.description ? `<p class="dv-desc">${esc(doc.description)}</p>` : ''}
      ${doc.content ? `<div class="dv-rich">${sanitizeHtml(doc.content).replace(/<img[^>]*>/gi, '')}</div>` : ''}
      ${!hasText ? '<p class="muted">Ce document ne contient aucun texte.</p>' : ''}
    </article></div>`;
  }

  function showImage(it) {
    stage.innerHTML = `${toolbar(`<button data-z="out" title="Réduire">−</button><span class="dv-zoom">100 %</span><button data-z="in" title="Agrandir">+</button><button data-z="fit" title="Ajuster">${icon('search')}</button>`)}
      <div class="dv-img"><img alt="" draggable="false"></div>`;
    const wrap = $('.dv-img', stage);
    const img = $('img', wrap);
    let z = 1, x = 0, y = 0;
    const apply = () => {
      img.style.transform = `translate(${x}px, ${y}px) scale(${z})`;
      $('.dv-zoom', stage).textContent = `${Math.round(z * 100)} %`;
    };
    const setZoom = (nz, cx, cy) => {
      nz = Math.max(1, Math.min(8, nz));
      const r = wrap.getBoundingClientRect();
      const px = (cx ?? r.left + r.width / 2) - (r.left + r.width / 2);
      const py = (cy ?? r.top + r.height / 2) - (r.top + r.height / 2);
      x = px - (px - x) * (nz / z);
      y = py - (py - y) * (nz / z);
      z = nz;
      if (z === 1) { x = 0; y = 0; }
      apply();
    };
    imageUrl(it.imageId).then((u) => { img.src = u || ''; });
    wrap.addEventListener('wheel', (e) => { e.preventDefault(); setZoom(z * (e.deltaY < 0 ? 1.18 : 1 / 1.18), e.clientX, e.clientY); }, { passive: false });
    wrap.addEventListener('dblclick', (e) => setZoom(z > 1 ? 1 : 2.5, e.clientX, e.clientY));
    let drag = null;
    wrap.addEventListener('mousedown', (e) => { if (z > 1) { drag = { x: e.clientX - x, y: e.clientY - y }; wrap.classList.add('grab'); } });
    window.addEventListener('mousemove', function mv(e) {
      if (!wrap.isConnected) { window.removeEventListener('mousemove', mv); return; }
      if (drag) { x = e.clientX - drag.x; y = e.clientY - drag.y; apply(); }
    });
    window.addEventListener('mouseup', function up() {
      if (!wrap.isConnected) { window.removeEventListener('mouseup', up); return; }
      drag = null; wrap.classList.remove('grab');
    });
    $$('.dv-tools button', stage).forEach((b) => b.onclick = () => {
      if (b.dataset.z === 'in') setZoom(z * 1.4); else if (b.dataset.z === 'out') setZoom(z / 1.4); else setZoom(1);
    });
    apply();
  }

  async function showPdf(it) {
    stage.innerHTML = `${toolbar('<button data-z="out" title="Réduire">−</button><span class="dv-zoom">100 %</span><button data-z="in" title="Agrandir">+</button><span class="dv-pg"></span>')}
      <div class="dv-scroll pdf"><div class="dv-pages"><div class="loading-row">Chargement du PDF…</div></div></div>`;
    const scroll = $('.dv-scroll', stage);
    const pagesBox = $('.dv-pages', stage);
    let pdf;
    try { pdf = await openPdf(it.imageId); } catch (e) {
      pagesBox.innerHTML = `<div class="empty">${esc(e.message || 'Lecture du PDF impossible.')}</div>`;
      return;
    }
    if (!stage.contains(pagesBox)) return;
    let zoom = 1;
    const baseWidth = () => Math.min(1100, Math.max(320, scroll.clientWidth - 48));
    const first = await pdf.getPage(1);
    const ratio = first.getViewport({ scale: 1 }).height / first.getViewport({ scale: 1 }).width;
    pagesBox.innerHTML = '';
    const wraps = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const w = document.createElement('div');
      w.className = 'dv-page';
      w.dataset.n = n;
      w.innerHTML = '<canvas></canvas>';
      pagesBox.appendChild(w);
      wraps.push(w);
    }
    const size = () => { wraps.forEach((w) => { w.style.width = `${baseWidth() * zoom}px`; w.style.minHeight = `${baseWidth() * zoom * ratio}px`; w.dataset.done = ''; }); };
    const paint = (w) => {
      if (w.dataset.done === String(zoom)) return;
      w.dataset.done = String(zoom);
      drawPdfPage(pdf, Number(w.dataset.n), $('canvas', w), baseWidth() * zoom).then(() => { w.style.minHeight = ''; }).catch(() => { w.dataset.done = ''; });
    };
    const io = new IntersectionObserver((entries) => entries.forEach((en) => { if (en.isIntersecting) paint(en.target); }), { root: scroll, rootMargin: '600px 0px' });
    const observe = () => { wraps.forEach((w) => { io.unobserve(w); io.observe(w); }); };
    size(); observe();
    $('.dv-pg', stage).textContent = `${pdf.numPages} page${pdf.numPages > 1 ? 's' : ''}`;
    scroll.addEventListener('scroll', debounce(() => {
      const mid = scroll.scrollTop + scroll.clientHeight / 3;
      const w = wraps.find((x) => x.offsetTop + x.offsetHeight > mid) || wraps[wraps.length - 1];
      $('.dv-pg', stage).textContent = `Page ${w.dataset.n} / ${pdf.numPages}`;
    }, 60));
    const setZoom = (nz) => {
      zoom = Math.max(0.5, Math.min(3, nz));
      $('.dv-zoom', stage).textContent = `${Math.round(zoom * 100)} %`;
      size(); observe();
    };
    $$('.dv-tools button', stage).forEach((b) => b.onclick = () => setZoom(zoom * (b.dataset.z === 'in' ? 1.25 : 0.8)));
    scroll.addEventListener('wheel', (e) => { if (e.ctrlKey) { e.preventDefault(); setZoom(zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12)); } }, { passive: false });
  }

  function show(i) {
    cur = (i + items.length) % items.length;
    $$('.dv-thumb', rail).forEach((b) => b.classList.toggle('on', Number(b.dataset.i) === cur));
    const it = items[cur];
    if (it.kind === 'text') showText(); else if (it.kind === 'image') showImage(it); else showPdf(it);
  }
  v._next = (d) => { if (items.length > 1) show(cur + d); };

  const generate = async (b, autoPrint) => {
    b.disabled = true;
    const g = await apiOk('documents:generate', { id });
    b.disabled = false;
    if (g) Reader.open(g.doc, { autoPrint });
  };
  const act = {
    close: () => closeDocViewer(),
    generate: (b) => generate(b, false),
    print: (b) => generate(b, true),
    edit: () => { closeDocViewer(); editOfficialDoc(doc, files, () => { if (onChange) onChange(); openDocViewer(id, onChange); }); },
    del: async () => {
      if (await confirmBox('Supprimer définitivement ce document et ses fichiers ?', 'Supprimer', true) && await apiOk('documents:delete', { id: doc.id }, 'Document supprimé.')) {
        closeDocViewer();
        if (onChange) onChange();
      }
    },
  };
  $$('[data-a]', v).forEach((b) => b.onclick = () => act[b.dataset.a](b));
  show(0);
}

/* ------------------------------ Éditeur (texte + dépôt de fichiers) ------------------------------ */
function editOfficialDoc(doc, existingFiles, onSaved, knownCats) {
  const files = (existingFiles || []).map((f) => ({ imageId: f.imageId, kind: f.kind, name: f.name || '', size: f.size || 0 }));
  const cats = knownCats || [];
  const body = document.createElement('div');
  body.className = 'form-grid';
  body.innerHTML = `
    <label class="field"><span>Titre *</span><input class="input" id="od-title" maxlength="140" value="${esc(doc ? doc.title : '')}"></label>
    <label class="field"><span>Catégorie</span><input class="input" id="od-cat" maxlength="60" list="od-cats" value="${esc(doc ? doc.category : 'Général')}"><datalist id="od-cats">${cats.map((c) => `<option value="${esc(c)}">`).join('')}</datalist></label>
    <label class="field full"><span>Description courte (affichée sur la carte)</span><input class="input" id="od-desc" maxlength="500" value="${esc(doc ? doc.description || '' : '')}"></label>
    <div class="field full"><span>Fichiers — images et PDF</span>
      <div class="od-drop" tabindex="0">${icon('plus', 'big')}
        <div><b>Déposez vos images et PDF ici</b><br><span class="muted small">ou cliquez pour choisir · CTRL+V pour coller une image · PDF jusqu’à 5 Mo</span></div>
        <input type="file" accept="image/*,application/pdf" multiple hidden></div>
      <div class="od-files"></div></div>
    <div class="field full"><span>Texte (optionnel)</span><div class="ed"></div></div>`;
  const modal = openModal({
    title: doc ? 'Modifier le document' : 'Nouveau document', size: 'lg', body, backdropClose: false,
    buttons: [{ label: 'Enregistrer', cls: 'primary', onClick: async (m) => {
      const title = $('#od-title', body).value.trim();
      if (title.length < 2) return toast('Titre requis.', 'error');
      if (busy) return toast('Envoi des fichiers en cours…', 'error');
      m.busy(true);
      const r = await apiOk('documents:save', {
        id: doc && doc.id, title, category: $('#od-cat', body).value, description: $('#od-desc', body).value,
        content: ed.get(), files: files.map((f) => ({ imageId: f.imageId, name: f.name, size: f.size })),
      }, 'Document enregistré.');
      m.busy(false);
      if (r) { m.close(); if (onSaved) onSaved(r.id); }
    } }],
  });
  const ed = RichEditor($('.ed', body), doc ? doc.content : '', { minHeight: 160, images: false });
  let busy = 0;
  const list = $('.od-files', body);
  const drawFiles = () => {
    list.innerHTML = files.map((f, i) => `
      <div class="od-file" data-i="${i}">
        <div class="od-tn">${f.kind === 'pdf' ? '<b class="pdf">PDF</b>' : imgTag(f.imageId)}</div>
        <input class="input sm" value="${esc(f.name)}" placeholder="Nom du fichier" maxlength="160">
        <span class="muted small">${f.size ? fmtSize(f.size) : ''}</span>
        <button class="icon-btn sm" data-m="up" ${i === 0 ? 'disabled' : ''} title="Monter">${icon('left')}</button>
        <button class="icon-btn sm" data-m="down" ${i === files.length - 1 ? 'disabled' : ''} title="Descendre">${icon('chevron')}</button>
        <button class="icon-btn sm" data-m="rm" title="Retirer">${icon('x')}</button>
      </div>`).join('');
    hydrateImages(list);
    $$('.od-file', list).forEach((row) => {
      const i = Number(row.dataset.i);
      $('input', row).oninput = (e) => { files[i].name = e.target.value; };
      $$('[data-m]', row).forEach((b) => b.onclick = () => {
        if (b.dataset.m === 'rm') files.splice(i, 1);
        else { const j = b.dataset.m === 'up' ? i - 1 : i + 1; [files[i], files[j]] = [files[j], files[i]]; }
        drawFiles();
      });
    });
  };
  const addFiles = async (fl) => {
    const drop = $('.od-drop', body);
    for (const f of [...fl]) {
      const pdf = isPdfFile(f);
      if (!pdf && !/^image\//.test(f.type)) { toast(`${f.name || 'Fichier'} : format non pris en charge.`, 'error'); continue; }
      busy++; drop.classList.add('loading');
      try {
        const id = pdf ? await uploadPdfFile(f) : await uploadImageFile(f);
        files.push({ imageId: id, kind: pdf ? 'pdf' : 'image', name: (f.name || '').replace(/\.[^.]+$/, ''), size: f.size || 0 });
        drawFiles();
      } catch (err) { toast(err.message, 'error'); }
      busy--; if (!busy) drop.classList.remove('loading');
    }
  };
  const drop = $('.od-drop', body);
  const input = $('input[type=file]', drop);
  drop.onclick = () => input.click();
  input.onchange = () => { addFiles(input.files); input.value = ''; };
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); addFiles(e.dataTransfer.files); });
  drop.addEventListener('paste', (e) => {
    const f = clipboardImage(e);
    if (f) { e.preventDefault(); addFiles([f]); }
  });
  drawFiles();
  return modal;
}
