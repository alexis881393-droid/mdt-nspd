/* =====================================================================
   LXO MDT — pages : accueil, calendrier, citoyens, annuaire, pôles,
   documents officiels
   ===================================================================== */
'use strict';

const Pages = {};

/* ------------------------------ Accueil ------------------------------ */
Pages.home = async (main) => {
  main.innerHTML = `
    <div class="home-grid">
      <section class="card wanted-card">
        <div class="tabs"><button class="tab active" data-t="wanted">Personne most wanted <span class="count">0</span></button>
          <button class="tab" data-t="missing">Personne disparue <span class="count">0</span></button></div>
        <div class="wanted-list"></div>
      </section>
      <div class="home-side">
        <section class="card"><h3>Mes prochains événements</h3><div class="events"></div></section>
        <section class="card"><div class="card-head"><h3>Bloc-note personnel</h3><span class="save-state muted"></span></div><div class="notepad"></div></section>
        <section class="card"><h3>Mes sanctions & convocations</h3><div class="sanctions"></div></section>
      </div>
    </div>`;
  const r = await apiOk('home:get');
  if (!r) return;
  const lists = { wanted: r.wanted || [], missing: r.missing || [] };
  const tabs = $$('.wanted-card .tab', main);
  tabs[0].querySelector('.count').textContent = lists.wanted.length;
  tabs[1].querySelector('.count').textContent = lists.missing.length;
  const renderList = (key) => {
    const host = $('.wanted-list', main);
    if (!r.wanted) { host.innerHTML = '<div class="empty">Accès aux fiches citoyens requis.</div>'; return; }
    const list = lists[key];
    host.innerHTML = list.length ? list.map((c) => `
      <div class="person-row" data-id="${c.id}">
        <div class="avatar">${c.photo ? imgTag(c.photo) : icon('user')}</div>
        <div class="pr-main"><b>${esc(`${c.firstname} ${c.lastname}`)}</b> <span class="muted">(${esc(c.sex || '?')})</span>
          <div class="pr-sub">${esc(c.phone || '—')} · Né(e) le ${esc(fmtDob(c.dob))}</div>
          ${key === 'wanted' && c.wanted_reason ? `<div class="pr-sub txt-red">${esc(c.wanted_reason)}</div>` : ''}</div>
        <div class="pr-date">Depuis le ${esc(fmtDate(key === 'wanted' ? c.wanted_at : c.missing_at))}</div>
        <button class="icon-btn" data-menu="${c.id}">${icon('dots')}</button>
      </div>`).join('') : '<div class="empty">Personne pour le moment.</div>';
    hydrateImages(host);
    $$('.person-row', host).forEach((row) => row.onclick = (e) => {
      if (e.target.closest('[data-menu]')) return;
      navigate('citizen', { id: Number(row.dataset.id) });
    });
    $$('[data-menu]', host).forEach((b) => b.onclick = (e) => {
      e.stopPropagation();
      const id = Number(b.dataset.menu);
      popMenu(b, [
        { label: 'Voir la fiche', icon: 'user', onClick: () => navigate('citizen', { id }) },
        can('citizens.flags') && { label: key === 'wanted' ? 'Retirer l’avis de recherche' : 'Marquer comme retrouvé(e)', icon: 'check', onClick: async () => {
          if (await apiOk('citizens:flag', { id, flag: key, value: false }, 'Fiche mise à jour.')) Pages.home(main);
        } },
      ]);
    });
  };
  tabs.forEach((t) => t.onclick = () => { tabs.forEach((x) => x.classList.toggle('active', x === t)); renderList(t.dataset.t); });
  renderList('wanted');

  $('.events', main).innerHTML = (r.events || []).length ? r.events.map((ev) => `
    <div class="event-row"><div class="ev-date"><b>${new Date(ev.starts_at * 1000).getDate()}</b><span>${MONTHS[new Date(ev.starts_at * 1000).getMonth()]}</span></div>
      <div><b>${esc(ev.title)}</b><div class="muted">${esc(fmtDateTime(ev.starts_at))}${ev.location ? ` · ${esc(ev.location)}` : ''}</div></div></div>`).join('')
    : '<div class="muted">Aucun événement à venir.</div>';

  const state = $('.save-state', main);
  const ed = RichEditor($('.notepad', main), r.notepad || '', { minHeight: 140, images: false, placeholder: 'Vos notes personnelles…' });
  const save = debounce(async () => {
    state.textContent = 'Enregistrement…';
    const res = await api('notepad:save', { content: ed.get() });
    state.textContent = res && res.ok ? 'Sauvegardé ✓' : 'Erreur';
  }, 900);
  ed.onChange(() => { state.textContent = '…'; save(); });

  $('.sanctions', main).innerHTML = (r.sanctions || []).length ? r.sanctions.map((s) => `
    <div class="sanction ${s.kind}"><span class="badge ${s.kind === 'convocation' ? 'amber' : 'red'}">${s.kind === 'convocation' ? 'Convocation' : 'Sanction'}</span>
      <b>${esc(s.title)}</b>${s.details ? `<div class="muted">${esc(s.details)}</div>` : ''}
      <div class="muted small">Par ${esc(s.created_by_name || '')} · ${esc(fmtDate(s.created_at))}${s.due_at ? ` · échéance ${esc(fmtDateTime(s.due_at))}` : ''}</div></div>`).join('')
    : '<div class="muted">Aucune sanction ni convocation.</div>';
};

/* ------------------------------ Calendrier ------------------------------ */
Pages.calendar = async (main) => {
  const now = new Date();
  let year = now.getFullYear();
  let month = now.getMonth();
  const render = async () => {
    const first = new Date(year, month, 1);
    const startOffset = (first.getDay() + 6) % 7;
    const days = new Date(year, month + 1, 0).getDate();
    const from = Math.floor(new Date(year, month, 1 - startOffset).getTime() / 1000);
    const to = from + 42 * 86400;
    const r = await apiOk('calendar:list', { from, to });
    if (!r) return;
    const byDay = {};
    r.events.forEach((ev) => {
      const d = new Date(ev.starts_at * 1000);
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      (byDay[key] = byDay[key] || []).push(ev);
    });
    const label = first.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
    let cells = '';
    for (let i = 0; i < 42; i++) {
      const d = new Date(year, month, 1 - startOffset + i);
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      const evs = byDay[key] || [];
      const today = d.toDateString() === now.toDateString();
      cells += `<div class="cal-cell ${d.getMonth() !== month ? 'out' : ''} ${today ? 'today' : ''}" data-date="${d.getTime()}">
        <span class="cal-num">${d.getDate()}</span>
        ${evs.slice(0, 3).map((ev) => `<button class="cal-ev" data-ev="${ev.id}">${pad(new Date(ev.starts_at * 1000).getHours())}:${pad(new Date(ev.starts_at * 1000).getMinutes())} ${esc(ev.title)}</button>`).join('')}
        ${evs.length > 3 ? `<span class="muted small">+${evs.length - 3}</span>` : ''}</div>`;
    }
    main.innerHTML = `
      <div class="toolbar"><button class="btn ghost sm prev">${icon('left')}</button><h3 class="cal-title">${esc(label)}</h3><button class="btn ghost sm next">${icon('chevron')}</button>
        <button class="btn ghost sm today-btn">Aujourd’hui</button><div class="grow"></div>
        ${r.canManage ? `<button class="btn primary add">${icon('plus')}Nouvel événement</button>` : ''}</div>
      <div class="cal-grid">${['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map((d) => `<div class="cal-dow">${d}</div>`).join('')}${cells}</div>
      <div class="days-hint muted small">${days} jours</div>`;
    $('.prev', main).onclick = () => { month -= 1; if (month < 0) { month = 11; year -= 1; } render(); };
    $('.next', main).onclick = () => { month += 1; if (month > 11) { month = 0; year += 1; } render(); };
    $('.today-btn', main).onclick = () => { year = now.getFullYear(); month = now.getMonth(); render(); };
    const edit = (ev, date) => {
      const start = ev ? ev.starts_at : Math.floor((date || Date.now()) / 1000) + 3600 * 20;
      const m = openModal({
        title: ev ? 'Événement' : 'Nouvel événement', size: 'md',
        body: `<div class="form-grid">
          <label class="field full"><span>Titre *</span><input class="input" id="ev-t" value="${esc(ev ? ev.title : '')}" ${r.canManage ? '' : 'disabled'}></label>
          <label class="field"><span>Début</span><input class="input" type="datetime-local" id="ev-s" value="${toLocalInput(start)}" ${r.canManage ? '' : 'disabled'}></label>
          <label class="field"><span>Fin</span><input class="input" type="datetime-local" id="ev-e" value="${toLocalInput(ev && ev.ends_at ? ev.ends_at : start + 3600)}" ${r.canManage ? '' : 'disabled'}></label>
          <label class="field full"><span>Lieu</span><input class="input" id="ev-l" value="${esc(ev ? ev.location || '' : '')}" ${r.canManage ? '' : 'disabled'}></label>
          <label class="field full"><span>Description</span><textarea class="input" rows="4" id="ev-d" ${r.canManage ? '' : 'disabled'}>${esc(ev ? ev.description || '' : '')}</textarea></label>
          ${ev ? `<div class="muted small full">Créé par ${esc(ev.created_by_name || '')}</div>` : ''}</div>`,
        buttons: r.canManage ? [
          ev && { label: 'Supprimer', cls: 'ghost danger-txt', onClick: async (mm) => { if (await confirmBox('Supprimer cet événement ?', 'Supprimer', true) && await apiOk('calendar:delete', { id: ev.id }, 'Supprimé.')) { mm.close(); render(); } } },
          { label: 'Enregistrer', cls: 'primary', onClick: async (mm) => {
            const res = await apiOk('calendar:save', { id: ev && ev.id, title: $('#ev-t', mm.el).value, startsAt: fromLocalInput($('#ev-s', mm.el).value), endsAt: fromLocalInput($('#ev-e', mm.el).value), location: $('#ev-l', mm.el).value, description: $('#ev-d', mm.el).value }, 'Événement enregistré.');
            if (res) { mm.close(); render(); }
          } },
        ].filter(Boolean) : [{ label: 'Fermer', cls: 'ghost', onClick: (mm) => mm.close() }],
      });
      return m;
    };
    $$('.cal-ev', main).forEach((b) => b.onclick = (e) => { e.stopPropagation(); edit(r.events.find((x) => x.id === Number(b.dataset.ev))); });
    if (r.canManage) {
      $('.add', main).onclick = () => edit(null);
      $$('.cal-cell', main).forEach((c) => c.ondblclick = () => edit(null, Number(c.dataset.date)));
    }
  };
  render();
};

/* ------------------------------ Citoyens ------------------------------ */
Pages.citizens = async (main) => {
  main.innerHTML = `
    <div class="toolbar">
      <div class="search-box big">${icon('search')}<input class="input" placeholder="Rechercher un citoyen (nom, prénom, téléphone)…"></div>
      <div class="grow"></div>
      ${can('citizens.create') ? `<button class="btn primary encode">${icon('plus')}Encoder un citoyen</button>` : ''}
    </div>
    <h3 class="section-title">Derniers recensements</h3>
    <div class="census-grid"></div>`;
  attachSearch($('.search-box input', main), searchCitizens,
    (c) => `<span class="sr-name">${esc(c.name)} - ${esc(c.phone || '—')}</span><span class="sr-sub">Né(e) le ${esc(fmtDob(c.dob))}${c.wanted ? ' · <b class="txt-red">Recherché</b>' : ''}${c.missing ? ' · <b class="txt-amber">Disparu</b>' : ''}</span>`,
    (c) => navigate('citizen', { id: c.id }));
  const enc = $('.encode', main);
  if (enc) enc.onclick = () => openCitizenForm(null, (id) => navigate('citizen', { id }));
  const r = await api('citizens:recent');
  const grid = $('.census-grid', main);
  grid.innerHTML = r && r.items && r.items.length ? r.items.map((c) => `
    <button class="census-card" data-id="${c.id}">
      <div class="avatar lg">${c.photo ? imgTag(c.photo) : icon('user')}</div>
      <b>${esc(c.name)}</b><span class="muted">${esc(c.phone || '—')}</span>
      <span class="muted small">par ${esc(c.createdByName || '?')} · ${esc(fmtDate(c.createdAt))}</span>
    </button>`).join('') : '<div class="empty">Aucun citoyen recensé.</div>';
  hydrateImages(grid);
  $$('.census-card', grid).forEach((b) => b.onclick = () => navigate('citizen', { id: Number(b.dataset.id) }));
};

// Formulaire de recensement / modification
function openCitizenForm(citizen, onSaved) {
  const c = citizen || {};
  const eth = MDT.boot.ethnicities || [];
  const lic = MDT.boot.licences || {};
  const body = `
    <div class="citizen-form">
      <div class="cf-photo"><div class="photo-slot"></div></div>
      <div class="form-grid">
        <label class="field"><span>Prénom *</span><input class="input" data-k="firstname" value="${esc(c.firstname || '')}"></label>
        <label class="field"><span>Nom *</span><input class="input" data-k="lastname" value="${esc(c.lastname || '')}"></label>
        <label class="field"><span>Date de naissance</span><input class="input" data-k="dob" value="${esc(c.dob || '')}" placeholder="AAAA-MM-JJ"></label>
        <label class="field"><span>Sexe</span><select class="input" data-k="sex">${[['', '—'], ['m', 'Homme'], ['f', 'Femme']].map(([k, l]) => `<option value="${k}" ${String(c.sex || '').toLowerCase() === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="field"><span>Téléphone</span><input class="input" data-k="phone" value="${esc(c.phone || '')}"></label>
        <label class="field"><span>E-mail</span><input class="input" data-k="email" value="${esc(c.email || '')}"></label>
        <label class="field"><span>Poids (kg)</span><input class="input" type="number" data-k="weight" value="${esc(c.weight || '')}"></label>
        <label class="field"><span>Taille (cm)</span><input class="input" type="number" data-k="height" value="${esc(c.height || '')}"></label>
        <label class="field"><span>Ethnie</span><select class="input" data-k="ethnicity"><option value="">—</option>${eth.map((e) => `<option ${c.ethnicity === e ? 'selected' : ''}>${esc(e)}</option>`).join('')}</select></label>
        <label class="field"><span>Couleur de cheveux</span><input class="input" data-k="hair" value="${esc(c.hair || '')}"></label>
        <label class="field"><span>Couleur des yeux</span><input class="input" data-k="eyes" value="${esc(c.eyes || '')}"></label>
        <label class="field"><span>Permis de conduire</span><select class="input" data-k="licence">${Object.entries(lic).map(([k, l]) => `<option value="${k}" ${(c.licence || 'none') === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
        <label class="field full"><span>Adresse</span><input class="input" data-k="address" value="${esc(c.address || '')}"></label>
        <label class="field"><span>Appartenance (groupe, gang…)</span><input class="input" data-k="affiliation" value="${esc(c.affiliation || '')}"></label>
        <label class="field"><span>Emploi</span><input class="input" data-k="jobLabel" value="${esc(c.jobLabelOverride || '')}"></label>
      </div>
    </div>`;
  const m = openModal({
    title: citizen ? 'Modifier la fiche' : 'Encoder un citoyen', size: 'lg', body, backdropClose: false,
    buttons: [{ label: citizen ? 'Enregistrer' : 'Encoder', cls: 'primary', onClick: async (mm) => {
      const payload = { id: citizen && citizen.id, photo: photo.get()[0] || null };
      $$('[data-k]', mm.el).forEach((i) => { payload[i.dataset.k] = i.value.trim(); });
      if (!payload.firstname || !payload.lastname) return toast('Prénom et nom requis.', 'error');
      mm.busy(true);
      const r = await apiOk('citizens:save', payload, citizen ? 'Fiche modifiée.' : 'Citoyen recensé.');
      mm.busy(false);
      if (r) { mm.close(); if (onSaved) onSaved(r.id); }
    } }],
  });
  const photo = PhotoField($('.photo-slot', m.el), c.photo ? [c.photo] : [], { max: 1, label: 'Photo (CTRL+V ou double-clic)' });
}

// Fiche citoyen
const CITIZEN_ACTIONS = [
  { cap: 'casier', label: 'Extrait de casier judiciaire', run: (c) => openCasier(c.id) },
  { type: 'warrant', label: 'Demande de mandat d’arrêt', data: { kind: 'arrest' } },
  { type: 'ticket', label: 'Écrire un ticket routier' },
  { type: 'report', label: 'Écrire un rapport d’arrestation' },
  { type: 'arrest_file', label: 'Écrire un dossier d’arrestation' },
  { type: 'complaint', label: 'Encoder une plainte' },
  { type: 'deposition', label: 'Encoder une déposition' },
  { type: 'audition', label: 'Encoder une audition' },
  { type: 'bracelet', label: 'Encoder un bracelet électronique' },
  { type: 'medical', label: 'Créer un dossier médical' },
  { type: 'investigation', label: 'Ouvrir une enquête' },
  { type: 'weapon', label: 'Enregistrer une arme' },
];

Pages.citizen = async (main, args) => {
  const r = await apiOk('citizens:get', { id: args.id });
  if (!r) { main.innerHTML = '<div class="empty">Fiche introuvable.</div>'; return; }
  const c = r.citizen;
  const lic = MDT.boot.licences || {};
  const canFlag = can('citizens.flags');
  const flag = (key, label, on, colorOn) => `<div class="kv flag ${canFlag ? 'clickable' : ''}" data-flag="${key}" data-on="${on ? 1 : 0}"><span>${label}</span><b>${dot(on, colorOn)} ${on ? 'Oui' : 'Non'}</b></div>`;
  const licColor = { valid: 'green', invalid: 'red', suspended: 'amber', none: 'red' }[c.licence] || 'red';
  main.innerHTML = `
    <div class="back-row"><button class="btn ghost sm back">${icon('left')}Citoyens</button><div class="grow"></div>
      ${can('citizens.create') ? `<button class="btn ghost sm edit">${icon('edit')}Modifier</button>` : ''}
      ${can('citizens.delete') ? `<button class="btn ghost sm danger-txt del">${icon('trash')}</button>` : ''}</div>
    <div class="citizen-head card">
      <div class="avatar xl">${c.photo ? imgTag(c.photo) : icon('user')}</div>
      <div class="ch-main">
        <h2>${esc(c.name)} ${c.email ? `<span class="muted">&lt;${esc(c.email)}&gt;</span>` : ''}</h2>
        <div class="ch-sub"><span>${icon('calendar')} ${esc(fmtDobLong(c.dob))}</span><span>📞 ${esc(c.phone || '—')}</span><span class="muted">Recensé(e) le ${esc(fmtDate(c.createdAt))}${c.createdByName ? ` par ${esc(c.createdByName)}` : ''}</span></div>
        ${c.wanted ? `<div class="callout red">${icon('alert')} RECHERCHÉ(E)${c.wantedReason ? ` — ${esc(c.wantedReason)}` : ''}</div>` : ''}
        ${c.missing ? `<div class="callout amber">${icon('alert')} Signalé(e) disparu(e) depuis le ${esc(fmtDate(c.missingAt))}</div>` : ''}
        <div class="kv-grid citizen-kv">
          <div class="kv"><span>Poids</span><b>${c.weight ? `${esc(c.weight)} kg` : '—'}</b></div>
          <div class="kv"><span>Taille</span><b>${c.height ? `${esc(c.height)} cm` : '—'}</b></div>
          <div class="kv"><span>Sexe</span><b>${esc(String(c.sex || '').toLowerCase().startsWith('f') ? 'Femme' : (c.sex ? 'Homme' : '—'))}</b></div>
          <div class="kv"><span>Adresse</span><b>${esc(c.address || '—')}</b></div>
          <div class="kv"><span>Ethnie</span><b>${esc(c.ethnicity || '—')}</b></div>
          <div class="kv"><span>Couleur de cheveux</span><b>${esc(c.hair || '—')}</b></div>
          <div class="kv"><span>Couleur des yeux</span><b>${esc(c.eyes || '—')}</b></div>
          <div class="kv"><span>Appartenance</span><b>${esc(c.affiliation || '—')}</b></div>
          <div class="kv"><span>Emploi</span><b>${esc(c.job || '—')}</b></div>
          <div class="kv"><span>Permis de conduire</span><b><span class="dot ${licColor}"></span> ${esc(lic[c.licence] || '—')}</b></div>
          ${flag('deceased', 'Décédé', c.deceased, 'grey')}
          ${flag('wanted', 'Wanted', c.wanted, 'red')}
          ${flag('missing', 'Disparu', c.missing, 'amber')}
          ${flag('ppa_civil', 'PPA civil', c.ppaCivil)}
          ${flag('ppa_hunt', 'PPA de chasse', c.ppaHunt)}
          ${flag('ppa_pro', 'PPA pro', c.ppaPro)}
        </div>
      </div>
    </div>
    <div class="action-grid"></div>
    <div class="card">
      <div class="tabs scroll citizen-tabs">${r.tabs.map((t, i) => `<button class="tab ${i === 0 ? 'active' : ''}" data-type="${t.type}">${esc(t.label)} <span class="count">${t.count}</span></button>`).join('')}</div>
      <div class="tab-body"></div>
    </div>`;
  hydrateImages(main);
  $('.back', main).onclick = () => navigate('citizens');
  const editBtn = $('.edit', main);
  if (editBtn) editBtn.onclick = () => openCitizenForm(Object.assign({}, c, { jobLabelOverride: c.jobLabel || '' }), () => Pages.citizen(main, args));
  const delBtn = $('.del', main);
  if (delBtn) delBtn.onclick = async () => { if (await confirmBox(`Supprimer la fiche de ${c.name} ?`, 'Supprimer', true) && await apiOk('citizens:delete', { id: c.id }, 'Fiche supprimée.')) navigate('citizens'); };
  // Les dots : le vert = oui. Pour « Wanted », « Disparu », « Décédé » : rouge = oui.
  $$('.flag', main).forEach((f) => {
    const on = f.dataset.on === '1';
    const k = f.dataset.flag;
    const d = $('.dot', f);
    if (['wanted', 'missing', 'deceased'].includes(k)) d.className = `dot ${on ? 'red' : 'green'}`;
    if (!canFlag) return;
    f.title = 'Cliquer pour modifier';
    f.onclick = async () => {
      let reason;
      if (k === 'wanted' && !on) { reason = await promptBox('Avis de recherche', 'Motif', '', true); if (reason === null) return; }
      if (await apiOk('citizens:flag', { id: c.id, flag: k, value: !on, reason }, 'Fiche mise à jour.')) Pages.citizen(main, args);
    };
  });
  // Boutons d'action
  const grid = $('.action-grid', main);
  CITIZEN_ACTIONS.forEach((a) => {
    if (a.cap && !can(a.cap)) return;
    if (a.type && !(MDT.types[a.type] && MDT.types[a.type].create)) return;
    const b = document.createElement('button');
    b.className = 'btn action';
    b.textContent = a.label;
    b.onclick = () => (a.run ? a.run(c) : openRecordForm(a.type, { citizen: { id: c.id, name: c.name }, data: a.data, onSaved: () => Pages.citizen(main, Object.assign({}, args, { tab: a.type })) }));
    grid.appendChild(b);
  });
  // Onglets
  const tabBody = $('.tab-body', main);
  const showTab = (type) => {
    $$('.citizen-tabs .tab', main).forEach((t) => t.classList.toggle('active', t.dataset.type === type));
    renderRecordList(tabBody, type, { citizenId: c.id, citizen: { id: c.id, name: c.name }, noSearch: true, size: 10, createLabel: 'Ajouter', emptyText: 'Aucun document de ce type.' });
  };
  $$('.citizen-tabs .tab', main).forEach((t) => t.onclick = () => showTab(t.dataset.type));
  if (r.tabs.length) showTab(args.tab && r.tabs.find((t) => t.type === args.tab) ? args.tab : r.tabs[0].type);
  else tabBody.innerHTML = '<div class="empty">Aucun document accessible.</div>';
};

async function openCasier(id) {
  const r = await apiOk('citizens:casier', { id });
  if (!r) return;
  const c = r.citizen;
  const totalFine = r.records.reduce((a, x) => a + (Number(x.fine) || 0), 0);
  const totalJail = r.records.reduce((a, x) => a + (Number(x.jail) || 0), 0);
  openModal({
    title: 'Extrait de casier judiciaire', size: 'lg', footer: false,
    body: `<div class="casier">
      <div class="casier-head">${icon('shield', 'big')}<div><h2>${esc(c.name)}</h2><div class="muted">Né(e) le ${esc(fmtDobLong(c.dob))} · ${esc(c.phone || '')}</div></div>
        <div class="grow"></div><div class="muted small right">Délivré par ${esc(r.issuedBy)}<br>${esc(fmtLong(r.issuedAt))}</div></div>
      <div class="kv-grid"><div class="kv"><span>Documents</span><b>${r.records.length}</b></div><div class="kv"><span>Total amendes</span><b>${money(totalFine)}</b></div><div class="kv"><span>Total prison</span><b>${totalJail} min</b></div>
        <div class="kv"><span>Statut</span><b>${c.wanted ? '<span class="txt-red">Recherché(e)</span>' : 'Libre'}</b></div></div>
      ${r.records.length ? r.records.map((x) => `<div class="casier-row"><div class="cr-head"><b>${esc(x.ref || '')}</b> ${esc(typeLabel(x.type))} — ${esc(x.title || '')} ${x.status ? statusBadge((MDT.types[x.type] || {}).status, x.status) : ''}<span class="grow"></span><span class="muted">${esc(fmtDate(x.createdAt))} · ${esc(x.authorName || '')}</span></div>
        ${x.charges.length ? `<ul>${x.charges.map((ch) => `<li>${esc(ch.label)}${ch.qty > 1 ? ` ×${ch.qty}` : ''} <span class="muted">${money(ch.fine * (ch.qty || 1))}${ch.jail ? ` · ${ch.jail * (ch.qty || 1)} min` : ''}</span></li>`).join('')}</ul>` : ''}
        ${x.verdict ? `<div class="muted">Verdict : ${esc(x.verdict)}</div>` : ''}</div>`).join('') : '<div class="empty">Casier judiciaire vierge.</div>'}
    </div>`,
  });
}

/* ------------------------------ Annuaire ------------------------------ */
Pages.directory = async (main) => {
  main.innerHTML = `<div class="toolbar"><div class="search-box">${icon('search')}<input class="input" placeholder="Filtrer (nom, matricule, grade, pôle)…"></div>
    <label class="switch-label"><label class="switch"><input type="checkbox" class="online-only"><i></i></label>Connectés récemment</label></div><div class="dir-body"></div>`;
  const r = await apiOk('directory:list');
  if (!r) return;
  r.people = r.people || [];
  const render = () => {
    const q = $('.search-box input', main).value.toLowerCase();
    const online = $('.online-only', main).checked;
    const groups = {};
    r.people.filter((p) => (!online || p.online) && (!q || [p.name, p.matricule, p.grade, p.division].join(' ').toLowerCase().includes(q)))
      .forEach((p) => { (groups[p.station] = groups[p.station] || []).push(p); });
    $('.dir-body', main).innerHTML = Object.keys(groups).length ? Object.entries(groups).map(([station, list]) => `
      <h3 class="section-title">${esc(station)} <span class="muted">(${list.length})</span></h3>
      <table class="table"><thead><tr><th></th><th>Matricule</th><th>Nom</th><th>Grade</th><th>Pôle</th><th>Téléphone</th></tr></thead><tbody>
      ${list.map((p) => `<tr><td>${dot(p.online, 'green')}</td><td>${esc(p.matricule || '—')}</td><td><b>${esc(p.name)}</b></td><td>${esc(p.grade || '')}</td><td>${esc(p.division || '—')}</td><td>${esc(p.phone || '—')}</td></tr>`).join('')}
      </tbody></table>`).join('') : '<div class="empty">Personne.</div>';
  };
  $('.search-box input', main).addEventListener('input', debounce(render, 150));
  $('.online-only', main).onchange = render;
  render();
};

/* ------------------------------ Pôles ------------------------------ */
Pages.poles = async (main) => {
  const r = await apiOk('poles:list');
  if (!r) return;
  r.poles = r.poles || [];
  main.innerHTML = r.poles.length ? `<div class="pole-grid">${r.poles.map((p) => `
    <div class="card pole"><div class="card-head"><h3>${esc(p.name)}</h3><span class="muted small">${esc(p.station || '')}${p.radio ? ` · Radio ${esc(p.radio)}` : ''}</span></div>
      ${p.description ? `<p class="muted">${esc(p.description)}</p>` : ''}
      <div class="pole-members">${p.members.length ? p.members.map((m) => `<div class="member"><b>${esc(m.name)}</b><span class="muted">${esc(m.matricule || '')} · ${esc(m.grade || '')}</span>${m.leader ? '<span class="badge blue">Responsable</span>' : ''}</div>`).join('') : '<span class="muted">Aucun membre.</span>'}</div>
    </div>`).join('')}</div>` : '<div class="empty">Aucun pôle. Les pôles se créent dans Administration → Pôles.</div>';
};
