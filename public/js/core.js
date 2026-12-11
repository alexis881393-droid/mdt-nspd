/* =====================================================================
   LXO MDT — noyau : API, état, utilitaires, sécurité HTML, images
   ===================================================================== */
'use strict';

const MDT = {
  boot: null, me: null, caps: {}, types: {}, route: 'home', routeArgs: {},
  penal: null, stations: [],
};
window.MDT = MDT;

const $ = (sel, root) => (root || document).querySelector(sel);
const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const can = (cap) => MDT.caps[cap] === true;
const money = (n) => `${new Intl.NumberFormat('fr-FR').format(Number(n || 0))} $`;
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const pad = (n) => String(n).padStart(2, '0');

function fmtDate(ts) {
  if (!ts) return '—';
  const d = new Date(Number(ts) * 1000);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}
function fmtDateTime(ts) {
  if (!ts) return '—';
  const d = new Date(Number(ts) * 1000);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function fmtLong(ts) {
  if (!ts) return '—';
  const d = new Date(Number(ts) * 1000);
  return `Le ${pad(d.getDate())} ${MONTHS[d.getMonth()]} ${d.getFullYear()} à ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function fmtDob(v) {
  if (!v) return '—';
  const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return String(v);
}
function fmtDobLong(v) {
  const s = fmtDob(v);
  const m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return m ? `${m[1]} ${MONTHS[Number(m[2]) - 1] || ''} ${m[3]}` : s;
}
// <input type="datetime-local"> <-> timestamp
function toLocalInput(ts) {
  const d = ts ? new Date(Number(ts) * 1000) : new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function fromLocalInput(v) {
  const t = Date.parse(v);
  return Number.isFinite(t) ? Math.floor(t / 1000) : Math.floor(Date.now() / 1000);
}

/* ---------------------------- Session ---------------------------- */
const Session = {
  get() { try { return JSON.parse(localStorage.getItem('mdt_session') || 'null'); } catch (e) { return null; } },
  set(s) { try { localStorage.setItem('mdt_session', JSON.stringify(s)); } catch (e) { /* stockage indisponible */ } },
  clear() { try { localStorage.removeItem('mdt_session'); } catch (e) { /* ignoré */ } },
};

/* ---------------------------- API serveur ---------------------------- */
async function rawCall(name, payload, token) {
  const headers = { 'Content-Type': 'application/json; charset=UTF-8' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch('/api/call', { method: 'POST', headers, body: JSON.stringify({ name, payload: payload || {} }) });
  let data;
  try { data = await res.json(); } catch (e) { data = { ok: false, error: 'Réponse invalide du serveur.' }; }
  if (res.status === 401) data.auth = false;
  return data;
}
let refreshing = null;
function refreshSession() {
  const s = Session.get();
  if (!s || !s.refresh_token) return Promise.resolve(null);
  if (!refreshing) {
    refreshing = rawCall('auth:refresh', { refresh_token: s.refresh_token }).then((r) => {
      refreshing = null;
      if (r && r.ok && r.session) { Session.set(r.session); return r.session; }
      Session.clear();
      return null;
    }).catch(() => { refreshing = null; return null; });
  }
  return refreshing;
}
function authLost() {
  if (typeof window.showLogin === 'function') window.showLogin('Votre session a expiré : reconnectez-vous.');
}
async function api(name, payload) {
  try {
    let s = Session.get();
    if (s && s.expires_at && s.expires_at * 1000 < Date.now() + 30000) s = await refreshSession();
    if (!s) { authLost(); return { ok: false, auth: false, error: 'Session expirée.' }; }
    let r = await rawCall(name, payload, s.access_token);
    if (r && r.auth === false) {
      s = await refreshSession();
      if (!s) { authLost(); return r; }
      r = await rawCall(name, payload, s.access_token);
    }
    return r || { ok: false, error: 'Aucune réponse.' };
  } catch (e) {
    return { ok: false, error: 'Connexion impossible.' };
  }
}
// Appel qui affiche l'erreur éventuelle
async function apiOk(name, payload, successMsg) {
  const r = await api(name, payload);
  if (!r || r.ok === false) { toast((r && r.error) || 'Action impossible.', 'error'); return null; }
  if (successMsg) toast(successMsg, 'success');
  return r;
}

/* ------------------------------ Toasts ------------------------------ */
function toast(message, type) {
  let host = $('#toasts');
  if (!host) { host = document.createElement('div'); host.id = 'toasts'; document.body.appendChild(host); }
  const el = document.createElement('div');
  el.className = `toast ${type || 'info'}`;
  el.textContent = message;
  host.appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, 3200);
}

/* ----------------- HTML riche : liste blanche à l'affichage ----------------- */
const ALLOWED_TAGS = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'P', 'DIV', 'BR', 'UL', 'OL', 'LI', 'H1', 'H2', 'H3', 'SPAN', 'FONT', 'A', 'TABLE', 'TBODY', 'THEAD', 'TR', 'TD', 'TH', 'HR', 'BLOCKQUOTE', 'MARK', 'IMG']);
const ALLOWED_STYLE = /^(color|background-color|text-align|font-weight|font-style|text-decoration)$/i;
function sanitizeHtml(html) {
  const doc = new DOMParser().parseFromString(`<div>${html || ''}</div>`, 'text/html');
  const root = doc.body.firstChild;
  const walk = (node) => {
    Array.from(node.childNodes).forEach((child) => {
      if (child.nodeType === 3) return;
      if (child.nodeType !== 1 || !ALLOWED_TAGS.has(child.tagName)) {
        if (child.nodeType === 1 && !['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED'].includes(child.tagName)) {
          walk(child);
          while (child.firstChild) node.insertBefore(child.firstChild, child);
        }
        child.remove();
        return;
      }
      Array.from(child.attributes).forEach((attr) => {
        const name = attr.name.toLowerCase();
        if (name === 'style') {
          const kept = attr.value.split(';').map((d) => d.trim()).filter((d) => {
            const [prop, val] = d.split(':').map((x) => (x || '').trim());
            return prop && val && ALLOWED_STYLE.test(prop) && !/url\(|expression/i.test(val);
          });
          if (kept.length) child.setAttribute('style', kept.join('; ')); else child.removeAttribute('style');
        } else if (name === 'href' && child.tagName === 'A') {
          if (!/^https?:\/\//i.test(attr.value)) child.removeAttribute('href');
          else { child.setAttribute('target', '_blank'); child.setAttribute('rel', 'noopener'); }
        } else if (name === 'color' && child.tagName === 'FONT') {
          // conservé
        } else if (name === 'data-img' && child.tagName === 'IMG') {
          // conservé (image MDT)
        } else if (!(name === 'colspan' || name === 'rowspan')) {
          child.removeAttribute(attr.name);
        }
      });
      if (child.tagName === 'IMG' && !child.getAttribute('data-img')) { child.remove(); return; }
      walk(child);
    });
  };
  walk(root);
  return root.innerHTML;
}
function richView(html) {
  const clean = sanitizeHtml(html);
  return `<div class="rich-view">${clean || '<span class="muted">—</span>'}</div>`;
}

/* ------------------------------ Images ------------------------------ */
const ImageUrls = {};      // id -> url
const ImageWaiters = {};
let imageQueue = [];
let imageTimer = null;

function flushImages() {
  imageTimer = null;
  const ids = imageQueue.splice(0, 60);
  if (!ids.length) return;
  api('images:urls', { ids }).then(async (r) => {
    const urls = (r && r.urls) || {};
    for (const id of ids) {
      const url = urls[String(id)];
      ImageUrls[id] = url || '';
      (ImageWaiters[id] || []).forEach((fn) => fn(ImageUrls[id]));
      delete ImageWaiters[id];
    }
    if (imageQueue.length) flushImages();
  });
}
function imageUrl(id) {
  id = Number(id);
  return new Promise((resolve) => {
    if (!id) return resolve('');
    if (ImageUrls[id] !== undefined) return resolve(ImageUrls[id]);
    (ImageWaiters[id] = ImageWaiters[id] || []).push(resolve);
    if (!imageQueue.includes(id)) imageQueue.push(id);
    if (!imageTimer) imageTimer = setTimeout(flushImages, 30);
  });
}
// <img data-img="ID"> → src réel
function hydrateImages(root) {
  $$('img[data-img]', root).forEach((img) => {
    if (img.dataset.loaded) return;
    img.dataset.loaded = '1';
    imageUrl(img.dataset.img).then((url) => {
      if (url) img.src = url; else img.classList.add('broken');
    });
  });
}
const imgTag = (id, cls) => `<img data-img="${Number(id)}" class="${cls || ''}" alt="" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7">`;

// Compression JPEG avant envoi
function compressImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Lecture impossible.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Image invalide.'));
      img.onload = () => {
        const max = (MDT.boot && MDT.boot.images && MDT.boot.images.maxDimension) || 1600;
        const ratio = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * ratio));
        canvas.height = Math.max(1, Math.round(img.height * ratio));
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#000'; ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', (MDT.boot && MDT.boot.images && MDT.boot.images.quality) || 0.82));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
function dataUrlToBlob(dataUrl) {
  const [head, b64] = String(dataUrl).split(',');
  const mime = (head.match(/^data:([^;]+)/) || [])[1] || 'application/octet-stream';
  const bin = atob(b64 || '');
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}
// Envoi direct vers Supabase Storage via une URL signée délivrée par le serveur
async function uploadBlob(blob, kind) {
  const r = await api('upload:sign', { kind, size: blob.size, mime: blob.type });
  if (!r || !r.ok) throw new Error((r && r.error) || 'Envoi impossible.');
  let put;
  try {
    put = await fetch(r.uploadUrl, { method: 'PUT', headers: { 'Content-Type': r.mime || blob.type, apikey: r.apikey, 'x-upsert': 'false' }, body: blob });
  } catch (e) { throw new Error('Envoi du fichier impossible (connexion).'); }
  if (!put.ok) throw new Error('Le stockage a refusé le fichier.');
  return Number(r.id);
}
async function uploadImageFile(file) {
  const dataUrl = await compressImage(file);
  const id = await uploadBlob(dataUrlToBlob(dataUrl), 'image');
  ImageUrls[id] = dataUrl;
  return id;
}
function clipboardImage(e) {
  const items = (e.clipboardData && e.clipboardData.items) || [];
  for (const item of items) {
    if (item.type && item.type.indexOf('image') === 0) return item.getAsFile();
  }
  return null;
}

/* ------------------------------ Divers ------------------------------ */
function debounce(fn, ms) {
  let t = null;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}
function statusLabel(group, status) {
  const g = (MDT.boot && MDT.boot.status && MDT.boot.status[group]) || {};
  return g[status] || status || '';
}
const STATUS_COLORS = {
  pending: 'amber', approved: 'green', refused: 'red', executed: 'blue', cancelled: 'grey',
  open: 'blue', doj: 'amber', judged: 'green', closed: 'grey', processing: 'amber', paused: 'amber',
  active: 'green', ended: 'grey', registered: 'blue', seized: 'amber', stolen: 'red', destroyed: 'grey',
  paid: 'green', removed: 'grey', resolved: 'green', impounded: 'amber',
};
function statusBadge(group, status) {
  if (!status) return '';
  return `<span class="badge ${STATUS_COLORS[status] || 'blue'}">${esc(statusLabel(group, status))}</span>`;
}
function dot(on, onColor) { return `<span class="dot ${on ? (onColor || 'green') : 'red'}"></span>`; }
function logout() {
  const s = Session.get();
  Session.clear();
  const done = () => location.reload();
  if (!s || !s.access_token) { done(); return; }
  Promise.race([rawCall('auth:logout', { token: s.access_token }), new Promise((r) => setTimeout(r, 1500))]).catch(() => {}).then(done);
}
