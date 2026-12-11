/* =====================================================================
   MDT — Administration : comptes, grades & permissions, services, pôles,
   journal (remplace la gestion faite dans la tablette de police en jeu)
   ===================================================================== */
'use strict';

Pages.admin = async (main, args) => {
  const r = await apiOk('admin:get');
  if (!r) { main.innerHTML = '<div class="empty">Accès refusé.</div>'; return; }
  const tab = (args && args.tab) || 'users';
  const TABS = { users: 'Comptes', grades: 'Grades & permissions', services: 'Services', divisions: 'Pôles', logs: 'Journal' };
  main.innerHTML = `<div class="tabs">${Object.entries(TABS).map(([k, l]) => `<button class="tab ${k === tab ? 'active' : ''}" data-t="${k}">${esc(l)}</button>`).join('')}</div><div class="admin-body"></div>`;
  $$('.tab', main).forEach((b) => b.onclick = () => Pages.admin(main, { tab: b.dataset.t }));
  const body = $('.admin-body', main);
  const reload = () => Pages.admin(main, { tab });
  const gradeName = (id) => { const g = r.grades.find((x) => x.id === id); return g ? g.name : '—'; };
  const serviceName = (job) => { const s = r.services.find((x) => x.job === job); return s ? s.label : '—'; };
  const divisionName = (id) => { const d = r.divisions.find((x) => x.id === id); return d ? d.name : '—'; };
  const userName = (id) => { const u = r.users.find((x) => x.id === id); return u ? `${u.firstname} ${u.lastname}`.trim() : '—'; };
  const opts = (list, val, key, label, empty) => `${empty !== false ? '<option value="">—</option>' : ''}${list.map((x) => `<option value="${esc(x[key])}" ${String(x[key]) === String(val ?? '') ? 'selected' : ''}>${esc(x[label])}</option>`).join('')}`;

  /* ------------------------------ Comptes ------------------------------ */
  if (tab === 'users') {
    const render = (q) => {
      const f = (q || '').toLowerCase();
      const list = r.users.filter((u) => !f || `${u.firstname} ${u.lastname} ${u.email || ''} ${u.matricule || ''}`.toLowerCase().includes(f));
      $('.admin-list', body).innerHTML = list.length ? `<table class="table hover"><thead><tr><th></th><th>Matricule</th><th>Nom</th><th>E-mail</th><th>Service</th><th>Grade</th><th>Pôle</th><th>Statut</th></tr></thead><tbody>
        ${list.map((u) => `<tr data-id="${esc(u.id)}"><td>${dot(u.last_seen && Date.now() / 1000 - u.last_seen < 300, 'green')}</td><td>${esc(u.matricule || '—')}</td>
          <td><b>${esc(`${u.firstname} ${u.lastname}`)}</b>${u.is_admin ? ' <span class="badge blue">Admin</span>' : ''}</td><td>${esc(u.email || '')}</td>
          <td>${esc(serviceName(u.job))}</td><td>${esc(gradeName(u.grade_id))}</td><td>${esc(divisionName(u.division_id))}</td>
          <td>${u.active ? '<span class="badge green">Actif</span>' : '<span class="badge grey">Désactivé</span>'}</td></tr>`).join('')}</tbody></table>`
        : '<div class="empty">Aucun compte.</div>';
      $$('tr[data-id]', body).forEach((tr) => tr.onclick = () => editUser(r.users.find((u) => u.id === tr.dataset.id)));
    };
    body.innerHTML = `<div class="toolbar"><div class="search-box">${icon('search')}<input class="input" placeholder="Rechercher un compte…"></div><div class="grow"></div>
      <button class="btn primary add">${icon('plus')}Créer un compte</button></div><div class="admin-list"></div>
      <p class="muted small">Chaque personne se connecte avec son e-mail et son mot de passe. Le grade donne le rôle (Police, EMS, DOJ, ARE, Externe) et les droits.</p>`;
    $('.search-box input', body).addEventListener('input', debounce((e) => render(e.target.value), 150));
    $('.add', body).onclick = () => editUser(null);
    render('');
  }

  function editUser(u) {
    const isNew = !u;
    u = u || { active: true };
    const m = openModal({
      title: isNew ? 'Créer un compte' : 'Modifier le compte', size: 'md', backdropClose: false,
      body: `<div class="form-grid">
        <label class="field"><span>Prénom *</span><input class="input" id="u-fn" value="${esc(u.firstname || '')}"></label>
        <label class="field"><span>Nom *</span><input class="input" id="u-ln" value="${esc(u.lastname || '')}"></label>
        <label class="field"><span>E-mail *</span><input class="input" id="u-em" type="email" value="${esc(u.email || '')}" autocomplete="off"></label>
        <label class="field"><span>${isNew ? 'Mot de passe *' : 'Nouveau mot de passe (laisser vide)'}</span><input class="input" id="u-pw" type="password" autocomplete="new-password"></label>
        <label class="field"><span>Matricule</span><input class="input" id="u-mat" value="${esc(u.matricule || '')}" placeholder="ex. 1-ADAM-12"></label>
        <label class="field"><span>Téléphone</span><input class="input" id="u-ph" value="${esc(u.phone || '')}"></label>
        <label class="field"><span>Service</span><select class="input" id="u-job">${opts(r.services, u.job, 'job', 'label')}</select></label>
        <label class="field"><span>Grade</span><select class="input" id="u-gr">${opts(r.grades.map((g) => ({ id: g.id, label: `${g.name} (${r.roles[g.role] || g.role})` })), u.grade_id, 'id', 'label')}</select></label>
        <label class="field"><span>Pôle / spécialité</span><select class="input" id="u-div">${opts(r.divisions, u.division_id, 'id', 'name')}</select></label>
        <div class="field"><span>Options</span>
          <label class="switch-label"><label class="switch"><input type="checkbox" id="u-act" ${u.active !== false ? 'checked' : ''}><i></i></label>Compte actif</label>
          <label class="switch-label"><label class="switch"><input type="checkbox" id="u-adm" ${u.is_admin ? 'checked' : ''}><i></i></label>Administrateur du MDT</label></div>
      </div>`,
      buttons: [
        !isNew && u.id !== r.me && { label: 'Supprimer', cls: 'ghost danger-txt', onClick: async (mm) => {
          if (!await confirmBox(`Supprimer définitivement le compte de ${u.firstname} ${u.lastname} ?`, 'Supprimer', true)) return;
          const res = await apiOk('admin:userDelete', { id: u.id }, 'Compte supprimé.');
          if (res) { if (res.warning) toast(res.warning, 'error'); mm.close(); reload(); }
        } },
        { label: isNew ? 'Créer' : 'Enregistrer', cls: 'primary', onClick: async (mm) => {
          const v = (s) => $(s, mm.el).value;
          mm.busy(true);
          const res = await apiOk('admin:userSave', {
            id: u.id, firstname: v('#u-fn'), lastname: v('#u-ln'), email: v('#u-em'), password: v('#u-pw'), matricule: v('#u-mat'), phone: v('#u-ph'),
            job: v('#u-job'), gradeId: v('#u-gr') ? Number(v('#u-gr')) : null, divisionId: v('#u-div') ? Number(v('#u-div')) : null,
            active: $('#u-act', mm.el).checked, isAdmin: $('#u-adm', mm.el).checked,
          }, isNew ? 'Compte créé.' : 'Compte modifié.');
          mm.busy(false);
          if (res) { mm.close(); reload(); }
        } },
      ].filter(Boolean),
    });
  }

  /* ------------------------------ Grades ------------------------------ */
  if (tab === 'grades') {
    body.innerHTML = `<div class="toolbar"><p class="muted">Le rôle donne les droits de base (Police : fiches, casier, mandats, code pénal, annuaire… ; EMS : fiches et dossiers médicaux ; DOJ : casier, mandats et approbation ; ARE : enquêtes). Les permissions cochées s’ajoutent.</p><div class="grow"></div>
      <button class="btn primary add">${icon('plus')}Nouveau grade</button></div>
      ${r.grades.length ? `<table class="table hover"><thead><tr><th>Grade</th><th>Rôle</th><th>Niveau</th><th>Permissions</th><th>Comptes</th></tr></thead><tbody>
      ${r.grades.map((g) => `<tr data-id="${g.id}"><td><b>${esc(g.name)}</b></td><td>${esc(r.roles[g.role] || g.role)}</td><td>${g.level}</td>
        <td class="muted small">${(g.perms || []).length} permission(s)</td><td>${r.users.filter((u) => u.grade_id === g.id).length}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Aucun grade.</div>'}`;
    $('.add', body).onclick = () => editGrade(null);
    $$('tr[data-id]', body).forEach((tr) => tr.onclick = () => editGrade(r.grades.find((g) => g.id === Number(tr.dataset.id))));
  }

  function editGrade(g) {
    const isNew = !g;
    g = g || { role: 'police', level: 0, perms: [], sort: r.grades.length + 1 };
    const sel = new Set(g.perms || []);
    const m = openModal({
      title: isNew ? 'Nouveau grade' : `Grade : ${esc(g.name)}`, size: 'lg', backdropClose: false,
      body: `<div class="form-grid">
        <label class="field"><span>Nom *</span><input class="input" id="g-n" value="${esc(g.name || '')}" placeholder="ex. Sergent"></label>
        <label class="field"><span>Rôle</span><select class="input" id="g-r">${Object.entries(r.roles).map(([k, l]) => `<option value="${k}" ${g.role === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
        <label class="field"><span>Niveau (tri de l’annuaire)</span><input class="input" id="g-l" type="number" min="0" value="${g.level || 0}"></label>
        <label class="field"><span>Ordre d’affichage</span><input class="input" id="g-s" type="number" min="0" value="${g.sort || 0}"></label>
        <div class="field full"><span>Permissions</span><div class="perm-grid">${r.perms.map((x) => `<label class="perm"><input type="checkbox" value="${esc(x.key)}" ${sel.has(x.key) ? 'checked' : ''}><span>${esc(x.label)}</span></label>`).join('')}</div></div>
      </div>`,
      buttons: [
        !isNew && { label: 'Supprimer', cls: 'ghost danger-txt', onClick: async (mm) => {
          if (await confirmBox(`Supprimer le grade « ${g.name} » ?`, 'Supprimer', true) && await apiOk('admin:gradeDelete', { id: g.id }, 'Grade supprimé.')) { mm.close(); reload(); }
        } },
        { label: 'Enregistrer', cls: 'primary', onClick: async (mm) => {
          const perms = $$('.perm input', mm.el).filter((i) => i.checked).map((i) => i.value);
          if (await apiOk('admin:gradeSave', { id: g.id, name: $('#g-n', mm.el).value, role: $('#g-r', mm.el).value, level: Number($('#g-l', mm.el).value), sort: Number($('#g-s', mm.el).value), perms }, 'Grade enregistré.')) { mm.close(); reload(); }
        } },
      ].filter(Boolean),
    });
    return m;
  }

  /* ------------------------------ Services ------------------------------ */
  if (tab === 'services') {
    body.innerHTML = `<div class="toolbar"><p class="muted">Services = employeurs (LSPD, BCSO, EMS, cabinets d’avocats…). Les services de type « Police » apparaissent comme postes de police dans les rapports ; le nom du service choisit aussi l’en-tête des documents générés (LSPD, BCSO…).</p><div class="grow"></div>
      <button class="btn primary add">${icon('plus')}Nouveau service</button></div>
      <table class="table hover"><thead><tr><th>Identifiant</th><th>Nom</th><th>Type</th><th>Comptes</th></tr></thead><tbody>
      ${r.services.map((s) => `<tr data-job="${esc(s.job)}"><td>${esc(s.job)}</td><td><b>${esc(s.label)}</b></td><td>${esc(r.kinds[s.kind] || s.kind)}</td><td>${r.users.filter((u) => u.job === s.job).length}</td></tr>`).join('')}</tbody></table>`;
    $('.add', body).onclick = () => editService(null);
    $$('tr[data-job]', body).forEach((tr) => tr.onclick = () => editService(r.services.find((s) => s.job === tr.dataset.job)));
  }

  function editService(s) {
    const isNew = !s;
    s = s || { kind: 'police', sort: r.services.length + 1 };
    openModal({
      title: isNew ? 'Nouveau service' : `Service : ${esc(s.label)}`, size: 'md', backdropClose: false,
      body: `<div class="form-grid">
        <label class="field"><span>Identifiant * (minuscules, sans espace)</span><input class="input" id="s-j" value="${esc(s.job || '')}" placeholder="ex. lspd"></label>
        <label class="field"><span>Nom *</span><input class="input" id="s-l" value="${esc(s.label || '')}" placeholder="ex. LSPD"></label>
        <label class="field"><span>Type</span><select class="input" id="s-k">${Object.entries(r.kinds).map(([k, l]) => `<option value="${k}" ${s.kind === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
        <label class="field"><span>Ordre</span><input class="input" id="s-s" type="number" min="0" value="${s.sort || 0}"></label></div>`,
      buttons: [
        !isNew && { label: 'Supprimer', cls: 'ghost danger-txt', onClick: async (mm) => {
          if (await confirmBox(`Supprimer le service « ${s.label} » ?`, 'Supprimer', true) && await apiOk('admin:serviceDelete', { job: s.job }, 'Service supprimé.')) { mm.close(); reload(); }
        } },
        { label: 'Enregistrer', cls: 'primary', onClick: async (mm) => {
          if (await apiOk('admin:serviceSave', { original: s.job, job: $('#s-j', mm.el).value, label: $('#s-l', mm.el).value, kind: $('#s-k', mm.el).value, sort: Number($('#s-s', mm.el).value) }, 'Service enregistré.')) { mm.close(); reload(); }
        } },
      ].filter(Boolean),
    });
  }

  /* ------------------------------ Pôles ------------------------------ */
  if (tab === 'divisions') {
    body.innerHTML = `<div class="toolbar"><p class="muted">Pôles / spécialités (ex. divisions de police). Les membres se choisissent dans la fiche de chaque compte.</p><div class="grow"></div>
      <button class="btn primary add">${icon('plus')}Nouveau pôle</button></div>
      ${r.divisions.length ? `<table class="table hover"><thead><tr><th>Pôle</th><th>Service</th><th>Responsable</th><th>Radio</th><th>Membres</th></tr></thead><tbody>
      ${r.divisions.map((d) => `<tr data-id="${d.id}"><td><b>${esc(d.name)}</b></td><td>${esc(serviceName(d.job))}</td><td>${esc(d.leader_id ? userName(d.leader_id) : '—')}</td><td>${esc(d.radio_freq || '—')}</td><td>${r.users.filter((u) => u.division_id === d.id).length}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Aucun pôle.</div>'}`;
    $('.add', body).onclick = () => editDivision(null);
    $$('tr[data-id]', body).forEach((tr) => tr.onclick = () => editDivision(r.divisions.find((d) => d.id === Number(tr.dataset.id))));
  }

  function editDivision(d) {
    const isNew = !d;
    d = d || {};
    const users = r.users.map((u) => ({ id: u.id, label: `${u.matricule ? `${u.matricule} | ` : ''}${u.firstname} ${u.lastname}` }));
    openModal({
      title: isNew ? 'Nouveau pôle' : `Pôle : ${esc(d.name)}`, size: 'md', backdropClose: false,
      body: `<div class="form-grid">
        <label class="field"><span>Nom *</span><input class="input" id="d-n" value="${esc(d.name || '')}" placeholder="ex. Brigade criminelle"></label>
        <label class="field"><span>Service</span><select class="input" id="d-j">${opts(r.services, d.job, 'job', 'label')}</select></label>
        <label class="field"><span>Responsable</span><select class="input" id="d-l">${opts(users, d.leader_id, 'id', 'label')}</select></label>
        <label class="field"><span>Fréquence radio</span><input class="input" id="d-r" value="${esc(d.radio_freq || '')}"></label>
        <label class="field full"><span>Description</span><textarea class="input" rows="3" id="d-d">${esc(d.description || '')}</textarea></label></div>`,
      buttons: [
        !isNew && { label: 'Supprimer', cls: 'ghost danger-txt', onClick: async (mm) => {
          if (await confirmBox(`Supprimer le pôle « ${d.name} » ?`, 'Supprimer', true) && await apiOk('admin:divisionDelete', { id: d.id }, 'Pôle supprimé.')) { mm.close(); reload(); }
        } },
        { label: 'Enregistrer', cls: 'primary', onClick: async (mm) => {
          if (await apiOk('admin:divisionSave', { id: d.id, name: $('#d-n', mm.el).value, job: $('#d-j', mm.el).value, leaderId: $('#d-l', mm.el).value, radio: $('#d-r', mm.el).value, description: $('#d-d', mm.el).value }, 'Pôle enregistré.')) { mm.close(); reload(); }
        } },
      ].filter(Boolean),
    });
  }

  /* ------------------------------ Journal ------------------------------ */
  if (tab === 'logs') {
    const st = { page: 0, query: '' };
    body.innerHTML = `<div class="toolbar"><div class="search-box">${icon('search')}<input class="input" placeholder="Filtrer (agent, action, détail)…"></div></div><div class="list-body"></div>`;
    const list = $('.list-body', body);
    const load = async () => {
      const res = await apiOk('admin:logs', st);
      if (!res) return;
      list.innerHTML = res.items.length ? `<table class="table"><thead><tr><th>Date</th><th>Agent</th><th>Action</th><th>Détails</th></tr></thead><tbody>
        ${res.items.map((x) => `<tr><td>${esc(fmtDateTime(x.created_at))}</td><td>${esc(x.actor_name || '')}</td><td><b>${esc(x.action)}</b></td><td>${esc(x.details || '')}</td></tr>`).join('')}</tbody></table>`
        : '<div class="empty">Journal vide.</div>';
      list.appendChild(pager(res.total, res.page, res.size, (pg) => { st.page = pg; load(); }));
    };
    $('.search-box input', body).addEventListener('input', debounce((e) => { st.query = e.target.value.trim(); st.page = 0; load(); }, 300));
    load();
  }
};
