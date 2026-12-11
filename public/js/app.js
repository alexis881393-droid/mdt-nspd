/* =====================================================================
   LXO MDT — démarrage, menu latéral, navigation
   ===================================================================== */
'use strict';

const typeVisible = (t) => { const s = MDT.types[t]; return !!s && (s.viewAll || s.create || (can('invitable') && ['arrest_file', 'report', 'investigation', 'operation'].includes(t))); };
const typeCreate = (t) => !!(MDT.types[t] && MDT.types[t].create);

// Menu : sections → entrées { id, label, icon, show() }
const MENU = [
  { label: 'Général', items: [
    { id: 'home', label: 'Accueil', icon: 'home', show: () => true },
    { id: 'calendar', label: 'Calendrier', icon: 'calendar', show: () => can('calendar.view') },
    { id: 'citizens', label: 'Citoyens', icon: 'users', show: () => can('citizens.view') },
    { id: 'directory', label: 'Annuaire', icon: 'book', show: () => can('directory') },
    { id: 'poles', label: 'Pôles / spécialités', icon: 'layers', show: () => can('poles') },
    { id: 'documents', label: 'Documents officiels', icon: 'file', show: () => can('documents.view') },
  ] },
  { label: 'Registres', items: [
    { id: 'operations', label: 'Rapports d’opération', icon: 'flag', show: () => MDT.types.operation && (MDT.types.operation.viewAll || typeCreate('operation')) },
    { id: 'complaints', label: 'Registre des plaintes', icon: 'alert', show: () => MDT.types.complaint && MDT.types.complaint.viewAll },
    { id: 'weapons', label: 'Registre des armes', icon: 'gun', show: () => can('registers') },
    { id: 'offences', label: 'Registre des délits', icon: 'scale', show: () => can('registers') },
    { id: 'bracelets', label: 'Registre des bracelets', icon: 'watch', show: () => can('registers') },
    { id: 'clamps', label: 'Registre des sabots', icon: 'lock', show: () => can('registers') },
    { id: 'vehicles', label: 'Véhicules en infraction', icon: 'car', show: () => can('registers') },
  ] },
  { label: 'Preuves', items: [
    { id: 'evidence', label: 'Photos / preuves', icon: 'camera', show: () => can('evidence') },
  ] },
  { label: 'Enquêtes', items: [
    { id: 'investigations', label: 'Enquêtes', icon: 'search', show: () => typeVisible('investigation') },
    { id: 'shared', label: 'Dossiers partagés', icon: 'folder', show: () => !MDT.me.roles.police && can('invitable') },
  ] },
  { label: 'Mandats', items: [
    { id: 'warrants', label: 'Demandes de mandats', icon: 'stamp', show: () => can('warrants.view') },
  ] },
  { label: 'Médical', items: [
    { id: 'medical', label: 'Dossiers médicaux', icon: 'medical', show: () => can('medical') },
  ] },
  { label: 'Outils', items: [
    { id: 'calculator', label: 'Calculateur de peines', icon: 'calc', show: () => can('penal.view') || typeCreate('report') },
    { id: 'penal', label: 'Code pénal', icon: 'gavel', show: () => can('penal.view') || typeCreate('report') },
  ] },
  { label: 'Mes dossiers', items: [
    { id: 'myReports', label: 'Mes rapports d’arrestation', icon: 'file', show: () => typeCreate('report') },
    { id: 'myArrestFiles', label: 'Mes dossiers d’arrestation', icon: 'folder', show: () => typeCreate('arrest_file') },
    { id: 'myAuditions', label: 'Mes auditions', icon: 'mic', show: () => typeCreate('audition') },
    { id: 'myIncidents', label: 'Mes rapports d’incident', icon: 'alert', show: () => typeCreate('incident') },
  ] },
  { label: 'Gestion', items: [
    { id: 'sanctions', label: 'Sanctions & convocations', icon: 'sanction', show: () => can('sanctions.manage') },
    { id: 'admin', label: 'Administration', icon: 'gear', show: () => can('admin') },
  ] },
];
const TITLES = { citizen: 'Fiche citoyen', folder: 'Dossier photos' };
const PARENT = { citizen: 'citizens', folder: 'evidence' };

function findItem(id) {
  for (const s of MENU) for (const it of s.items) if (it.id === id) return it;
  return null;
}

function renderSidebar() {
  const nav = $('#nav');
  nav.innerHTML = MENU.map((sec) => {
    const items = sec.items.filter((it) => it.show());
    if (!items.length) return '';
    return `<div class="nav-sec"><div class="nav-label">${esc(sec.label)}</div>${items.map((it) => `<button class="nav-item" data-route="${it.id}">${icon(it.icon)}<span>${esc(it.label)}</span></button>`).join('')}</div>`;
  }).join('');
  $$('.nav-item', nav).forEach((b) => b.onclick = () => { document.body.classList.remove('nav-open'); navigate(b.dataset.route); });
  const me = MDT.me;
  $('#me-name').textContent = me.signature || me.name || '';
  $('#me-sub').textContent = [me.gradeLabel, me.jobLabel].filter(Boolean).join(' · ');
  const roleLabel = { police: 'Police', ems: 'EMS', doj: 'DOJ', are: 'ARE', ext: 'Externe' }[me.role] || '';
  $('#brand-sub').textContent = roleLabel ? `Accès ${roleLabel}` : '';
}

const History = [];
function navigate(route, args, fromBack) {
  const page = Pages[route];
  if (!page) return;
  if (!fromBack && MDT.route) History.push({ route: MDT.route, args: MDT.routeArgs });
  if (History.length > 30) History.shift();
  MDT.route = route;
  MDT.routeArgs = args || {};
  $$('.pop-menu').forEach((m) => m.remove());
  const navId = PARENT[route] || route;
  $$('.nav-item').forEach((b) => b.classList.toggle('active', b.dataset.route === navId));
  const item = findItem(route);
  $('#page-title').textContent = TITLES[route] || (item ? item.label : '');
  // conteneur neuf à chaque navigation : une page lente qui répond après coup écrit dans un élément détaché
  const outer = $('#main');
  outer.scrollTop = 0;
  const main = document.createElement('div');
  main.className = 'page-host';
  main.innerHTML = '<div class="loading-row">Chargement…</div>';
  outer.replaceChildren(main);
  Promise.resolve(page(main, MDT.routeArgs)).catch((e) => {
    main.innerHTML = `<div class="empty">Erreur d’affichage : ${esc(e && e.message)}</div>`;
    if (window.console) console.error(e);
  });
}
window.navigate = navigate;

function showProfile() {
  const me = MDT.me;
  const caps = Object.keys(MDT.caps).filter((k) => MDT.caps[k]).sort();
  const m = openModal({
    title: 'Mon profil MDT', size: 'md', footer: false,
    body: `<div class="kv-grid"><div class="kv"><span>Nom</span><b>${esc(me.name)}</b></div><div class="kv"><span>Matricule</span><b>${esc(me.matricule || '—')}</b></div>
      <div class="kv"><span>Service</span><b>${esc(me.jobLabel || '—')}</b></div><div class="kv"><span>Grade</span><b>${esc(me.gradeLabel || '—')}</b></div>
      <div class="kv"><span>Téléphone</span><b>${esc(me.phone || '—')}</b></div><div class="kv"><span>Pôle</span><b>${esc(me.division || '—')}</b></div></div>
      <h4>Changer mon mot de passe</h4>
      <div class="row"><input class="input" type="password" id="pw-new" placeholder="Nouveau mot de passe (6 caractères min.)" autocomplete="new-password"><button class="btn primary sm" id="pw-save">Enregistrer</button></div>
      <h4>Droits actifs (${caps.length})</h4><div class="chips">${caps.map((c) => `<span class="chip">${esc(c)}</span>`).join('')}</div>
      <p class="muted small">Les droits se gèrent par grade dans Administration → Grades (réservé aux administrateurs du MDT).</p>`,
  });
  $('#pw-save', m.el).onclick = async () => {
    const pw = $('#pw-new', m.el).value;
    if (pw.length < 6) return toast('Mot de passe : 6 caractères minimum.', 'error');
    if (await apiOk('auth:password', { password: pw }, 'Mot de passe modifié.')) $('#pw-new', m.el).value = '';
  };
}

/* ------------------------------ Connexion ------------------------------ */
function showLogin(message) {
  stopNotifications();
  closeAllModals();
  Reader.close();
  closeDocViewer();
  $('#app').hidden = true;
  const box = $('#login');
  box.hidden = false;
  $('.login-error', box).textContent = message || '';
  const form = $('form', box);
  form.onsubmit = async (e) => {
    e.preventDefault();
    const btn = $('button[type=submit]', form);
    btn.disabled = true;
    $('.login-error', box).textContent = '';
    let r;
    try { r = await rawCall('auth:login', { phone: form.phone.value.trim(), password: form.password.value }); } catch (err) { r = { ok: false, error: 'Connexion impossible.' }; }
    btn.disabled = false;
    if (!r || !r.ok) { $('.login-error', box).textContent = (r && r.error) || 'Connexion impossible.'; return; }
    Session.set(r.session);
    form.password.value = '';
    box.hidden = true;
    boot();
  };
  setTimeout(() => (form.phone.value ? form.password : form.phone).focus(), 50);
}
window.showLogin = showLogin;

let notifTimer = null;
function stopNotifications() { if (notifTimer) clearInterval(notifTimer); notifTimer = null; }
function startNotifications() {
  stopNotifications();
  const poll = async () => {
    if (document.hidden) return;
    const r = await api('notifications:poll');
    ((r && r.items) || []).forEach((n) => toast(`MDT : ${n.message}`, 'info'));
  };
  poll();
  notifTimer = setInterval(poll, 30000);
}

async function boot() {
  if (!Session.get()) { showLogin(); return; }
  document.body.classList.add('booting');
  const r = await api('bootstrap');
  document.body.classList.remove('booting');
  if (r && r.auth === false) return;
  const app = $('#app');
  app.hidden = false;
  if (!r || !r.ok) {
    app.dataset.denied = '1';
    $('#main').innerHTML = `<div class="denied">${icon('shield', 'huge')}<h2>Accès refusé</h2><p>${esc((r && r.error) || 'Le MDT est indisponible.')}</p><button class="btn primary" id="deny-back">Se déconnecter</button></div>`;
    $('#nav').innerHTML = '';
    $('#page-title').textContent = '';
    $('#deny-back').onclick = logout;
    $('#btn-logout').onclick = logout;
    return;
  }
  delete app.dataset.denied;
  MDT.boot = r;
  MDT.me = r.me;
  MDT.caps = r.me.caps || {};
  MDT.types = r.types || {};
  MDT.penal = null;
  renderSidebar();
  $('#btn-profile').onclick = showProfile;
  $('#btn-logout').onclick = async () => { if (await confirmBox('Se déconnecter du MDT ?', 'Se déconnecter')) logout(); };
  $('#btn-back').onclick = () => { const prev = History.pop(); if (prev) navigate(prev.route, prev.args, true); };
  $('#btn-menu').onclick = () => document.body.classList.toggle('nav-open');
  navigate('home');
  startNotifications();
}

document.addEventListener('keydown', (e) => {
  const dv = $('.dv');
  if (dv && !Reader.isOpen() && !$('.modal-wrap') && !$('.lightbox') && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !/INPUT|TEXTAREA/.test((e.target || {}).tagName || '')) {
    dv._next(e.key === 'ArrowRight' ? 1 : -1);
    return;
  }
  if (e.key !== 'Escape') return;
  if ($('.lightbox')) { $('.lightbox').remove(); return; }
  if ($('.pop-menu')) { $$('.pop-menu').forEach((m) => m.remove()); return; }
  if (closeTopModal()) return;
  if (Reader.close()) return;
  if (closeDocViewer()) return;
  document.body.classList.remove('nav-open');
});

// Retour sur l'onglet après une longue absence : droits rechargés (grade, service…)
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); return; }
  if (!MDT.boot || Date.now() - hiddenAt < 10 * 60000) return;
  api('bootstrap').then((r) => {
    if (!r || !r.ok) return;
    MDT.boot = r; MDT.me = r.me; MDT.caps = r.me.caps || {}; MDT.types = r.types || {};
    renderSidebar();
    $$('.nav-item').forEach((b) => b.classList.toggle('active', b.dataset.route === (PARENT[MDT.route] || MDT.route)));
  });
});

window.addEventListener('DOMContentLoaded', boot);
