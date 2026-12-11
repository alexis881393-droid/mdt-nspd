/* =====================================================================
   LXO MDT — preuves photos, registres, mandats, code pénal,
   calculateur, sanctions, dossiers
   ===================================================================== */
'use strict';

/* ------------------------------ Listes simples ------------------------------ */
const listPage = (type, opts) => (main) => {
  main.innerHTML = '<div class="page-list"></div>';
  renderRecordList($('.page-list', main), type, opts);
};
Pages.operations = listPage('operation', { createLabel: 'Nouveau rapport d’opération' });
Pages.complaints = listPage('complaint', { createLabel: 'Encoder une plainte' });
Pages.weapons = listPage('weapon', { createLabel: 'Enregistrer une arme' });
Pages.clamps = listPage('clamp', { createLabel: 'Poser un sabot' });
Pages.warrants = listPage('warrant', { createLabel: 'Demande de mandat' });
Pages.investigations = listPage('investigation', { createLabel: 'Ouvrir une enquête', emptyText: 'Aucune enquête (vous voyez celles que vous avez créées ou auxquelles vous êtes invité).' });
Pages.medical = listPage('medical', { createLabel: 'Nouveau dossier médical' });
Pages.myReports = listPage('report', { mine: true, createLabel: 'Écrire un rapport d’arrestation' });
Pages.myArrestFiles = listPage('arrest_file', { mine: true, createLabel: 'Écrire un dossier d’arrestation' });
Pages.myAuditions = listPage('audition', { mine: true, createLabel: 'Encoder une audition' });
Pages.myIncidents = listPage('incident', { mine: true, createLabel: 'Écrire un rapport d’incident' });

// Dossiers partagés (invitations : DOJ, EMS, ARE, avocats)
Pages.shared = (main) => {
  const types = ['arrest_file', 'report', 'investigation', 'operation'].filter((t) => MDT.types[t] && (MDT.types[t].viewAll || MDT.types[t].create || can('invitable')));
  main.innerHTML = `<p class="muted">Documents auxquels vous avez été invité(e) ou que vous avez rédigés.</p>
    <div class="tabs">${types.map((t, i) => `<button class="tab ${i === 0 ? 'active' : ''}" data-t="${t}">${esc(typeLabel(t))}</button>`).join('')}</div><div class="page-list"></div>`;
  const show = (t) => {
    $$('.tab', main).forEach((b) => b.classList.toggle('active', b.dataset.t === t));
    renderRecordList($('.page-list', main), t, { allowCreate: false, emptyText: 'Aucun document partagé avec vous.' });
  };
  $$('.tab', main).forEach((b) => b.onclick = () => show(b.dataset.t));
  if (types.length) show(types[0]);
};

/* ------------------------------ Registre des délits ------------------------------ */
Pages.offences = (main) => {
  const st = { page: 0, query: '' };
  main.innerHTML = `<div class="toolbar"><div class="search-box">${icon('search')}<input class="input" placeholder="Rechercher (charge, citoyen)…"></div></div><div class="list-body"></div>`;
  const body = $('.list-body', main);
  const load = async () => {
    const r = await apiOk('registers:offences', st);
    if (!r) return;
    body.innerHTML = r.items.length ? `<table class="table hover"><thead><tr><th>Date</th><th>Citoyen</th><th>Charge</th><th>Qté</th><th>Amende</th><th>Prison</th><th>Document</th><th>Agent</th></tr></thead><tbody>
      ${r.items.map((x) => `<tr data-id="${x.record_id}"><td>${esc(fmtDateTime(x.created_at))}</td><td>${esc((x.citizen_name || '').trim() || '—')}</td><td><b>${esc(x.label)}</b></td><td>${x.qty || 1}</td><td>${money(x.fine * (x.qty || 1))}</td><td>${x.jail ? `${x.jail * (x.qty || 1)} min` : '—'}</td><td>${esc(x.ref || '')}</td><td>${esc(x.author_name || '')}</td></tr>`).join('')}
      </tbody></table>` : '<div class="empty">Aucun délit enregistré.</div>';
    $$('tr[data-id]', body).forEach((tr) => tr.onclick = () => openRecord(Number(tr.dataset.id)));
    body.appendChild(pager(r.total, r.page, r.size, (p) => { st.page = p; load(); }));
  };
  $('.search-box input', main).addEventListener('input', debounce((e) => { st.query = e.target.value.trim(); st.page = 0; load(); }, 300));
  load();
};

/* ------------------------------ Bracelets ------------------------------ */
Pages.bracelets = (main) => {
  main.innerHTML = '<div class="page-list"></div>';
  renderRecordList($('.page-list', main), 'bracelet', { createLabel: 'Encoder un bracelet' });
};

/* ------------------------------ Véhicules ------------------------------ */
Pages.vehicles = (main) => {
  main.innerHTML = `<div class="page-list"></div>
    <div class="toolbar"><h3 class="section-title">Plaques signalées (LAPI)</h3><div class="grow"></div><button class="btn primary sm add-plate">${icon('plus')}Signaler une plaque</button></div>
    <div class="flagged"></div>`;
  renderRecordList($('.page-list', main), 'vehicle', { createLabel: 'Signaler un véhicule' });
  const loadPlates = async () => {
    const r = await api('registers:flagged');
    const rows = (r && r.flagged) || [];
    const host = $('.flagged', main);
    host.innerHTML = rows.length ? `<table class="table"><thead><tr><th>Plaque</th><th>Motif</th><th>Signalé par</th><th>Date</th><th></th></tr></thead><tbody>
      ${rows.map((f) => `<tr><td><b>${esc(f.plate)}</b></td><td>${esc(f.reason || '')}</td><td>${esc(f.flagged_by_name || '')}</td><td>${esc(fmtDateTime(f.created_at))}</td>
        <td class="right"><button class="icon-btn sm danger-txt" data-del="${f.id}" title="Retirer">${icon('trash')}</button></td></tr>`).join('')}
      </tbody></table>` : '<div class="empty">Aucune plaque signalée.</div>';
    $$('[data-del]', host).forEach((b) => b.onclick = async () => {
      if (await confirmBox('Retirer ce signalement ?', 'Retirer', true) && await apiOk('plates:delete', { id: Number(b.dataset.del) }, 'Signalement retiré.')) loadPlates();
    });
  };
  $('.add-plate', main).onclick = () => {
    openModal({
      title: 'Signaler une plaque', size: 'sm',
      body: `<div class="form-grid"><label class="field full"><span>Plaque *</span><input class="input" id="fp-p" maxlength="12" placeholder="ABC 123"></label>
        <label class="field full"><span>Motif</span><input class="input" id="fp-r" maxlength="200" placeholder="Véhicule volé, recherché…"></label></div>`,
      buttons: [{ label: 'Signaler', cls: 'primary', onClick: async (mm) => {
        if (await apiOk('plates:save', { plate: $('#fp-p', mm.el).value, reason: $('#fp-r', mm.el).value }, 'Plaque signalée.')) { mm.close(); loadPlates(); }
      } }],
    });
  };
  loadPlates();
};

/* ------------------------------ Preuves photos ------------------------------ */
const tagInfo = (id) => (MDT.boot.tags || []).find((t) => t.id === id) || { id, label: id, color: '#64748b' };

Pages.evidence = (main) => {
  const st = { page: 0, query: '' };
  main.innerHTML = `<div class="toolbar"><div class="search-box">${icon('search')}<input class="input" placeholder="Rechercher un dossier…"></div><div class="grow"></div>
    <button class="btn primary add">${icon('plus')}Créer un dossier</button></div><div class="folder-grid"></div><div class="pg-host"></div>`;
  const load = async () => {
    const r = await apiOk('folders:list', st);
    if (!r) return;
    const grid = $('.folder-grid', main);
    grid.innerHTML = r.items.length ? r.items.map((f) => `
      <div class="folder-card"><div class="fc-top">${icon('folder', 'big')}<button class="icon-btn" data-menu="${f.id}">${icon('dots')}</button></div>
        <b>${esc(f.title)}</b><span class="muted small">${esc(fmtDateTime(f.created_at))} · ${esc(f.created_by_name || '')}</span>
        <button class="btn ghost sm open" data-id="${f.id}">Voir le dossier</button></div>`).join('') : '<div class="empty">Aucun dossier photo.</div>';
    $$('.open', grid).forEach((b) => b.onclick = () => navigate('folder', { id: Number(b.dataset.id) }));
    $$('[data-menu]', grid).forEach((b) => b.onclick = () => {
      const f = r.items.find((x) => x.id === Number(b.dataset.menu));
      popMenu(b, [
        { label: 'Renommer', icon: 'edit', onClick: async () => { const t = await promptBox('Renommer le dossier', 'Titre', f.title); if (t && await apiOk('folders:save', { id: f.id, title: t }, 'Dossier renommé.')) load(); } },
        { label: 'Supprimer', icon: 'trash', danger: true, onClick: async () => { if (await confirmBox(`Supprimer le dossier « ${f.title} » et ses photos ?`, 'Supprimer', true) && await apiOk('folders:delete', { id: f.id }, 'Dossier supprimé.')) load(); } },
      ]);
    });
    const pg = $('.pg-host', main);
    pg.innerHTML = '';
    pg.appendChild(pager(r.total, r.page, r.size, (p) => { st.page = p; load(); }));
  };
  $('.search-box input', main).addEventListener('input', debounce((e) => { st.query = e.target.value.trim(); st.page = 0; load(); }, 300));
  $('.add', main).onclick = async () => {
    const t = await promptBox('Créer un dossier', 'Titre du dossier (ex. : Braquage Fleeca 12/03)', '');
    if (!t) return;
    const r = await apiOk('folders:save', { title: t }, 'Dossier créé.');
    if (r) navigate('folder', { id: r.id });
  };
  load();
};

Pages.folder = async (main, args) => {
  const st = { filter: 'all', group: false, auto: '' };
  try { st.group = localStorage.getItem('mdt_group_tags') === '1'; } catch (e) { /* stockage indisponible */ }
  let data = null;
  const load = async () => {
    data = await apiOk('folders:get', { id: args.id });
    if (!data) { main.innerHTML = '<div class="empty">Dossier introuvable.</div>'; return; }
    render();
  };
  const render = () => {
    const tags = MDT.boot.tags || [];
    const photos = data.photos;
    const count = (id) => photos.filter((p) => (id === 'none' ? !p.tags.length : p.tags.includes(id))).length;
    const visible = photos.filter((p) => st.filter === 'all' || (st.filter === 'none' ? !p.tags.length : p.tags.includes(st.filter)));
    const card = (p) => `<div class="photo-card" data-id="${p.id}">${imgTag(p.image_id)}
      <div class="pc-tags">${p.tags.map((t) => `<span class="tag" style="background:${tagInfo(t).color}">${esc(tagInfo(t).label)}</span>`).join('')}</div>
      <button class="icon-btn pc-menu" data-menu="${p.id}">${icon('dots')}</button></div>`;
    let gridHtml;
    if (st.group) {
      const groups = tags.map((t) => ({ t, list: visible.filter((p) => p.tags.includes(t.id)) })).filter((g) => g.list.length);
      const none = visible.filter((p) => !p.tags.length);
      gridHtml = groups.map((g) => `<h4 class="group-title"><span class="tag" style="background:${g.t.color}">${esc(g.t.label)}</span> ${g.list.length}</h4><div class="photo-grid">${g.list.map(card).join('')}</div>`).join('')
        + (none.length ? `<h4 class="group-title"><span class="tag grey">Non trié</span> ${none.length}</h4><div class="photo-grid">${none.map(card).join('')}</div>` : '');
    } else gridHtml = `<div class="photo-grid">${visible.map(card).join('')}</div>`;
    main.innerHTML = `
      <div class="back-row"><button class="btn ghost sm back">${icon('left')}Dossiers</button><h2>${esc(data.folder.title)}</h2><div class="grow"></div>
        <span class="muted small">Créé par ${esc(data.folder.created_by_name || '')} · ${esc(fmtDateTime(data.folder.created_at))}</span></div>
      <div class="card folder-tools">
        <label class="field inline"><span>Tag automatique</span><select class="input auto-tag"><option value="">Aucun</option>${tags.map((t) => `<option value="${t.id}" ${st.auto === t.id ? 'selected' : ''}>${esc(t.label)}</option>`).join('')}</select></label>
        <div class="paste-zone big" tabindex="0">${icon('camera')}<span>Cliquez ici puis CTRL+V pour coller une ou plusieurs photos (double-clic pour choisir un fichier)</span><input type="file" accept="image/*" multiple hidden></div>
        <label class="switch-label"><label class="switch"><input type="checkbox" class="group-toggle" ${st.group ? 'checked' : ''}><i></i></label>Grouper par tag</label>
      </div>
      <div class="tag-chips">
        <button class="tag-chip ${st.filter === 'all' ? 'active' : ''}" data-f="all">Toutes <span>${photos.length}</span></button>
        ${tags.filter((t) => count(t.id)).map((t) => `<button class="tag-chip ${st.filter === t.id ? 'active' : ''}" data-f="${t.id}"><i style="background:${t.color}"></i>${esc(t.label)} <span>${count(t.id)}</span></button>`).join('')}
        <button class="tag-chip ${st.filter === 'none' ? 'active' : ''}" data-f="none">Non trié <span>${count('none')}</span></button>
      </div>
      ${photos.length ? gridHtml : '<div class="empty">Aucune photo. Collez vos captures avec CTRL+V dans la zone ci-dessus.</div>'}`;
    hydrateImages(main);
    $('.back', main).onclick = () => navigate('evidence');
    $('.auto-tag', main).onchange = (e) => { st.auto = e.target.value; };
    $('.group-toggle', main).onchange = (e) => { st.group = e.target.checked; try { localStorage.setItem('mdt_group_tags', st.group ? '1' : '0'); } catch (err) { /* ignoré */ } render(); };
    $$('.tag-chip', main).forEach((b) => b.onclick = () => { st.filter = b.dataset.f; render(); });
    const zone = $('.paste-zone', main);
    const input = $('input[type=file]', zone);
    const addFiles = async (files) => {
      zone.classList.add('loading');
      let n = 0;
      for (const f of files) {
        try {
          const id = await uploadImageFile(f);
          if (await apiOk('photos:add', { folderId: args.id, imageId: id, tags: st.auto ? [st.auto] : [] })) n += 1;
        } catch (err) { toast(err.message, 'error'); }
      }
      if (n) toast(`${n} photo(s) ajoutée(s).`, 'success');
      load();
    };
    zone.onclick = () => zone.focus();
    zone.ondblclick = () => input.click();
    input.onchange = () => addFiles(Array.from(input.files));
    zone.addEventListener('paste', (e) => {
      const files = Array.from((e.clipboardData && e.clipboardData.items) || []).filter((i) => i.type.indexOf('image') === 0).map((i) => i.getAsFile());
      if (!files.length) return toast('Aucune image dans le presse-papiers.', 'error');
      e.preventDefault();
      addFiles(files);
    });
    $$('.photo-card img', main).forEach((img) => img.onclick = () => {
      const pid = Number(img.parentNode.dataset.id);
      const list = visible;
      lightbox(list.map((p) => p.image_id), list.findIndex((p) => p.id === pid), list.map((p) => p.tags.map((t) => tagInfo(t).label).join(', ')));
    });
    $$('.pc-menu', main).forEach((b) => b.onclick = (e) => {
      e.stopPropagation();
      const p = photos.find((x) => x.id === Number(b.dataset.menu));
      popMenu(b, [
        { label: 'Modifier les tags', icon: 'edit', onClick: () => editTags(p) },
        { label: 'Supprimer', icon: 'trash', danger: true, onClick: async () => { if (await confirmBox('Supprimer cette photo ?', 'Supprimer', true) && await apiOk('photos:delete', { id: p.id }, 'Photo supprimée.')) load(); } },
      ]);
    });
  };
  const editTags = (p) => {
    const sel = new Set(p.tags);
    const m = openModal({
      title: 'Tags de la photo', size: 'sm',
      body: `<div class="tag-pick">${(MDT.boot.tags || []).map((t) => `<button class="tag-opt ${sel.has(t.id) ? 'on' : ''}" data-t="${t.id}"><i style="background:${t.color}"></i>${esc(t.label)}</button>`).join('')}</div>`,
      buttons: [{ label: 'Enregistrer', cls: 'primary', onClick: async (mm) => { if (await apiOk('photos:tags', { id: p.id, tags: Array.from(sel) })) { mm.close(); load(); } } }],
    });
    $$('.tag-opt', m.el).forEach((b) => b.onclick = () => { const t = b.dataset.t; if (sel.has(t)) sel.delete(t); else sel.add(t); b.classList.toggle('on'); });
  };
  load();
};

/* ------------------------------ Code pénal ------------------------------ */
Pages.penal = async (main) => {
  const penal = await loadPenal(true);
  const manage = penal.canManage;
  main.innerHTML = `<div class="toolbar"><div class="search-box">${icon('search')}<input class="input" placeholder="Rechercher une infraction…"></div><div class="grow"></div>
    ${manage ? `<button class="btn primary add-cat">${icon('plus')}Nouvelle catégorie</button>` : ''}</div><div class="penal-body"></div>`;
  const render = () => {
    const q = $('.search-box input', main).value.toLowerCase();
    $('.penal-body', main).innerHTML = penal.categories.map((cat) => {
      const charges = cat.charges.filter((c) => !q || c.label.toLowerCase().includes(q) || (c.description || '').toLowerCase().includes(q));
      if (q && !charges.length) return '';
      return `<div class="card penal-cat"><div class="card-head"><h3>${esc(cat.label)}</h3><span class="muted small">${cat.charges.length} infraction(s)</span><div class="grow"></div>
        ${manage ? `<button class="btn ghost sm" data-add="${cat.id}">${icon('plus')}Infraction</button><button class="icon-btn" data-cat="${cat.id}">${icon('dots')}</button>` : ''}</div>
        <table class="table"><thead><tr><th>Infraction</th><th>Amende</th><th>Prison</th>${manage ? '<th></th>' : ''}</tr></thead><tbody>
        ${charges.map((c) => `<tr><td><b>${esc(c.label)}</b>${c.description ? `<div class="muted small">${esc(c.description)}</div>` : ''}</td><td>${money(c.fine)}</td><td>${c.jail ? `${c.jail} min` : '—'}</td>
          ${manage ? `<td class="right"><button class="icon-btn sm" data-edit="${c.id}" data-catid="${cat.id}">${icon('edit')}</button><button class="icon-btn sm danger-txt" data-del="${c.id}">${icon('trash')}</button></td>` : ''}</tr>`).join('') || `<tr><td colspan="4" class="muted">Aucune infraction.</td></tr>`}
        </tbody></table></div>`;
    }).join('') || '<div class="empty">Code pénal vide.</div>';
    if (!manage) return;
    $$('[data-add]', main).forEach((b) => b.onclick = () => editCharge(null, Number(b.dataset.add)));
    $$('[data-edit]', main).forEach((b) => b.onclick = () => {
      const cat = penal.categories.find((x) => x.id === Number(b.dataset.catid));
      editCharge(cat.charges.find((x) => x.id === Number(b.dataset.edit)), cat.id);
    });
    $$('[data-del]', main).forEach((b) => b.onclick = async () => { if (await confirmBox('Supprimer cette infraction ?', 'Supprimer', true) && await apiOk('penal:deleteCharge', { id: Number(b.dataset.del) }, 'Infraction supprimée.')) Pages.penal(main); });
    $$('[data-cat]', main).forEach((b) => b.onclick = () => {
      const cat = penal.categories.find((x) => x.id === Number(b.dataset.cat));
      popMenu(b, [
        { label: 'Renommer', icon: 'edit', onClick: async () => { const l = await promptBox('Renommer la catégorie', 'Nom', cat.label); if (l && await apiOk('penal:saveCategory', { id: cat.id, label: l, sort: cat.sort }, 'Catégorie renommée.')) Pages.penal(main); } },
        { label: 'Supprimer', icon: 'trash', danger: true, onClick: async () => { if (await confirmBox(`Supprimer « ${cat.label} » et toutes ses infractions ?`, 'Supprimer', true) && await apiOk('penal:deleteCategory', { id: cat.id }, 'Catégorie supprimée.')) Pages.penal(main); } },
      ]);
    });
  };
  const editCharge = (c, catId) => {
    openModal({
      title: c ? 'Modifier l’infraction' : 'Nouvelle infraction', size: 'md',
      body: `<div class="form-grid">
        <label class="field full"><span>Catégorie</span><select class="input" id="pc-cat">${penal.categories.map((x) => `<option value="${x.id}" ${x.id === catId ? 'selected' : ''}>${esc(x.label)}</option>`).join('')}</select></label>
        <label class="field full"><span>Intitulé *</span><input class="input" id="pc-l" value="${esc(c ? c.label : '')}"></label>
        <label class="field"><span>Amende ($)</span><input class="input" type="number" min="0" id="pc-f" value="${c ? c.fine : 0}"></label>
        <label class="field"><span>Prison (minutes)</span><input class="input" type="number" min="0" id="pc-j" value="${c ? c.jail : 0}"></label>
        <label class="field full"><span>Description</span><textarea class="input" rows="3" id="pc-d">${esc(c ? c.description || '' : '')}</textarea></label></div>`,
      buttons: [{ label: 'Enregistrer', cls: 'primary', onClick: async (mm) => {
        const ok = await apiOk('penal:saveCharge', { id: c && c.id, categoryId: Number($('#pc-cat', mm.el).value), label: $('#pc-l', mm.el).value, fine: Number($('#pc-f', mm.el).value), jail: Number($('#pc-j', mm.el).value), description: $('#pc-d', mm.el).value }, 'Infraction enregistrée.');
        if (ok) { mm.close(); MDT.penal = null; Pages.penal(main); }
      } }],
    });
  };
  $('.search-box input', main).addEventListener('input', debounce(render, 150));
  const addCat = $('.add-cat', main);
  if (addCat) addCat.onclick = async () => { const l = await promptBox('Nouvelle catégorie', 'Nom', ''); if (l && await apiOk('penal:saveCategory', { label: l }, 'Catégorie créée.')) Pages.penal(main); };
  render();
};

/* ------------------------------ Calculateur ------------------------------ */
Pages.calculator = async (main) => {
  await loadPenal();
  main.innerHTML = `<div class="calc"><div class="card"><h3>Infractions commises</h3><div class="calc-picker"></div></div>
    <div class="card calc-result"><h3>Peine encourue</h3><div class="calc-out"></div><button class="btn ghost reset">Réinitialiser</button></div></div>`;
  const out = $('.calc-out', main);
  const update = (items) => {
    const t = items.reduce((a, c) => { a.fine += c.fine * c.qty; a.jail += c.jail * c.qty; return a; }, { fine: 0, jail: 0 });
    out.innerHTML = `<div class="big-num">${money(t.fine)}</div><div class="muted">d’amende</div>
      <div class="big-num">${t.jail} min</div><div class="muted">de prison${t.jail >= 60 ? ` (${Math.floor(t.jail / 60)} h ${t.jail % 60} min)` : ''}</div>
      ${items.length ? `<ul class="calc-list">${items.map((c) => `<li>${esc(c.label)}${c.qty > 1 ? ` ×${c.qty}` : ''}</li>`).join('')}</ul>` : ''}`;
  };
  const start = () => { ChargesPicker($('.calc-picker', main), [], update); update([]); };
  $('.reset', main).onclick = start;
  start();
};

/* ------------------------------ Sanctions & convocations ------------------------------ */
Pages.sanctions = async (main) => {
  const r = await apiOk('sanctions:list');
  if (!r) return;
  r.sanctions = r.sanctions || [];
  main.innerHTML = `<div class="toolbar"><div class="grow"></div><button class="btn primary add">${icon('plus')}Nouvelle sanction / convocation</button></div>
    ${(r.sanctions || []).length ? `<table class="table"><thead><tr><th>Type</th><th>Agent</th><th>Intitulé</th><th>Échéance</th><th>Par</th><th>Date</th><th>Statut</th><th></th></tr></thead><tbody>
    ${r.sanctions.map((s) => `<tr><td><span class="badge ${s.kind === 'convocation' ? 'amber' : 'red'}">${s.kind === 'convocation' ? 'Convocation' : 'Sanction'}</span></td><td><b>${esc(s.target_name || '')}</b></td>
      <td>${esc(s.title)}${s.details ? `<div class="muted small">${esc(s.details)}</div>` : ''}</td><td>${s.due_at ? esc(fmtDateTime(s.due_at)) : '—'}</td><td>${esc(s.created_by_name || '')}</td><td>${esc(fmtDate(s.created_at))}</td>
      <td>${s.status === 'active' ? '<span class="badge green">Active</span>' : '<span class="badge grey">Close</span>'}</td>
      <td>${s.status === 'active' ? `<button class="btn ghost sm" data-close="${s.id}">Clore</button>` : ''}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Aucune sanction.</div>'}`;
  $$('[data-close]', main).forEach((b) => b.onclick = async () => { if (await apiOk('sanctions:close', { id: Number(b.dataset.close) }, 'Clôturée.')) Pages.sanctions(main); });
  $('.add', main).onclick = () => {
    const m = openModal({
      title: 'Nouvelle sanction / convocation', size: 'md',
      body: `<div class="form-grid"><div class="field full"><span>Agent *</span><div class="who"></div></div>
        <label class="field"><span>Type</span><select class="input" id="sk"><option value="sanction">Sanction</option><option value="convocation">Convocation</option></select></label>
        <label class="field"><span>Échéance / date de convocation</span><input class="input" type="datetime-local" id="sd" value=""></label>
        <label class="field full"><span>Intitulé *</span><input class="input" id="st"></label>
        <label class="field full"><span>Détails</span><textarea class="input" rows="4" id="sx"></textarea></label></div>`,
      buttons: [{ label: 'Enregistrer', cls: 'primary', onClick: async (mm) => {
        const who = picker.get()[0];
        if (!who) return toast('Choisissez l’agent.', 'error');
        const due = $('#sd', mm.el).value;
        if (await apiOk('sanctions:save', { identifier: who.identifier, kind: $('#sk', mm.el).value, title: $('#st', mm.el).value, details: $('#sx', mm.el).value, dueAt: due ? fromLocalInput(due) : undefined }, 'Enregistré, l’agent est prévenu.')) { mm.close(); Pages.sanctions(main); }
      } }],
    });
    const picker = PeoplePicker($('.who', m.el), 'officer', [], { single: true });
  };
};
