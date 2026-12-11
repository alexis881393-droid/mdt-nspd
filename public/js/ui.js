/* =====================================================================
   LXO MDT — composants : fenêtres, éditeur riche, sélecteurs, photos
   ===================================================================== */
'use strict';

const ICONS = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  users: '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6"/><path d="M16 4a4 4 0 0 1 0 8M22 21c0-3-2-5-4-6"/>',
  book: '<path d="M4 4h11a3 3 0 0 1 3 3v14H7a3 3 0 0 1-3-3z"/><path d="M4 18a3 3 0 0 1 3-3h11"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  file: '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/>',
  gun: '<path d="M3 9h15l3-2v4h-6l-1 3h-4l-1 4H5l1-5H3z"/>',
  scale: '<path d="M12 3v18M5 21h14M6 7h12M6 7l-3 7h6zM18 7l-3 7h6z"/>',
  watch: '<rect x="7" y="6" width="10" height="12" rx="3"/><path d="M9 6l1-3h4l1 3M9 18l1 3h4l1-3"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  car: '<path d="M5 17h14M3 13l2-6h14l2 6v5h-3v-2H6v2H3z"/><circle cx="7.5" cy="13.5" r="1"/><circle cx="16.5" cy="13.5" r="1"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v12H4z"/><circle cx="12" cy="13" r="4"/>',
  stamp: '<path d="M9 3h6l-1 8h-4zM5 15h14v3H5zM4 21h16"/>',
  calc: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 12h2M14 12h2M8 16h2M14 16h2"/>',
  gavel: '<path d="M14 4l6 6M11 7l6 6M8 10l6-6M10 12l-7 7"/><path d="M13 21h8"/>',
  folder: '<path d="M3 6a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  medical: '<path d="M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7z"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
  logout: '<path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 17l-5-5 5-5M5 12h11"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  dots: '<circle cx="12" cy="5" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="12" cy="19" r="1.4"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  chevron: '<path d="M9 6l6 6-6 6"/>',
  left: '<path d="M15 6l-6 6 6 6"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
  pin: '<path d="M12 21s-7-6-7-12a7 7 0 0 1 14 0c0 6-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
  print: '<path d="M7 9V3h10v6M7 17H4v-7h16v7h-3M7 14h10v7H7z"/>',
  sanction: '<path d="M12 3l9 16H3z"/><path d="M12 9v4M12 16v.5"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
};
const icon = (name, cls) => `<svg class="ico ${cls || ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ''}</svg>`;

/* ------------------------------ Fenêtres ------------------------------ */
const ModalStack = [];
function openModal(opts) {
  const wrap = document.createElement('div');
  wrap.className = 'modal-wrap';
  wrap.innerHTML = `
    <div class="modal ${opts.size || ''}">
      <div class="modal-head">
        <div class="modal-title">${opts.title || ''}</div>
        <button class="icon-btn modal-x" title="Fermer">${icon('x')}</button>
      </div>
      <div class="modal-body"></div>
      ${opts.footer === false ? '' : '<div class="modal-foot"></div>'}
    </div>`;
  const body = $('.modal-body', wrap);
  if (typeof opts.body === 'string') body.innerHTML = opts.body; else if (opts.body) body.appendChild(opts.body);
  const foot = $('.modal-foot', wrap);
  const api = {
    el: wrap, body, foot,
    close() {
      const i = ModalStack.indexOf(api);
      if (i >= 0) ModalStack.splice(i, 1);
      wrap.remove();
      if (opts.onClose) opts.onClose();
    },
    setTitle(t) { $('.modal-title', wrap).innerHTML = t; },
    busy(on) { $$('.modal-foot button', wrap).forEach((b) => { b.disabled = !!on; }); },
  };
  if (foot && opts.buttons) {
    opts.buttons.forEach((b) => {
      const btn = document.createElement('button');
      btn.className = `btn ${b.cls || ''}`;
      btn.innerHTML = b.label;
      btn.addEventListener('click', () => b.onClick(api, btn));
      foot.appendChild(btn);
    });
  }
  $('.modal-x', wrap).addEventListener('click', () => api.close());
  wrap.addEventListener('mousedown', (e) => { if (e.target === wrap && opts.backdropClose !== false) api.close(); });
  document.body.appendChild(wrap);
  ModalStack.push(api);
  hydrateImages(wrap);
  return api;
}
function closeTopModal() {
  const top = ModalStack[ModalStack.length - 1];
  if (top) { top.close(); return true; }
  return false;
}
function confirmBox(message, label, danger) {
  return new Promise((resolve) => {
    let done = false;
    const m = openModal({
      title: 'Confirmation', size: 'sm', body: `<p class="confirm-text">${esc(message)}</p>`,
      onClose: () => { if (!done) resolve(false); },
      buttons: [
        { label: 'Annuler', cls: 'ghost', onClick: (api) => api.close() },
        { label: label || 'Confirmer', cls: danger ? 'danger' : 'primary', onClick: (api) => { done = true; resolve(true); api.close(); } },
      ],
    });
    return m;
  });
}
function promptBox(title, label, value, multiline) {
  return new Promise((resolve) => {
    let done = false;
    const field = multiline ? `<textarea class="input" rows="4" id="pb">${esc(value || '')}</textarea>` : `<input class="input" id="pb" value="${esc(value || '')}">`;
    openModal({
      title, size: 'sm', body: `<label class="field"><span>${esc(label)}</span>${field}</label>`,
      onClose: () => { if (!done) resolve(null); },
      buttons: [
        { label: 'Annuler', cls: 'ghost', onClick: (api) => api.close() },
        { label: 'Valider', cls: 'primary', onClick: (api) => { done = true; resolve($('#pb', api.el).value); api.close(); } },
      ],
    });
  });
}

/* ------------------------------ Menu ⋮ ------------------------------ */
function popMenu(anchor, items) {
  $$('.pop-menu').forEach((m) => m.remove());
  const menu = document.createElement('div');
  menu.className = 'pop-menu';
  items.filter(Boolean).forEach((it) => {
    const b = document.createElement('button');
    b.className = it.danger ? 'danger' : '';
    b.innerHTML = `${it.icon ? icon(it.icon) : ''}<span>${esc(it.label)}</span>`;
    b.addEventListener('click', (e) => { e.stopPropagation(); menu.remove(); it.onClick(); });
    menu.appendChild(b);
  });
  document.body.appendChild(menu);
  const r = anchor.getBoundingClientRect();
  const w = menu.offsetWidth;
  menu.style.top = `${Math.min(window.innerHeight - menu.offsetHeight - 8, r.bottom + 4)}px`;
  menu.style.left = `${Math.max(8, Math.min(window.innerWidth - w - 8, r.right - w))}px`;
  setTimeout(() => document.addEventListener('mousedown', function off(e) {
    if (!menu.contains(e.target)) { menu.remove(); document.removeEventListener('mousedown', off); }
  }), 0);
}

/* ------------------------------ Pagination ------------------------------ */
function pager(total, page, size, onPage) {
  const pages = Math.max(1, Math.ceil(total / size));
  const el = document.createElement('div');
  el.className = 'pager';
  if (pages <= 1) return el;
  const add = (label, p, active, disabled) => {
    const b = document.createElement('button');
    b.className = `pg ${active ? 'active' : ''}`;
    b.innerHTML = label;
    b.disabled = !!disabled;
    b.addEventListener('click', () => onPage(p));
    el.appendChild(b);
  };
  add(icon('left'), page - 1, false, page <= 0);
  const from = Math.max(0, Math.min(page - 2, pages - 5));
  for (let i = from; i < Math.min(pages, from + 5); i++) add(String(i + 1), i, i === page);
  add(icon('chevron'), page + 1, false, page >= pages - 1);
  return el;
}

/* ------------------------------ Éditeur riche ------------------------------ */
const EDITOR_COLORS = ['#e5e9f2', '#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7', '#ec4899', '#94a3b8'];
function RichEditor(host, html, opts) {
  opts = opts || {};
  host.classList.add('rich');
  host.innerHTML = `
    <div class="rich-bar">
      <button data-c="bold" title="Gras"><b>B</b></button>
      <button data-c="italic" title="Italique"><i>I</i></button>
      <button data-c="underline" title="Souligné"><u>U</u></button>
      <button data-c="strikeThrough" title="Barré"><s>S</s></button>
      <span class="sep"></span>
      <button data-c="insertUnorderedList" title="Liste">•≡</button>
      <button data-c="insertOrderedList" title="Liste numérotée">1≡</button>
      <span class="sep"></span>
      <button data-c="undo" title="Annuler">↶</button>
      <button data-c="redo" title="Rétablir">↷</button>
      <span class="sep"></span>
      <button data-b="H1">H1</button><button data-b="H2">H2</button><button data-b="H3">H3</button><button data-b="P" title="Paragraphe">¶</button>
      <span class="sep"></span>
      <span class="rich-colors">${EDITOR_COLORS.map((c) => `<button data-color="${c}" style="background:${c}" title="Couleur"></button>`).join('')}</span>
      <span class="sep"></span>
      <button data-link title="Lien">🔗</button>
      <button data-c="justifyLeft" title="Aligner à gauche">⇤</button>
      <button data-c="justifyCenter" title="Centrer">↔</button>
      <button data-c="justifyRight" title="Aligner à droite">⇥</button>
      <button data-table title="Tableau">▦</button>
      <button data-c="removeFormat" title="Effacer la mise en forme">⨯</button>
    </div>
    <div class="rich-area" contenteditable="true" spellcheck="false"></div>`;
  const area = $('.rich-area', host);
  area.innerHTML = sanitizeHtml(html || '');
  if (opts.minHeight) area.style.minHeight = `${opts.minHeight}px`;
  if (opts.placeholder) area.dataset.ph = opts.placeholder;
  hydrateImages(area);
  const keepFocus = (e) => e.preventDefault();
  $$('.rich-bar button', host).forEach((b) => b.addEventListener('mousedown', keepFocus));
  $('.rich-bar', host).addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    area.focus();
    if (b.dataset.c) document.execCommand(b.dataset.c, false, null);
    else if (b.dataset.b) document.execCommand('formatBlock', false, `<${b.dataset.b}>`);
    else if (b.dataset.color) document.execCommand('foreColor', false, b.dataset.color);
    else if (b.hasAttribute('data-link')) {
      const sel = window.getSelection();
      const range = sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null;
      const url = await promptBox('Insérer un lien', 'Adresse (https://…)', 'https://');
      if (url && /^https?:\/\//i.test(url)) {
        area.focus();
        if (range) { sel.removeAllRanges(); sel.addRange(range); }
        document.execCommand('createLink', false, url);
      }
    } else if (b.hasAttribute('data-table')) {
      const cells = '<td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td>';
      document.execCommand('insertHTML', false, `<table><tbody><tr>${cells}</tr><tr>${cells}</tr><tr>${cells}</tr></tbody></table><p><br></p>`);
    }
    fire();
  });
  let onChange = opts.onChange || null;
  const fire = () => { if (onChange) onChange(); };
  area.addEventListener('input', fire);
  area.addEventListener('paste', async (e) => {
    const file = clipboardImage(e);
    if (file) {
      e.preventDefault();
      if (opts.images === false) return toast('Les images ne sont pas acceptées ici.', 'error');
      const sel = window.getSelection();
      const range = sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null;
      toast('Envoi de l’image…');
      try {
        const id = await uploadImageFile(file);
        area.focus();
        if (range) { sel.removeAllRanges(); sel.addRange(range); }
        document.execCommand('insertHTML', false, `${imgTag(id, 'rich-img')}<br>`);
        hydrateImages(area);
        fire();
      } catch (err) { toast(err.message, 'error'); }
      return;
    }
    const htmlData = e.clipboardData && e.clipboardData.getData('text/html');
    if (htmlData) {
      e.preventDefault();
      document.execCommand('insertHTML', false, sanitizeHtml(htmlData).replace(/<img[^>]*>/gi, ''));
      fire();
    }
  });
  return {
    el: host, area,
    get() {
      const clone = area.cloneNode(true);
      $$('img[data-img]', clone).forEach((img) => { img.removeAttribute('src'); img.removeAttribute('data-loaded'); });
      return sanitizeHtml(clone.innerHTML);
    },
    set(v) { area.innerHTML = sanitizeHtml(v || ''); hydrateImages(area); },
    text() { return area.textContent.trim(); },
    hasImages() { return !!$('img[data-img]', area); },
    onChange(fn) { onChange = fn; },
  };
}

/* ------------------------- Zone de photos (CTRL+V) ------------------------- */
function PhotoField(host, ids, opts) {
  opts = opts || {};
  let list = (ids || []).map(Number).filter(Boolean);
  host.classList.add('photo-field');
  const render = () => {
    host.innerHTML = `
      <div class="paste-zone" tabindex="0">${icon('camera')}<span>${opts.label || 'Cliquez ici puis CTRL+V pour coller une photo'}</span>
        <input type="file" accept="image/*" multiple hidden></div>
      <div class="thumbs">${list.map((id, i) => `<div class="thumb" data-i="${i}">${imgTag(id)}<button class="thumb-x" data-i="${i}" title="Retirer">${icon('x')}</button></div>`).join('')}</div>`;
    hydrateImages(host);
    const zone = $('.paste-zone', host);
    const input = $('input[type=file]', host);
    zone.addEventListener('dblclick', () => input.click());
    zone.addEventListener('click', () => zone.focus());
    zone.addEventListener('paste', async (e) => {
      const file = clipboardImage(e);
      if (!file) return toast('Aucune image dans le presse-papiers.', 'error');
      e.preventDefault();
      await addFile(file);
    });
    input.addEventListener('change', async () => { for (const f of input.files) await addFile(f); });
    $$('.thumb-x', host).forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation();
      list.splice(Number(b.dataset.i), 1);
      render();
    }));
    $$('.thumb img', host).forEach((img) => img.addEventListener('click', () => lightbox(list, list.indexOf(Number(img.dataset.img)))));
  };
  const addFile = async (file) => {
    if (opts.max && list.length >= opts.max) { if (opts.max === 1) list = []; else return toast('Nombre maximum de photos atteint.', 'error'); }
    const zone = $('.paste-zone', host);
    zone.classList.add('loading');
    try {
      const id = await uploadImageFile(file);
      list.push(id);
      render();
      if (opts.onChange) opts.onChange(list);
    } catch (err) { toast(err.message, 'error'); zone.classList.remove('loading'); }
  };
  render();
  return { get: () => list.slice(), set: (v) => { list = (v || []).slice(); render(); } };
}

/* ------------------------------ Visionneuse ------------------------------ */
function lightbox(ids, index, captions) {
  let i = Math.max(0, index || 0);
  let zoom = 1;
  const wrap = document.createElement('div');
  wrap.className = 'lightbox';
  wrap.innerHTML = `<button class="lb-close">${icon('x')}</button>
    <button class="lb-prev">${icon('left')}</button><div class="lb-stage"><img alt=""></div><button class="lb-next">${icon('chevron')}</button>
    <div class="lb-info"></div>`;
  const img = $('img', wrap);
  const show = () => {
    zoom = 1; img.style.transform = 'scale(1)';
    img.src = '';
    imageUrl(ids[i]).then((u) => { img.src = u; });
    $('.lb-info', wrap).textContent = `${i + 1} / ${ids.length}${captions && captions[i] ? ` — ${captions[i]}` : ''}`;
  };
  $('.lb-close', wrap).onclick = () => wrap.remove();
  $('.lb-prev', wrap).onclick = () => { i = (i - 1 + ids.length) % ids.length; show(); };
  $('.lb-next', wrap).onclick = () => { i = (i + 1) % ids.length; show(); };
  $('.lb-stage', wrap).addEventListener('wheel', (e) => {
    e.preventDefault();
    zoom = Math.max(1, Math.min(5, zoom + (e.deltaY < 0 ? 0.25 : -0.25)));
    const r = img.getBoundingClientRect();
    img.style.transformOrigin = `${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`;
    img.style.transform = `scale(${zoom})`;
  }, { passive: false });
  img.addEventListener('click', (e) => {
    zoom = zoom > 1 ? 1 : 2.5;
    const r = img.getBoundingClientRect();
    img.style.transformOrigin = `${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`;
    img.style.transform = `scale(${zoom})`;
  });
  wrap.addEventListener('mousedown', (e) => { if (e.target === wrap) wrap.remove(); });
  if (ids.length < 2) { $('.lb-prev', wrap).style.display = 'none'; $('.lb-next', wrap).style.display = 'none'; }
  document.body.appendChild(wrap);
  show();
}

/* ------------------------------ Recherches ------------------------------ */
// Liste déroulante de résultats sous un champ
function attachSearch(input, fetcher, renderItem, onPick) {
  const box = document.createElement('div');
  box.className = 'search-drop';
  input.parentNode.classList.add('search-host');
  input.parentNode.appendChild(box);
  let items = [];
  let seq = 0;
  const hide = () => { box.classList.remove('open'); };
  const run = debounce(async () => {
    const q = input.value.trim();
    const my = ++seq;
    const res = await fetcher(q);
    if (my !== seq) return;
    items = res || [];
    box.innerHTML = items.length ? items.map((it, i) => `<button data-i="${i}">${renderItem(it)}</button>`).join('') : `<div class="empty-drop">${q.length < 2 ? 'Tapez au moins 2 caractères' : 'Aucun résultat'}</div>`;
    box.classList.add('open');
    hydrateImages(box);
  }, 220);
  input.addEventListener('input', run);
  input.addEventListener('focus', run);
  input.addEventListener('blur', () => setTimeout(hide, 180));
  box.addEventListener('mousedown', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    e.preventDefault();
    onPick(items[Number(b.dataset.i)]);
    hide();
  });
  return { hide };
}

async function searchCitizens(q) {
  if (q.length < 2) return [];
  const r = await api('citizens:search', { query: q });
  return (r && r.items) || [];
}
const citizenLine = (c) => `<span class="sr-name">${esc(c.name)}</span><span class="sr-sub">${esc(c.phone || '')}${c.wanted ? ' · <b class="txt-red">Recherché</b>' : ''}</span>`;

// Un citoyen
function CitizenPicker(host, value, onChange) {
  let current = value || null;
  const render = () => {
    if (current) {
      host.innerHTML = `<div class="chip big">${icon('user')}<span>${esc(current.name)}</span><button class="chip-x">${icon('x')}</button></div>`;
      $('.chip-x', host).onclick = () => { current = null; render(); if (onChange) onChange(null); };
    } else {
      host.innerHTML = '<div><input class="input" placeholder="Rechercher un citoyen recensé (nom, téléphone)…"></div>';
      const input = $('input', host);
      attachSearch(input, searchCitizens, citizenLine, (c) => { current = { id: c.id, name: c.name }; render(); if (onChange) onChange(current); });
    }
  };
  render();
  return { get: () => current };
}

// Plusieurs citoyens (enquêtes, opérations)
function CitizensMulti(host, list) {
  let items = (list || []).map((c) => ({ id: c.id, name: c.name }));
  const render = () => {
    host.innerHTML = `<div class="chips">${items.map((c, i) => `<span class="chip">${esc(c.name)}<button class="chip-x" data-i="${i}">${icon('x')}</button></span>`).join('')}</div>
      <div><input class="input" placeholder="Ajouter un citoyen…"></div>`;
    $$('.chip-x', host).forEach((b) => b.onclick = () => { items.splice(Number(b.dataset.i), 1); render(); });
    attachSearch($('input', host), searchCitizens, citizenLine, (c) => {
      if (!items.find((x) => x.id === c.id)) items.push({ id: c.id, name: c.name });
      render();
    });
  };
  render();
  return { get: () => items.map((c) => c.id) };
}

// Personnes (agents, avocat, invités)
function PeoplePicker(host, kind, list, opts) {
  opts = opts || {};
  let items = (list || []).map((m) => ({ identifier: m.identifier, name: m.name, label: m.label }));
  const placeholder = { officer: 'Ajouter un agent…', lawyer: 'Choisir un avocat…', invite: 'Inviter une personne (EMS, DOJ, ARE, avocat…)…' }[kind] || 'Rechercher…';
  const render = () => {
    const full = opts.single && items.length >= 1;
    host.innerHTML = `<div class="chips">${items.map((m, i) => `<span class="chip">${esc(m.name)}${m.label ? `<em>${esc(m.label)}</em>` : ''}<button class="chip-x" data-i="${i}">${icon('x')}</button></span>`).join('')}</div>
      ${full ? '' : `<div><input class="input" placeholder="${placeholder}"></div>`}`;
    $$('.chip-x', host).forEach((b) => b.onclick = () => { items.splice(Number(b.dataset.i), 1); render(); });
    const input = $('input', host);
    if (input) {
      attachSearch(input, async (q) => {
        if (q.length < 2) return [];
        const r = await api('people:search', { query: q, kind });
        return (r && r.people) || [];
      }, (p) => `<span class="sr-name">${esc(p.name)}</span><span class="sr-sub">${esc(p.label || '')}</span>`, (p) => {
        if (!items.find((x) => x.identifier === p.identifier)) items.push(p);
        render();
      });
    }
  };
  render();
  return { get: () => items.slice() };
}

// Charges du code pénal (sélection multiple + quantités)
async function loadPenal(force) {
  if (MDT.penal && !force) return MDT.penal;
  const r = await api('penal:get');
  MDT.penal = r && r.ok ? r : { categories: [], canManage: false };
  return MDT.penal;
}
function ChargesPicker(host, list, onChange) {
  let items = (list || []).map((c) => ({ chargeId: c.chargeId, label: c.label, fine: Number(c.fine) || 0, jail: Number(c.jail) || 0, qty: Number(c.qty) || 1 }));
  let open = false;
  let filter = '';
  const totals = () => items.reduce((a, c) => { a.fine += c.fine * c.qty; a.jail += c.jail * c.qty; return a; }, { fine: 0, jail: 0 });
  const render = async () => {
    const penal = await loadPenal();
    const t = totals();
    const f = filter.toLowerCase();
    host.classList.add('charges-picker');
    host.innerHTML = `
      <div class="cp-head" tabindex="0">
        <div class="chips">${items.length ? items.map((c, i) => `<span class="chip">${esc(c.label)}
          <span class="qty"><button data-dec="${i}">−</button>${c.qty}<button data-inc="${i}">+</button></span>
          <button class="chip-x" data-i="${i}">${icon('x')}</button></span>`).join('') : '<span class="muted">Sélectionnez les charges…</span>'}</div>
        <span class="cp-caret">▾</span>
      </div>
      <div class="cp-drop ${open ? 'open' : ''}">
        <input class="input" placeholder="Filtrer les charges…" value="${esc(filter)}">
        <div class="cp-list">${penal.categories.map((cat) => {
          const charges = cat.charges.filter((c) => !f || c.label.toLowerCase().includes(f));
          if (!charges.length) return '';
          return `<div class="cp-cat">${esc(cat.label)}</div>${charges.map((c) => {
            const sel = items.find((x) => x.chargeId === c.id);
            return `<button class="cp-item ${sel ? 'sel' : ''}" data-id="${c.id}"><span>${esc(c.label)}</span><span class="sr-sub">${money(c.fine)}${c.jail ? ` · ${c.jail} min` : ''}</span></button>`;
          }).join('')}`;
        }).join('') || '<div class="empty-drop">Code pénal vide</div>'}</div>
      </div>
      <div class="cp-total">Total : <b>${money(t.fine)}</b>${t.jail ? ` · <b>${t.jail} min</b> de prison` : ''}</div>`;
    $('.cp-head', host).addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      open = !open; render();
    });
    $$('[data-dec]', host).forEach((b) => b.onclick = () => { const c = items[Number(b.dataset.dec)]; c.qty = Math.max(1, c.qty - 1); changed(); });
    $$('[data-inc]', host).forEach((b) => b.onclick = () => { const c = items[Number(b.dataset.inc)]; c.qty = Math.min(50, c.qty + 1); changed(); });
    $$('.chip-x', host).forEach((b) => b.onclick = () => { items.splice(Number(b.dataset.i), 1); changed(); });
    const input = $('.cp-drop input', host);
    input.addEventListener('input', debounce(() => { filter = input.value; render().then(() => { const i = $('.cp-drop input', host); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }); }, 200));
    $$('.cp-item', host).forEach((b) => b.onclick = () => {
      const id = Number(b.dataset.id);
      const idx = items.findIndex((x) => x.chargeId === id);
      if (idx >= 0) items.splice(idx, 1);
      else {
        for (const cat of penal.categories) {
          const c = cat.charges.find((x) => x.id === id);
          if (c) items.push({ chargeId: c.id, label: c.label, fine: Number(c.fine) || 0, jail: Number(c.jail) || 0, qty: 1 });
        }
      }
      changed();
    });
  };
  const changed = () => { render(); if (onChange) onChange(items); };
  render();
  return { get: () => items.map((c) => ({ chargeId: c.chargeId, qty: c.qty })), totals, items: () => items };
}

// Documents liés (auditions, rapports…)
// Dossiers de la page Photos / preuves joints au document (data.folders)
function FolderPicker(host, list) {
  let items = (list || []).map((f) => ({ id: f.id, title: f.title, count: f.photos ? f.photos.length : f.count }));
  const render = () => {
    host.innerHTML = `<div class="chips">${items.map((f, i) => `<span class="chip">${icon('camera')} ${esc(f.title)} <span class="muted">(${Number(f.count) || 0} photo${Number(f.count) > 1 ? 's' : ''})</span><button class="chip-x" data-i="${i}">${icon('x')}</button></span>`).join('')}</div>
      <div><input class="input" placeholder="Ajouter un dossier de preuves (titre du dossier)…"></div>`;
    $$('.chip-x', host).forEach((b) => b.onclick = () => { items = items.filter((_, j) => j !== Number(b.dataset.i)); render(); });
    attachSearch($('input', host), async (q) => {
      const r = await api('folders:list', { query: q.length >= 2 ? q : '' });
      return ((r && r.items) || []).slice(0, 12);
    }, (f) => `<span class="sr-name">${esc(f.title)}</span><span class="sr-sub">${Number(f.count) || 0} photo(s) · ${esc(f.created_by_name || '')} · ${fmtDate(f.created_at)}</span>`, (f) => {
      if (items.length >= 10) return toast('10 dossiers maximum.', 'error');
      if (!items.find((x) => x.id === f.id)) items.push({ id: f.id, title: f.title, count: f.count });
      render();
    });
  };
  render();
  return { get: () => items.map((f) => f.id) };
}

function LinksPicker(host, types, list, citizenId) {
  let items = (list || []).map((l) => ({ id: l.id, ref: l.ref, title: l.title, type: l.type }));
  const render = () => {
    host.innerHTML = `<div class="chips">${items.map((l, i) => `<span class="chip">${esc(l.ref || '')} ${esc(l.title || '')}<button class="chip-x" data-i="${i}">${icon('x')}</button></span>`).join('')}</div>
      <div><input class="input" placeholder="Lier un document (référence, titre, nom)…"></div>`;
    $$('.chip-x', host).forEach((b) => b.onclick = () => { items.splice(Number(b.dataset.i), 1); render(); });
    attachSearch($('input', host), async (q) => {
      const out = [];
      for (const t of types) {
        if (!MDT.types[t]) continue;
        const r = await api('records:list', { type: t, query: q.length >= 2 ? q : '', citizenId: q.length >= 2 ? undefined : citizenId, size: 8 });
        ((r && r.items) || []).forEach((it) => out.push(it));
      }
      return out.slice(0, 16);
    }, (l) => `<span class="sr-name">${esc(l.ref || '')} — ${esc(l.title || '')}</span><span class="sr-sub">${esc((MDT.types[l.type] || {}).label || '')} · ${fmtDate(l.createdAt)}${l.citizenName ? ` · ${esc(l.citizenName)}` : ''}</span>`, (l) => {
      if (!items.find((x) => x.id === l.id)) items.push(l);
      render();
    });
  };
  render();
  return { get: () => items.map((l) => l.id) };
}
