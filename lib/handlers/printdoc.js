// =====================================================================
// Génération A4 : un dossier (RA, DA, plainte, dossier médical…) ou un
// document officiel devient un document A4 officiel (en-tête NSPD /
// EMS… selon le poste de la personne qui génère), affiché dans la liseuse
// du MDT puis imprimable / exportable en PDF depuis le navigateur.
// Tout le contenu est relu en base côté serveur : le navigateur n'envoie que l'id.
// =====================================================================
'use strict';

const db = require('../db');
const MDT = require('../core');
const { Config, MDTTypes } = require('../config');

const TZ = process.env.MDT_TIMEZONE || 'Europe/Paris';

const esc = (v) => String(v === null || v === undefined ? '' : v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function parts(ts) {
  const d = new Date(Number(ts) * 1000);
  const f = new Intl.DateTimeFormat('fr-FR', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
  const o = {};
  f.formatToParts(d).forEach((x) => { o[x.type] = x.value; });
  return o;
}
const dateTime = (ts) => { if (!ts) return '—'; const o = parts(ts); return `${o.day}/${o.month}/${o.year} à ${o.hour}:${o.minute}`; };
const dateOnly = (ts) => { if (!ts) return '—'; const o = parts(ts); return `${o.day}/${o.month}/${o.year}`; };
const money = (n) => `${String(Math.floor(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} $`;
const dob = (v) => {
  const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : (v ? String(v) : '—');
};

// ------------------------------ Poste → blason ------------------------------
function resolveEntity(p) {
  const hay = `${p.job || ''} ${p.jobLabel || ''} ${p.extLabel || ''}`.toLowerCase();
  const role = p.primaryRole;
  if (role && role !== 'ext') {
    let fallback = null;
    for (const e of Config.Documents.entities) {
      if (e.role !== role) continue;
      if ((e.match || []).some((m) => hay.includes(m))) return e;
      if (e.default && !fallback) fallback = e;
      fallback = fallback || e;
    }
    if (fallback) return fallback;
  }
  const fb = Config.Documents.fallback || {};
  return { entity: p.extLabel || p.jobLabel || 'Document officiel', short: fb.short || 'MDT', subtitle: '', motto: fb.motto || '', accent: fb.accent || '#2b2f33' };
}

// ------------------------------ Champs de chaque type ------------------------------
const WARRANT_KINDS = { arrest: 'Mandat d’arrêt', search: 'Mandat de perquisition' };
const FIELDS = {
  ticket: [['date', 'Date et heure', 'dt'], ['plate', 'Plaque'], ['location', 'Localisation']],
  report: [['date', 'Date et heure', 'dt'], ['possession', 'Possession'], ['station', 'Poste de police', 'station'], ['summary', 'Résumé']],
  arrest_file: [['date', 'Date et heure', 'dt'], ['station', 'Poste de police', 'station']],
  complaint: [['date', 'Date des faits', 'dt'], ['against', 'Plainte contre'], ['location', 'Lieu des faits']],
  deposition: [['date', 'Date et heure', 'dt'], ['location', 'Lieu']],
  audition: [['date', 'Date et heure', 'dt'], ['station', 'Poste de police', 'station'], ['lawyerName', 'Avocat présent'],
    ['kind', 'Qualité', 'map', { suspect: 'Suspect', witness: 'Témoin', victim: 'Victime' }]],
  incident: [['date', 'Date et heure', 'dt'], ['location', 'Lieu']],
  operation: [['date', 'Date et heure', 'dt'], ['location', 'Lieu']],
  warrant: [['kind', 'Type de mandat', 'map', WARRANT_KINDS], ['address', 'Adresse (perquisition)']],
  bracelet: [['code', 'Numéro du bracelet'], ['startAt', 'Début', 'dt'], ['endAt', 'Fin prévue', 'dt'], ['zone', 'Zone autorisée']],
  medical: [['date', 'Date et heure', 'dt'], ['injuries', 'Blessures / diagnostic'], ['treatment', 'Traitement'], ['blood', 'Groupe sanguin']],
  investigation: [],
  weapon: [['serial', 'Numéro de série'], ['model', 'Modèle'],
    ['category', 'Catégorie', 'map', { pistol: 'Arme de poing', rifle: 'Fusil / carabine', smg: 'Pistolet-mitrailleur', shotgun: 'Fusil à pompe', hunting: 'Arme de chasse', other: 'Autre' }]],
  clamp: [['plate', 'Plaque'], ['model', 'Modèle'], ['location', 'Localisation'], ['amount', 'Montant à régler', 'money']],
  vehicle: [['plate', 'Plaque'], ['model', 'Modèle / couleur'], ['location', 'Dernière localisation']],
};
const CONTENT_LABEL = {
  report: 'Rapport', arrest_file: 'Exposé des faits', complaint: 'Description des faits', deposition: 'Déposition',
  audition: 'Retranscription', incident: 'Rapport d’incident', operation: 'Déroulé', warrant: 'Justification',
  bracelet: 'Conditions / motif', medical: 'Compte rendu', investigation: 'Synthèse', weapon: 'Remarques', clamp: 'Motif', vehicle: 'Détails',
};
const ROLE_LABEL = { officer: 'Agent', lawyer: 'Avocat', invited: 'Invité' };

function fieldText(def, v, stations) {
  if (v === undefined || v === null || v === '') return null;
  const fmt = def[2];
  if (fmt === 'dt') return dateTime(v);
  if (fmt === 'money') return money(v);
  if (fmt === 'map') return (def[3] || {})[v] || String(v);
  if (fmt === 'station') return stations[v] || String(v);
  return String(v);
}

// ------------------------------ Briques HTML ------------------------------
const h2 = (text) => `<h2>${esc(text)}</h2>`;

function kvTable(rows) {
  const out = rows.filter((r) => r[1] !== undefined && r[1] !== null && r[1] !== '').map((r) => `<tr><th>${esc(r[0])}</th><td>${r[2] ? r[1] : esc(r[1])}</td></tr>`);
  return out.length ? `<table class="lx-kv"><tbody>${out.join('')}</tbody></table>` : '';
}

function stripImages(html, ids) {
  return String(html || '').replace(/<img[^>]*?data-img="(\d+)"[^>]*>/gi, (m, id) => { ids.push(Number(id)); return ''; });
}

const hasText = (html) => !!html && /\S/.test(html.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' '));

// Annexes photo : planches A4 de 1 à 4 photos (la liseuse adapte la grille au nombre de photos).
// groups = [{ title, items: [{ imageId, caption }] }]  ->  pages { type: 'gallery', title, items }
const PER_PAGE = 4;
async function galleryPages(groups) {
  const max = Config.Documents.maxImages || 60;
  const all = [...new Set(groups.flatMap((g) => g.items.map((it) => Number(it.imageId))).filter((v) => v > 0))];
  const ok = new Set(all.length ? (await db.query("SELECT id FROM mdt_images WHERE id = ANY(?) AND (mime IS NULL OR mime <> 'application/pdf')", [all])).map((r) => r.id) : []);
  const pages = [];
  const used = new Set();
  let count = 0;
  for (const g of groups) {
    const items = [];
    for (const it of g.items) {
      const id = Number(it.imageId);
      if (!ok.has(id) || used.has(`${g.title}|${id}`) || count >= max) continue;
      used.add(`${g.title}|${id}`);
      count += 1;
      items.push({ imageId: id, caption: it.caption || '' });
    }
    // Répartition équilibrée : 5 photos = 3 + 2 (pas 4 + 1), 6 = 3 + 3…
    const per = items.length ? Math.ceil(items.length / Math.ceil(items.length / PER_PAGE)) : PER_PAGE;
    for (let i = 0; i < items.length; i += per) {
      pages.push({ type: 'gallery', title: g.title + (i > 0 ? ' (suite)' : ''), items: items.slice(i, i + per) });
    }
  }
  return { pages, count };
}

const photoCaption = (n, ph) => [`Photo ${n}`, ph.tags && ph.tags.length ? ph.tags.join(', ') : '', ph.caption || ''].filter(Boolean).join(' — ');

function signatureBlock(p, ent, ref) {
  const now = MDT.now();
  const who = p.signature + (p.gradeLabel ? ` — ${p.gradeLabel}` : '');
  return h2('Certification')
    + `<p class="lx-muted">Document extrait du MDT le ${esc(dateTime(now))}. Il reproduit le dossier ${esc(ref)} tel qu’il était à cet instant.</p>`
    + `<table class="lx-sigzone"><tbody><tr><td>Fait à ${esc(Config.Documents.place || 'Los Santos')}, le ${esc(dateOnly(now))}<br><b>${esc(who)}</b><br><span class="lx-muted">Signature du rédacteur</span></td>`
    + `<td><b>${esc(ent.entity)}</b><br><span class="lx-muted">Cachet du service</span></td></tr></tbody></table>`;
}

function makeDoc(p, ent, docType, ref, title, html, imgPages) {
  return {
    title, kind: 'simple', ref, created: MDT.now(), ownerName: p.signature,
    settings: { entity: ent.entity, subtitle: ent.subtitle, accent: ent.accent, emblem: ent.short, motto: ent.motto, docType, ref, issuer: p.signature, official: true },
    pages: [{ type: 'text', auto: true, html }, ...imgPages],
  };
}

async function stationMap() {
  const out = {};
  (await db.query('SELECT job, label FROM mdt_services')).forEach((s) => { out[s.job] = s.label; });
  return out;
}

// ------------------------------ Dossier du MDT → document ------------------------------
MDT.register('records:generate', async (ctx, payload) => {
  const [p, err] = MDT.profile(ctx);
  if (!p) return { ok: false, error: err };
  const rec = await MDT.loadRecord(payload.id);
  if (!rec || !(await MDT.canViewRecord(p, rec))) return { ok: false, error: 'Document introuvable ou accès refusé.' };
  if (!MDT.rateLimit(p.identifier, 'generate', 1000)) return { ok: false, error: 'Patientez quelques secondes.' };

  const spec = MDTTypes[rec.type];
  const r = await MDT.fullRecord(p, rec);
  const d = r.data || {};
  const ent = resolveEntity(p);
  const stations = await stationMap();
  const imgIds = (Array.isArray(d.photos) ? d.photos : []).map(Number);
  const html = [];
  const add = (s) => { if (s) html.push(s); };

  const statusText = spec.status && Config.Status[spec.status] ? Config.Status[spec.status][r.status] : null;
  add(h2('Informations générales'));
  add(kvTable([
    ['Référence', r.ref], ['Type de document', spec.label], ['Statut', statusText], ['Rédigé le', dateTime(r.createdAt)],
    ['Dernière modification', r.updatedAt && r.updatedAt !== r.createdAt ? dateTime(r.updatedAt) : null],
    ['Rédigé par', r.authorName], ['Service', r.authorJob],
  ]));

  const cit = r.citizenId ? await db.single('SELECT firstname, lastname, dob, sex, phone, address, job_label FROM mdt_citizens WHERE id = ?', [r.citizenId]) : null;
  if (cit) {
    add(h2('Personne concernée'));
    add(kvTable([
      ['Identité', MDT.fullName(cit)], ['Date de naissance', cit.dob ? dob(cit.dob) : null], ['Sexe', cit.sex],
      ['Téléphone', cit.phone], ['Adresse', cit.address], ['Profession', cit.job_label],
    ]));
  }

  if (rec.type === 'warrant' && d.kind) {
    let c = esc(WARRANT_KINDS[d.kind] || d.kind);
    if (d.decidedBy) c += ` — décision de <b>${esc(d.decidedBy)}</b> le ${esc(dateTime(d.decidedAt))}${d.decision ? ` : « ${esc(d.decision)} »` : ''}`;
    if (d.executedBy) c += ` — exécuté par <b>${esc(d.executedBy)}</b>`;
    add(`<div class="lx-callout">${c}</div>`);
  }
  if (d.verdict) add(`<div class="lx-callout"><b>Décision / verdict :</b> ${esc(d.verdict)}</div>`);

  const rows = [];
  (FIELDS[rec.type] || []).forEach((def) => {
    const text = fieldText(def, d[def[0]], stations);
    if (text) rows.push([def[1], text]);
  });
  if (d.fineReference) rows.push(['Facture', `${d.fineReference}${d.fineStatus ? ` (${d.fineStatus})` : ''}`]);
  if (rows.length) { add(h2('Détails')); add(kvTable(rows)); }

  if (r.charges && r.charges.length) {
    let fine = 0;
    let jail = 0;
    const trs = r.charges.map((c) => {
      const qty = Number(c.qty) || 1;
      fine += (Number(c.fine) || 0) * qty;
      jail += (Number(c.jail) || 0) * qty;
      return `<tr><td>${esc(c.label)}</td><td>${qty}</td><td>${money((Number(c.fine) || 0) * qty)}</td><td>${Number(c.jail) > 0 ? `${Number(c.jail) * qty} min` : '—'}</td></tr>`;
    });
    add(h2('Charges retenues'));
    add(`<table><thead><tr><th>Charge</th><th>Qté</th><th>Amende</th><th>Prison</th></tr></thead><tbody>${trs.join('')}</tbody><tfoot><tr><td colspan="2">Total</td><td>${money(fine)}</td><td>${jail > 0 ? `${jail} min` : '—'}</td></tr></tfoot></table>`);
  }

  if (r.members && r.members.length) {
    add(h2('Intervenants'));
    add(`<table><thead><tr><th>Rôle</th><th>Nom</th><th>Service</th></tr></thead><tbody>${r.members.map((m) => `<tr><td>${esc(ROLE_LABEL[m.role] || m.role)}</td><td>${esc(m.name)}</td><td>${esc(m.label || '')}</td></tr>`).join('')}</tbody></table>`);
  }
  if (r.citizens && r.citizens.length) {
    add(h2('Citoyens concernés'));
    add(`<p>${r.citizens.map((c) => esc(c.name)).join(', ')}</p>`);
  }

  const content = stripImages(r.content, imgIds);
  if (hasText(content)) { add(h2(CONTENT_LABEL[rec.type] || 'Contenu')); add(content); }

  if (r.links && r.links.length) {
    add(h2('Documents liés'));
    add(`<table><thead><tr><th>Réf.</th><th>Intitulé</th><th>Type</th><th>Date</th></tr></thead><tbody>${r.links.map((l) => `<tr><td>${esc(l.ref || '')}</td><td>${esc(l.title || '')}</td><td>${esc(MDTTypes[l.type] ? MDTTypes[l.type].label : l.type)}</td><td>${esc(dateOnly(l.createdAt))}</td></tr>`).join('')}</tbody></table>`);
  }

  if (r.notes && r.notes.length) {
    add(h2('Suivi du dossier'));
    for (let i = r.notes.length - 1; i >= 0; i--) {   // plus ancien d'abord
      const n = r.notes[i];
      add(`<p class="lx-note"><b>${esc(n.authorName)}</b> — ${esc(dateTime(n.createdAt))}</p>`);
      const body = stripImages(n.content, imgIds);
      if (hasText(body)) add(body);
      (n.images || []).forEach((id) => imgIds.push(Number(id)));
    }
  }

  const groups = [{ title: 'Pièces photographiques', items: imgIds.map((id, i) => ({ imageId: id, caption: `Pièce ${i + 1}` })) }];
  (r.folders || []).forEach((f) => {
    groups.push({ title: `Dossier de preuves — ${f.title}`, items: f.photos.map((ph, i) => ({ imageId: ph.imageId, caption: photoCaption(i + 1, ph) })) });
  });
  if (r.folders && r.folders.length) {
    add(h2('Dossiers de preuves'));
    add(`<table><thead><tr><th>Dossier</th><th>Photos</th></tr></thead><tbody>${r.folders.map((f) => `<tr><td>${esc(f.title)}</td><td>${f.photos.length}</td></tr>`).join('')}</tbody></table>`);
  }
  const gal = await galleryPages(groups);
  const imgPages = gal.pages;
  if (gal.count) add(`<div class="lx-callout">Annexes : ${gal.count} photo(s) sur ${imgPages.length} planche(s) en fin de document.</div>`);
  add(signatureBlock(p, ent, r.ref || spec.label));

  const title = r.title || spec.label;
  await MDT.log(p, 'record_generate', `${rec.type} #${rec.id}`);
  return { ok: true, ref: r.ref, doc: makeDoc(p, ent, spec.label, r.ref || '', title, html.join(''), imgPages) };
});

// ------------------------------ Document officiel → document ------------------------------
MDT.register('documents:generate', async (ctx, payload) => {
  const [p, err] = MDT.require(ctx, 'documents.view');
  if (!p) return { ok: false, error: err };
  const row = await db.single('SELECT * FROM mdt_documents WHERE id = ?', [MDT.num(payload.id)]);
  if (!row) return { ok: false, error: 'Document introuvable.' };
  if (!MDT.rateLimit(p.identifier, 'generate', 1000)) return { ok: false, error: 'Patientez quelques secondes.' };

  const ent = resolveEntity(p);
  const ref = `DOC-${String(row.id).padStart(5, '0')}`;
  const imgIds = [];
  const pdfNames = [];
  const html = [];
  const add = (s) => { if (s) html.push(s); };

  add(h2('Informations générales'));
  add(kvTable([['Référence', ref], ['Catégorie', row.category], ['Mis à jour le', dateTime(row.updated_at)], ['Par', row.updated_by_name]]));
  if (row.description) add(`<div class="lx-callout">${esc(row.description)}</div>`);
  const content = stripImages(row.content, imgIds);
  if (hasText(content)) add(content);
  (await db.query('SELECT kind, image_id, name FROM mdt_doc_files WHERE doc_id = ? ORDER BY sort, id', [row.id])).forEach((f) => {
    if (f.kind === 'pdf') pdfNames.push(esc(f.name || 'document.pdf'));
    else imgIds.push(Number(f.image_id));
  });
  if (pdfNames.length) {
    add(h2('Pièces PDF'));
    add(`<p>${pdfNames.join('<br>')}</p><p class="lx-muted">Ces fichiers restent consultables dans l’onglet « Documents officiels » du MDT.</p>`);
  }
  const gal = await galleryPages([{ title: 'Illustrations', items: imgIds.map((id, i) => ({ imageId: id, caption: `Image ${i + 1}` })) }]);
  const imgPages = gal.pages;
  if (gal.count) add(`<div class="lx-callout">Annexes : ${gal.count} image(s) jointe(s) en fin de document.</div>`);
  add(signatureBlock(p, ent, ref));
  return { ok: true, ref, doc: makeDoc(p, ent, 'Document officiel', ref, row.title, html.join(''), imgPages) };
});
