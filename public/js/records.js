/* =====================================================================
   LXO MDT — documents : formulaires, consultation, listes
   ===================================================================== */
'use strict';

const LINKABLE = ['report', 'ticket', 'arrest_file', 'audition', 'deposition', 'complaint', 'warrant', 'investigation', 'operation', 'incident', 'medical'];
const WARRANT_KINDS = { arrest: 'Mandat d’arrêt', search: 'Mandat de perquisition' };

// Champs de chaque type. Clés « data.* » sauf : title, content, charges, members, citizens, links
const SCHEMAS = {
  ticket: { autoTitle: (d) => `Ticket ${d.plate || ''}`.trim(), steps: [[
    { key: 'photos', label: 'Photo (CTRL+V)', type: 'photos', full: true },
    { key: 'folders', label: 'Dossiers de preuves (Photos / preuves)', type: 'folders', full: true },
    { key: 'date', label: 'Date et heure', type: 'datetime' },
    { key: 'plate', label: 'Plaque', type: 'plate', required: true },
    { key: 'location', label: 'Localisation', type: 'location', required: true, full: true },
    { key: 'charges', label: 'Charges associées', type: 'charges', full: true },
  ]] },
  report: { autoTitle: () => 'Rapport d’arrestation', steps: [[
    { key: 'date', label: 'Date et heure', type: 'datetime' },
    { key: 'possession', label: 'Possession', type: 'text', placeholder: 'Objets saisis, armes, stupéfiants…' },
    { key: 'station', label: 'Poste de police', type: 'station' },
    { key: 'lawyer', label: 'Avocat', type: 'lawyer' },
    { key: 'officers', label: 'Agents impliqués', type: 'officers', required: true, full: true },
    { key: 'content', label: 'Rapport', type: 'rich', full: true },
    { key: 'links', label: 'Interrogatoires / Auditions', type: 'links', linkTypes: ['audition', 'deposition'], full: true },
    { key: 'photos', label: 'Photos preuves', type: 'photos', full: true },
    { key: 'folders', label: 'Dossiers de preuves (Photos / preuves)', type: 'folders', full: true },
  ], [
    { key: 'charges', label: 'Charges retenues', type: 'charges', full: true },
    { key: 'summary', label: 'Résumé court (apparaît dans le casier)', type: 'text', full: true },
  ]] },
  arrest_file: { steps: [[
    { key: 'title', label: 'Intitulé du dossier', type: 'title', required: true, full: true },
    { key: 'date', label: 'Date et heure', type: 'datetime' },
    { key: 'station', label: 'Poste de police', type: 'station' },
    { key: 'lawyer', label: 'Avocat', type: 'lawyer' },
    { key: 'officers', label: 'Agents en charge', type: 'officers', full: true },
    { key: 'invited', label: 'Personnes invitées (DOJ, EMS, ARE…)', type: 'invited', full: true, createOnly: true },
    { key: 'content', label: 'Exposé des faits', type: 'rich', full: true },
    { key: 'links', label: 'Documents liés', type: 'links', linkTypes: ['report', 'ticket', 'audition', 'deposition', 'complaint', 'warrant', 'medical'], full: true },
    { key: 'photos', label: 'Photos preuves', type: 'photos', full: true },
    { key: 'folders', label: 'Dossiers de preuves (Photos / preuves)', type: 'folders', full: true },
  ]] },
  complaint: { steps: [[
    { key: 'title', label: 'Objet de la plainte', type: 'title', required: true, full: true },
    { key: 'date', label: 'Date des faits', type: 'datetime' },
    { key: 'against', label: 'Plainte contre', type: 'text', placeholder: 'X ou nom de la personne' },
    { key: 'location', label: 'Lieu des faits', type: 'location', full: true },
    { key: 'content', label: 'Description des faits', type: 'rich', full: true },
    { key: 'photos', label: 'Pièces jointes', type: 'photos', full: true },
    { key: 'folders', label: 'Dossiers de preuves (Photos / preuves)', type: 'folders', full: true },
  ]] },
  deposition: { steps: [[
    { key: 'title', label: 'Objet', type: 'title', required: true, full: true },
    { key: 'date', label: 'Date et heure', type: 'datetime' },
    { key: 'location', label: 'Lieu', type: 'location' },
    { key: 'content', label: 'Déposition', type: 'rich', full: true },
    { key: 'photos', label: 'Pièces jointes', type: 'photos', full: true },
    { key: 'folders', label: 'Dossiers de preuves (Photos / preuves)', type: 'folders', full: true },
  ]] },
  audition: { steps: [[
    { key: 'title', label: 'Objet de l’audition', type: 'title', required: true, full: true },
    { key: 'date', label: 'Date et heure', type: 'datetime' },
    { key: 'station', label: 'Poste de police', type: 'station' },
    { key: 'lawyerName', label: 'Avocat présent', type: 'text' },
    { key: 'kind', label: 'Qualité', type: 'select', options: { suspect: 'Suspect', witness: 'Témoin', victim: 'Victime' } },
    { key: 'content', label: 'Retranscription', type: 'rich', full: true },
    { key: 'folders', label: 'Dossiers de preuves (Photos / preuves)', type: 'folders', full: true },
  ]] },
  incident: { steps: [[
    { key: 'title', label: 'Intitulé', type: 'title', required: true, full: true },
    { key: 'date', label: 'Date et heure', type: 'datetime' },
    { key: 'location', label: 'Lieu', type: 'location' },
    { key: 'content', label: 'Rapport d’incident', type: 'rich', full: true },
    { key: 'photos', label: 'Photos', type: 'photos', full: true },
    { key: 'folders', label: 'Dossiers de preuves (Photos / preuves)', type: 'folders', full: true },
  ]] },
  operation: { steps: [[
    { key: 'title', label: 'Nom de l’opération', type: 'title', required: true, full: true },
    { key: 'date', label: 'Date et heure', type: 'datetime' },
    { key: 'location', label: 'Lieu', type: 'location' },
    { key: 'officers', label: 'Agents engagés', type: 'officers', full: true },
    { key: 'citizens', label: 'Citoyens impliqués', type: 'citizens', full: true },
    { key: 'content', label: 'Déroulé', type: 'rich', full: true },
    { key: 'photos', label: 'Photos', type: 'photos', full: true },
    { key: 'folders', label: 'Dossiers de preuves (Photos / preuves)', type: 'folders', full: true },
  ]] },
  warrant: { steps: [[
    { key: 'kind', label: 'Type de mandat', type: 'select', options: WARRANT_KINDS, required: true },
    { key: 'title', label: 'Motif', type: 'title', required: true },
    { key: 'address', label: 'Adresse (perquisition)', type: 'text', full: true },
    { key: 'content', label: 'Justification', type: 'rich', full: true },
    { key: 'links', label: 'Éléments à l’appui', type: 'links', linkTypes: ['report', 'complaint', 'deposition', 'audition', 'investigation'], full: true },
    { key: 'photos', label: 'Preuves', type: 'photos', full: true },
    { key: 'folders', label: 'Dossiers de preuves (Photos / preuves)', type: 'folders', full: true },
  ]] },
  bracelet: { autoTitle: (d) => `Bracelet ${d.code || ''}`.trim(), steps: [[
    { key: 'code', label: 'Numéro du bracelet', type: 'text', required: true },
    { key: 'startAt', label: 'Début', type: 'datetime' },
    { key: 'endAt', label: 'Fin prévue', type: 'datetime' },
    { key: 'zone', label: 'Zone autorisée', type: 'text' },
    { key: 'content', label: 'Conditions / motif', type: 'rich', full: true },
  ]] },
  medical: { steps: [[
    { key: 'title', label: 'Motif de prise en charge', type: 'title', required: true, full: true },
    { key: 'date', label: 'Date et heure', type: 'datetime' },
    { key: 'injuries', label: 'Blessures / diagnostic', type: 'text' },
    { key: 'treatment', label: 'Traitement', type: 'text' },
    { key: 'blood', label: 'Groupe sanguin', type: 'select', options: { '': '—', 'A+': 'A+', 'A-': 'A-', 'B+': 'B+', 'B-': 'B-', 'AB+': 'AB+', 'AB-': 'AB-', 'O+': 'O+', 'O-': 'O-' } },
    { key: 'content', label: 'Compte rendu', type: 'rich', full: true },
    { key: 'photos', label: 'Imagerie / photos', type: 'photos', full: true },
    { key: 'folders', label: 'Dossiers de preuves (Photos / preuves)', type: 'folders', full: true },
  ]] },
  investigation: { steps: [[
    { key: 'title', label: 'Intitulé de l’enquête', type: 'title', required: true, full: true },
    { key: 'citizens', label: 'Personnes concernées', type: 'citizens', full: true },
    { key: 'officers', label: 'Enquêteurs (police)', type: 'officers', full: true },
    { key: 'invited', label: 'Personnes invitées (DOJ, EMS, ARE…)', type: 'invited', full: true, createOnly: true },
    { key: 'content', label: 'Synthèse', type: 'rich', full: true },
    { key: 'links', label: 'Documents liés', type: 'links', linkTypes: LINKABLE, full: true },
    { key: 'photos', label: 'Photos', type: 'photos', full: true },
    { key: 'folders', label: 'Dossiers de preuves (Photos / preuves)', type: 'folders', full: true },
  ]] },
  weapon: { autoTitle: (d) => `${d.model || 'Arme'} ${d.serial || ''}`.trim(), steps: [[
    { key: 'serial', label: 'Numéro de série', type: 'text', required: true },
    { key: 'model', label: 'Modèle', type: 'text', required: true },
    { key: 'category', label: 'Catégorie', type: 'select', options: { pistol: 'Arme de poing', rifle: 'Fusil / carabine', smg: 'Pistolet-mitrailleur', shotgun: 'Fusil à pompe', hunting: 'Arme de chasse', other: 'Autre' } },
    { key: 'status', label: 'Statut', type: 'status', createOnly: true },
    { key: 'content', label: 'Remarques', type: 'rich', full: true },
    { key: 'folders', label: 'Dossiers de preuves (Photos / preuves)', type: 'folders', full: true },
  ]] },
  clamp: { autoTitle: (d) => `Sabot ${d.plate || ''}`.trim(), steps: [[
    { key: 'plate', label: 'Plaque', type: 'plate', required: true },
    { key: 'model', label: 'Modèle', type: 'text' },
    { key: 'location', label: 'Localisation', type: 'location', required: true, full: true },
    { key: 'amount', label: 'Montant à régler ($)', type: 'number' },
    { key: 'content', label: 'Motif', type: 'rich', full: true },
    { key: 'photos', label: 'Photos', type: 'photos', full: true },
    { key: 'folders', label: 'Dossiers de preuves (Photos / preuves)', type: 'folders', full: true },
  ]] },
  vehicle: { autoTitle: (d) => `Véhicule ${d.plate || ''}`.trim(), steps: [[
    { key: 'plate', label: 'Plaque', type: 'plate', required: true },
    { key: 'model', label: 'Modèle / couleur', type: 'text' },
    { key: 'title', label: 'Infraction', type: 'title', required: true },
    { key: 'location', label: 'Dernière localisation', type: 'location' },
    { key: 'content', label: 'Détails', type: 'rich', full: true },
    { key: 'photos', label: 'Photos', type: 'photos', full: true },
    { key: 'folders', label: 'Dossiers de preuves (Photos / preuves)', type: 'folders', full: true },
  ]] },
};

const typeLabel = (t) => (MDT.types[t] && MDT.types[t].label) || t;
const stationLabel = (job) => { const s = (MDT.boot.stations || []).find((x) => x.job === job || String(x.id) === String(job)); return s ? s.label : job; };

/* ------------------------------ Formulaire ------------------------------ */
function openRecordForm(typeId, opts) {
  opts = opts || {};
  const spec = MDT.types[typeId];
  const schema = SCHEMAS[typeId];
  if (!spec || !schema) return;
  const rec = opts.record || null;
  const data = Object.assign({}, rec ? rec.data : {}, opts.data || {});
  const members = rec ? rec.members : [];
  const ctrls = {};
  let step = 0;
  const steps = schema.steps;
  const needsCitizen = spec.citizen !== 'none' && !steps.some((s) => s.some((f) => f.type === 'citizens'));
  const citizenFixed = opts.citizen || (rec && rec.citizenId ? { id: rec.citizenId, name: rec.citizenName } : null);

  const body = document.createElement('div');
  body.className = 'record-form';
  const stepBodies = steps.map((fields, si) => {
    const sec = document.createElement('div');
    sec.className = 'form-grid';
    sec.style.display = si === 0 ? '' : 'none';
    if (si === 0 && needsCitizen) {
      const f = document.createElement('div');
      f.className = 'field full';
      f.innerHTML = `<span>Citoyen${spec.citizen === 'required' ? ' *' : ' (optionnel)'}</span><div class="ctl"></div>`;
      sec.appendChild(f);
      if (citizenFixed && (opts.citizen || rec)) {
        $('.ctl', f).innerHTML = `<div class="chip big">${icon('user')}<span>${esc(citizenFixed.name || '')}</span></div>`;
        ctrls.citizen = { get: () => citizenFixed };
      } else {
        ctrls.citizen = CitizenPicker($('.ctl', f), null);
      }
    }
    fields.forEach((fd) => {
      if (fd.createOnly && rec) return;
      if (fd.type === 'folders' && !can('evidence')) return;   // choix réservé à ceux qui ont accès aux preuves
      const f = document.createElement('div');
      f.className = `field ${fd.full ? 'full' : ''}`;
      f.innerHTML = `<span>${esc(fd.label)}${fd.required ? ' *' : ''}</span><div class="ctl"></div>`;
      const ctl = $('.ctl', f);
      sec.appendChild(f);
      const val = fd.key === 'title' ? (rec ? rec.title : '') : data[fd.key];
      switch (fd.type) {
        case 'text': case 'title': case 'number':
          ctl.innerHTML = `<input class="input" ${fd.type === 'number' ? 'type="number" min="0"' : ''} placeholder="${esc(fd.placeholder || '')}" value="${esc(val ?? '')}">`;
          ctrls[fd.key] = { get: () => { const v = $('input', ctl).value.trim(); return fd.type === 'number' ? Number(v || 0) : v; } };
          break;
        case 'datetime':
          ctl.innerHTML = `<input class="input" type="datetime-local" value="${toLocalInput(val)}">`;
          ctrls[fd.key] = { get: () => fromLocalInput($('input', ctl).value) };
          break;
        case 'select': {
          ctl.innerHTML = `<select class="input">${Object.entries(fd.options).map(([k, l]) => `<option value="${esc(k)}" ${String(val ?? '') === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
          ctrls[fd.key] = { get: () => $('select', ctl).value };
          break;
        }
        case 'status': {
          const g = (MDT.boot.status || {})[spec.status] || {};
          ctl.innerHTML = `<select class="input">${Object.entries(g).map(([k, l]) => `<option value="${esc(k)}">${esc(l)}</option>`).join('')}</select>`;
          ctrls.__status = { get: () => $('select', ctl).value };
          break;
        }
        case 'station': {
          const list = MDT.boot.stations || [];
          ctl.innerHTML = `<select class="input"><option value="">—</option>${list.map((s) => `<option value="${esc(s.job)}" ${(val || MDT.me.job) === s.job ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}</select>`;
          ctrls[fd.key] = { get: () => $('select', ctl).value };
          break;
        }
        case 'check':
          f.classList.add('check-field');
          ctl.innerHTML = `<label class="switch"><input type="checkbox" ${val ? 'checked' : ''}><i></i></label>`;
          ctrls[fd.key] = { get: () => $('input', ctl).checked };
          break;
        case 'plate':
          ctl.innerHTML = `<input class="input" maxlength="10" value="${esc(val || '')}" placeholder="ABC 123">`;
          ctrls[fd.key] = { get: () => $('input', ctl).value.trim().toUpperCase() };
          break;
        case 'location':
          ctl.innerHTML = `<input class="input" value="${esc(val || '')}" placeholder="Rue, quartier…">`;
          ctrls[fd.key] = { get: () => $('input', ctl).value.trim() };
          break;
        case 'rich':
          ctrls.content = RichEditor(ctl, rec ? rec.content : (opts.content || ''), { minHeight: 160 });
          break;
        case 'photos':
          ctrls[fd.key] = PhotoField(ctl, val || []);
          break;
        case 'folders':
          ctrls[fd.key] = FolderPicker(ctl, rec ? rec.folders : []);
          break;
        case 'charges':
          ctrls.charges = ChargesPicker(ctl, rec ? rec.charges : []);
          break;
        case 'officers':
          ctrls.officers = PeoplePicker(ctl, 'officer', members.filter((m) => m.role === 'officer'));
          break;
        case 'lawyer':
          ctrls.lawyer = PeoplePicker(ctl, 'lawyer', members.filter((m) => m.role === 'lawyer'), { single: true });
          break;
        case 'invited':
          ctrls.invited = PeoplePicker(ctl, 'invite', []);
          break;
        case 'citizens':
          ctrls.citizens = CitizensMulti(ctl, rec ? rec.citizens : (opts.citizen ? [opts.citizen] : []));
          break;
        case 'links':
          ctrls.links = LinksPicker(ctl, fd.linkTypes.filter((t) => t !== typeId), rec ? rec.links : [], citizenFixed && citizenFixed.id);
          break;
        default: break;
      }
    });
    body.appendChild(sec);
    return sec;
  });

  const title = `${rec ? 'Modifier' : 'Écrire'} : ${esc(spec.label)}${steps.length > 1 ? ' <span class="step-ind"></span>' : ''}`;
  const buttons = [];
  if (steps.length > 1) buttons.push({ label: 'Précédent', cls: 'ghost prev-btn', onClick: () => go(step - 1) });
  buttons.push({ label: steps.length > 1 ? 'Suivant' : (rec ? 'Enregistrer' : 'Créer'), cls: 'primary next-btn', onClick: (m) => (step < steps.length - 1 ? validateStep() && go(step + 1) : save(m)) });
  const modal = openModal({ title, size: 'lg', body, buttons, backdropClose: false });
  const go = (s) => {
    step = Math.max(0, Math.min(steps.length - 1, s));
    stepBodies.forEach((b, i) => { b.style.display = i === step ? '' : 'none'; });
    const ind = $('.step-ind', modal.el);
    if (ind) ind.textContent = `(étape ${step + 1} sur ${steps.length})`;
    const prev = $('.prev-btn', modal.el);
    if (prev) prev.style.visibility = step === 0 ? 'hidden' : 'visible';
    $('.next-btn', modal.el).textContent = step < steps.length - 1 ? 'Suivant' : (rec ? 'Enregistrer' : 'Créer');
    $('.modal-body', modal.el).scrollTop = 0;
  };
  go(0);

  function collect() {
    const out = { type: typeId, data: {} };
    if (rec) out.id = rec.id;
    if (ctrls.citizen) { const c = ctrls.citizen.get(); out.citizenId = c ? c.id : undefined; }
    steps.flat().forEach((fd) => {
      if (fd.createOnly && rec) return;
      const c = ctrls[fd.key];
      if (['rich', 'charges', 'officers', 'lawyer', 'invited', 'citizens', 'links', 'status'].includes(fd.type)) return;
      if (fd.key === 'title') out.title = c.get();
      else if (fd.key === 'applyFine') out.applyFine = c.get();
      else if (c) out.data[fd.key] = c.get();
    });
    if (ctrls.content) out.content = ctrls.content.get();
    if (ctrls.charges) out.charges = ctrls.charges.get();
    if (ctrls.citizens) out.citizens = ctrls.citizens.get();
    if (ctrls.links) out.links = ctrls.links.get();
    if (ctrls.__status) out.status = ctrls.__status.get();
    if (ctrls.officers || ctrls.lawyer || ctrls.invited) {
      out.members = [];
      (ctrls.officers ? ctrls.officers.get() : []).forEach((m) => out.members.push({ identifier: m.identifier, role: 'officer' }));
      (ctrls.lawyer ? ctrls.lawyer.get() : []).forEach((m) => out.members.push({ identifier: m.identifier, role: 'lawyer' }));
      (ctrls.invited ? ctrls.invited.get() : []).forEach((m) => out.members.push({ identifier: m.identifier, role: 'invited' }));
    }
    if (!out.title && schema.autoTitle) out.title = schema.autoTitle(out.data);
    return out;
  }
  function validateStep(all) {
    const fields = all ? steps.flat() : steps[step];
    if ((all || step === 0) && needsCitizen && spec.citizen === 'required' && !(ctrls.citizen && ctrls.citizen.get())) { toast('Choisissez le citoyen concerné.', 'error'); return false; }
    for (const fd of fields) {
      if (!fd.required || (fd.createOnly && rec)) continue;
      if (fd.type === 'officers') { if (!ctrls.officers.get().length) { toast(`${fd.label} : requis.`, 'error'); return false; } continue; }
      const c = ctrls[fd.key];
      if (c && !String(c.get() ?? '').trim()) { toast(`${fd.label} : requis.`, 'error'); return false; }
    }
    return true;
  }
  async function save(m) {
    if (!validateStep(true)) return;
    const payload = collect();
    m.busy(true);
    const r = await apiOk('records:save', payload, rec ? 'Document modifié.' : `${spec.label} créé(e).`);
    m.busy(false);
    if (!r) return;
    m.close();
    if (opts.onSaved) opts.onSaved(r.id);
  }
  return modal;
}

/* ------------------------------ Consultation ------------------------------ */
function fieldValue(fd, v) {
  if (v === undefined || v === null || v === '') return '<span class="muted">—</span>';
  switch (fd.type) {
    case 'datetime': return esc(fmtDateTime(v));
    case 'select': return esc(fd.options[v] || v);
    case 'station': return esc(stationLabel(v));
    case 'number': return esc(money(v));
    case 'check': return v ? 'Oui' : 'Non';
    default: return esc(v);
  }
}

async function openRecord(id, onChange) {
  const r = await apiOk('records:get', { id });
  if (!r) return;
  const rec = r.record;
  const spec = MDT.types[rec.type] || {};
  const schema = SCHEMAS[rec.type] || { steps: [[]] };
  const d = rec.data || {};
  const fields = schema.steps.flat().filter((fd) => !['title', 'rich', 'photos', 'folders', 'charges', 'officers', 'lawyer', 'invited', 'citizens', 'links', 'status'].includes(fd.type) && fd.key !== 'applyFine');
  const roleLabel = { officer: 'Agent', lawyer: 'Avocat', invited: 'Invité' };
  const isWarrant = rec.type === 'warrant';
  const totalFine = rec.charges.reduce((a, c) => a + Number(c.fine) * Number(c.qty || 1), 0);
  const totalJail = rec.charges.reduce((a, c) => a + Number(c.jail) * Number(c.qty || 1), 0);

  const html = `
    <div class="rec-head">
      <div>
        <div class="rec-ref">${esc(rec.ref || '')} ${statusBadge(spec.status, rec.status)}</div>
        <h2>${esc(rec.title || spec.label)}</h2>
        <div class="rec-meta">
          ${rec.citizenName ? `<a class="link" data-citizen="${rec.citizenId}">${icon('user')} ${esc(rec.citizenName)}</a>` : ''}
          <span>${icon('edit')} ${esc(rec.authorName || '')}${rec.authorJob ? ` · ${esc(rec.authorJob)}` : ''}</span>
          <span>${icon('calendar')} ${esc(fmtLong(rec.createdAt))}</span>
          ${rec.updatedAt && rec.updatedAt !== rec.createdAt ? `<span class="muted">modifié ${esc(fmtDateTime(rec.updatedAt))}</span>` : ''}
        </div>
      </div>
      <div class="rec-actions"></div>
    </div>
    ${isWarrant && d.kind ? `<div class="callout">${esc(WARRANT_KINDS[d.kind] || d.kind)}${d.decidedBy ? ` — décision de <b>${esc(d.decidedBy)}</b> le ${esc(fmtDateTime(d.decidedAt))}${d.decision ? ` : « ${esc(d.decision)} »` : ''}` : ''}${d.executedBy ? ` — exécuté par <b>${esc(d.executedBy)}</b>` : ''}</div>` : ''}
    ${d.verdict ? `<div class="callout green"><b>Décision / verdict :</b> ${esc(d.verdict)}</div>` : ''}
    ${fields.length ? `<div class="kv-grid">${fields.map((fd) => `<div class="kv"><span>${esc(fd.label)}</span><b>${fieldValue(fd, d[fd.key])}</b></div>`).join('')}
      ${d.fineReference ? `<div class="kv"><span>Facture</span><b>${esc(d.fineReference)}${d.fineStatus ? ` (${esc(d.fineStatus)})` : ''}</b></div>` : ''}</div>` : ''}
    ${rec.charges.length ? `<div class="block"><h4>Charges</h4><table class="table"><thead><tr><th>Charge</th><th>Qté</th><th>Amende</th><th>Prison</th></tr></thead><tbody>
      ${rec.charges.map((c) => `<tr><td>${esc(c.label)}</td><td>${c.qty || 1}</td><td>${money(c.fine * (c.qty || 1))}</td><td>${c.jail ? `${c.jail * (c.qty || 1)} min` : '—'}</td></tr>`).join('')}
      </tbody><tfoot><tr><td colspan="2">Total</td><td>${money(totalFine)}</td><td>${totalJail ? `${totalJail} min` : '—'}</td></tr></tfoot></table></div>` : ''}
    ${spec.members ? `<div class="block"><h4>Intervenants</h4><div class="members">${rec.members.length ? rec.members.map((m) => `
      <div class="member"><span class="role ${m.role}">${roleLabel[m.role] || m.role}</span><b>${esc(m.name)}</b><span class="muted">${esc(m.label || '')}</span>
      ${rec.canEdit && m.role === 'invited' ? `<button class="icon-btn sm" data-rm="${esc(m.identifier)}" data-role="${m.role}" title="Retirer">${icon('x')}</button>` : ''}</div>`).join('') : '<span class="muted">Aucun intervenant.</span>'}</div>
      ${rec.canEdit ? '<div class="add-member"></div>' : ''}</div>` : ''}
    ${rec.citizens && rec.citizens.length ? `<div class="block"><h4>Citoyens concernés</h4><div class="chips">${rec.citizens.map((c) => `<a class="chip link" data-citizen="${c.id}">${esc(c.name)}</a>`).join('')}</div></div>` : ''}
    ${spec.content ? `<div class="block"><h4>${esc((schema.steps.flat().find((f) => f.type === 'rich') || {}).label || 'Contenu')}</h4>${richView(rec.content)}</div>` : ''}
    ${d.photos && d.photos.length ? `<div class="block"><h4>Photos</h4><div class="thumbs">${d.photos.map((pid) => `<div class="thumb">${imgTag(pid)}</div>`).join('')}</div></div>` : ''}
    ${rec.folders && rec.folders.length ? `<div class="block"><h4>Dossiers de preuves</h4>${rec.folders.map((f, fi) => `<div class="folder-block"><div class="folder-title">${icon('camera')} <b>${esc(f.title)}</b> <span class="muted">${f.photos.length} photo(s)</span></div>
      ${f.photos.length ? `<div class="thumbs">${f.photos.map((ph, i) => `<div class="thumb fthumb" data-f="${fi}" data-i="${i}" title="${esc([ph.tags.join(', '), ph.caption].filter(Boolean).join(' — '))}">${imgTag(ph.imageId)}</div>`).join('')}</div>` : '<span class="muted">Dossier vide.</span>'}</div>`).join('')}</div>` : ''}
    ${rec.links.length ? `<div class="block"><h4>Documents liés</h4><div class="link-list">${rec.links.map((l) => `<button class="link-row" data-open="${l.id}"><b>${esc(l.ref || '')}</b><span>${esc(l.title || '')}</span><span class="muted">${esc(typeLabel(l.type))} · ${fmtDate(l.createdAt)}</span></button>`).join('')}</div></div>` : ''}
    ${spec.notes ? '<div class="block notes"><h4>Suivi du dossier</h4><div class="note-form"></div><div class="note-list"></div></div>' : ''}`;
  const m = openModal({ title: esc(spec.label || 'Document'), size: 'lg', body: html, footer: false });
  const el = m.el;
  const refresh = () => { m.close(); openRecord(id, onChange); if (onChange) onChange(); };

  $$('[data-citizen]', el).forEach((a) => a.onclick = () => { closeAllModals(); navigate('citizen', { id: Number(a.dataset.citizen) }); });
  $$('[data-open]', el).forEach((b) => b.onclick = () => openRecord(Number(b.dataset.open)));
  if (d.photos && d.photos.length) $$('.thumb:not(.fthumb) img', el).forEach((img, i) => img.onclick = () => lightbox(d.photos, i));
  $$('.fthumb', el).forEach((t) => t.onclick = () => lightbox(rec.folders[Number(t.dataset.f)].photos.map((ph) => ph.imageId), Number(t.dataset.i)));

  // Actions
  const actions = $('.rec-actions', el);
  const addAction = (label, cls, fn, ico) => {
    const b = document.createElement('button');
    b.className = `btn ${cls || ''} sm`;
    b.innerHTML = `${ico ? icon(ico) : ''}${label}`;
    b.onclick = fn;
    actions.appendChild(b);
  };
  // Générer = liseuse A4 dans le MDT ; Imprimer = impression du navigateur (ou « Enregistrer en PDF »)
  const generate = async (ev, autoPrint) => {
    const b = ev.currentTarget;
    b.disabled = true;
    const g = await apiOk('records:generate', { id });
    b.disabled = false;
    if (g) Reader.open(g.doc, { autoPrint });
  };
  addAction('Générer', 'primary', (ev) => generate(ev, false), 'file');
  addAction('Imprimer / PDF', 'ghost', (ev) => generate(ev, true), 'print');
  if (isWarrant) {
    if (rec.status === 'pending' && can('warrants.approve')) {
      addAction('Approuver', 'success', async () => { const c = await promptBox('Approuver le mandat', 'Commentaire (optionnel)', '', true); if (c === null) return; if (await apiOk('records:status', { id, status: 'approved', comment: c }, 'Mandat approuvé.')) refresh(); }, 'check');
      addAction('Refuser', 'danger', async () => { const c = await promptBox('Refuser le mandat', 'Motif du refus', '', true); if (c === null) return; if (await apiOk('records:status', { id, status: 'refused', comment: c }, 'Mandat refusé.')) refresh(); }, 'x');
    }
    if (rec.status === 'approved' && MDT.me.roles.police) addAction('Marquer exécuté', 'primary', async () => { if (await confirmBox('Confirmer l’exécution du mandat ?') && await apiOk('records:status', { id, status: 'executed' }, 'Mandat exécuté.')) refresh(); }, 'check');
    if ((rec.status === 'pending' || rec.status === 'approved') && (rec.canEdit || can('warrants.approve'))) addAction('Annuler', 'ghost', async () => { if (await confirmBox('Annuler ce mandat ?') && await apiOk('records:status', { id, status: 'cancelled' }, 'Mandat annulé.')) refresh(); });
  } else if (spec.status) {
    const canStatus = rec.canEdit || (rec.type === 'arrest_file' && MDT.me.roles.doj && rec.isMember);
    if (canStatus) {
      const g = (MDT.boot.status || {})[spec.status] || {};
      const sel = document.createElement('select');
      sel.className = 'input sm';
      sel.innerHTML = Object.entries(g).map(([k, l]) => `<option value="${k}" ${k === rec.status ? 'selected' : ''}>${esc(l)}</option>`).join('');
      sel.onchange = async () => {
        let comment;
        if (sel.value === 'judged' || sel.value === 'closed') {
          comment = await promptBox('Décision', sel.value === 'judged' ? 'Verdict / peine prononcée' : 'Motif du classement', d.verdict || '', true);
          if (comment === null) { sel.value = rec.status; return; }
        }
        if (await apiOk('records:status', { id, status: sel.value, comment }, 'Statut mis à jour.')) refresh();
        else sel.value = rec.status;
      };
      actions.appendChild(sel);
    }
  }
  if (rec.canEdit && !(isWarrant && rec.status !== 'pending')) addAction('Modifier', 'ghost', () => { m.close(); openRecordForm(rec.type, { record: rec, onSaved: () => { openRecord(id, onChange); if (onChange) onChange(); } }); }, 'edit');
  if (rec.canEdit) addAction('', 'ghost danger-txt', async () => {
    if (!await confirmBox('Supprimer définitivement ce document ?', 'Supprimer', true)) return;
    if (await apiOk('records:delete', { id }, 'Document supprimé.')) { m.close(); if (onChange) onChange(); }
  }, 'trash');

  // Membres
  $$('[data-rm]', el).forEach((b) => b.onclick = async () => {
    if (await apiOk('records:member', { id, identifier: b.dataset.rm, role: b.dataset.role, remove: true }, 'Retiré.')) refresh();
  });
  const addHost = $('.add-member', el);
  if (addHost) {
    addHost.innerHTML = '<div><input class="input" placeholder="Inviter une personne (DOJ, EMS, ARE, avocat…)…"></div>';
    attachSearch($('input', addHost), async (q) => {
      if (q.length < 2) return [];
      const res = await api('people:search', { query: q, kind: 'invite' });
      return (res && res.people) || [];
    }, (p) => `<span class="sr-name">${esc(p.name)}</span><span class="sr-sub">${esc(p.label || '')}</span>`, async (p) => {
      if (await apiOk('records:member', { id, identifier: p.identifier, role: 'invited' }, `${p.name} a été invité(e).`)) refresh();
    });
  }

  // Notes
  if (spec.notes) {
    const form = $('.note-form', el);
    form.innerHTML = '<div class="note-editor"></div><div class="note-photos"></div><div class="row end"><button class="btn primary sm">Ajouter la note</button></div>';
    const ed = RichEditor($('.note-editor', form), '', { minHeight: 70, placeholder: 'Ajouter une note au dossier…' });
    const ph = PhotoField($('.note-photos', form), [], { label: 'Photos (CTRL+V)' });
    $('button.primary', form).onclick = async () => {
      if (!ed.text() && !ph.get().length && !ed.hasImages()) return toast('Note vide.', 'error');
      if (await apiOk('records:addNote', { id, content: ed.get(), images: ph.get() }, 'Note ajoutée.')) refresh();
    };
    const list = $('.note-list', el);
    list.innerHTML = (rec.notes || []).map((n) => `
      <div class="note"><div class="note-head"><b>${esc(n.authorName)}</b><span class="muted">${esc(fmtDateTime(n.createdAt))}</span></div>
        ${richView(n.content)}
        ${n.images && n.images.length ? `<div class="thumbs sm">${n.images.map((pid) => `<div class="thumb" data-imgs="${esc(n.images.join(','))}">${imgTag(pid)}</div>`).join('')}</div>` : ''}
      </div>`).join('') || '<div class="muted">Aucune note pour le moment.</div>';
    hydrateImages(list);
    $$('.thumb[data-imgs] img', list).forEach((img) => img.onclick = () => {
      const ids = img.parentNode.dataset.imgs.split(',').map(Number);
      lightbox(ids, ids.indexOf(Number(img.dataset.img)));
    });
  }
  hydrateImages(el);
}
function closeAllModals() { while (closeTopModal()) { /* vide */ } }

/* ------------------------------ Listes ------------------------------ */
// Rendu d'une liste paginée de documents d'un type
function recordColumns(typeId) {
  const cit = { label: 'Citoyen', get: (r) => (r.citizenName ? esc(r.citizenName) : '<span class="muted">—</span>') };
  const base = [{ label: 'Réf.', get: (r) => `<b>${esc(r.ref || '')}</b>` }];
  const date = { label: 'Date', get: (r) => esc(fmtDateTime(r.createdAt)) };
  const author = { label: 'Auteur', get: (r) => esc(r.authorName || '') };
  const status = { label: 'Statut', get: (r) => statusBadge((MDT.types[typeId] || {}).status, r.status) };
  const title = { label: 'Intitulé', get: (r) => esc(r.title || '') };
  switch (typeId) {
    case 'ticket': return [...base, cit, { label: 'Plaque', get: (r) => esc(r.plate || '') }, { label: 'Montant', get: (r) => money(r.fine) }, date, author];
    case 'report': return [...base, cit, { label: 'Amende', get: (r) => money(r.fine) }, { label: 'Prison', get: (r) => (r.jail ? `${r.jail} min` : '—') }, date, author];
    case 'warrant': return [...base, cit, { label: 'Type', get: (r) => esc(WARRANT_KINDS[r.kind] || '') }, title, status, date, author];
    case 'weapon': return [...base, { label: 'Modèle', get: (r) => esc(r.model || '') }, { label: 'N° série', get: (r) => esc(r.serial || '') }, { label: 'Propriétaire', get: cit.get }, status, date];
    case 'clamp': case 'vehicle': return [...base, { label: 'Plaque', get: (r) => esc(r.plate || '') }, title, { label: 'Propriétaire', get: cit.get }, status, date];
    case 'bracelet': return [...base, cit, { label: 'N°', get: (r) => esc(r.code || '') }, status, date, author];
    case 'incident': return [...base, title, { label: 'Lieu', get: (r) => esc(r.location || '') }, date, author];
    case 'operation': return [...base, title, { label: 'Lieu', get: (r) => esc(r.location || '') }, date, author];
    default: return [...base, cit, title, ...((MDT.types[typeId] || {}).status ? [status] : []), date, author];
  }
}

function renderRecordList(host, typeId, opts) {
  opts = opts || {};
  const spec = MDT.types[typeId];
  if (!spec) { host.innerHTML = '<div class="empty">Accès refusé.</div>'; return; }
  const st = { page: 0, query: '', status: '' };
  const statuses = spec.status ? (MDT.boot.status || {})[spec.status] || {} : null;
  host.innerHTML = `
    <div class="toolbar">
      ${opts.noSearch ? '' : `<div class="search-box">${icon('search')}<input class="input" placeholder="Rechercher (référence, nom, intitulé…)"></div>`}
      ${statuses && !opts.noSearch ? `<select class="input status-filter"><option value="">Tous les statuts</option>${Object.entries(statuses).map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select>` : ''}
      <div class="grow"></div>
      ${spec.create && opts.allowCreate !== false ? `<button class="btn primary create-btn">${icon('plus')}${opts.createLabel || 'Créer'}</button>` : ''}
    </div>
    <div class="list-body"></div>`;
  const listBody = $('.list-body', host);
  const cols = recordColumns(typeId);
  const load = async () => {
    listBody.innerHTML = '<div class="loading-row">Chargement…</div>';
    const r = await api('records:list', { type: typeId, page: st.page, query: st.query, status: st.status, mine: opts.mine, citizenId: opts.citizenId, size: opts.size });
    if (!r || !r.ok) { listBody.innerHTML = `<div class="empty">${esc((r && r.error) || 'Erreur')}</div>`; return; }
    if (!r.items.length) { listBody.innerHTML = `<div class="empty">${opts.emptyText || 'Aucun document.'}</div>`; return; }
    listBody.innerHTML = `<table class="table hover"><thead><tr>${cols.map((c) => `<th>${c.label}</th>`).join('')}</tr></thead>
      <tbody>${r.items.map((it) => `<tr data-id="${it.id}">${cols.map((c) => `<td>${c.get(it)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    $$('tr[data-id]', listBody).forEach((tr) => tr.onclick = () => openRecord(Number(tr.dataset.id), load));
    listBody.appendChild(pager(r.total, r.page, r.size, (p) => { st.page = p; load(); }));
  };
  const search = $('.search-box input', host);
  if (search) search.addEventListener('input', debounce(() => { st.query = search.value.trim(); st.page = 0; load(); }, 300));
  const sf = $('.status-filter', host);
  if (sf) sf.onchange = () => { st.status = sf.value; st.page = 0; load(); };
  const cb = $('.create-btn', host);
  if (cb) cb.onclick = () => openRecordForm(typeId, { citizen: opts.citizen, onSaved: (nid) => { load(); if (opts.onSaved) opts.onSaved(nid); } });
  load();
  return { reload: load };
}
