// =====================================================================
// Citoyens : recensement, fiche, signalements, casier judiciaire.
// Seuls les citoyens recensés (« Encoder un citoyen ») existent dans le MDT.
// =====================================================================
'use strict';

const db = require('../db');
const MDT = require('../core');
const { Config, MDTTypes } = require('../config');

const FLAGS = { wanted: true, missing: true, deceased: true, ppa_civil: true, ppa_hunt: true, ppa_pro: true };

function publicCitizen(row, full) {
  const c = {
    id: row.id, identifier: full ? row.identifier : undefined,
    firstname: row.firstname, lastname: row.lastname, name: MDT.fullName(row),
    dob: row.dob, sex: row.sex, phone: row.phone, email: row.email, photo: MDT.num(row.photo),
    wanted: Number(row.wanted) === 1, missing: Number(row.missing) === 1, deceased: Number(row.deceased) === 1,
    createdAt: row.created_at, createdByName: row.created_by_name,
  };
  if (full) {
    Object.assign(c, {
      weight: row.weight, height: row.height, ethnicity: row.ethnicity, hair: row.hair, eyes: row.eyes,
      address: row.address, affiliation: row.affiliation, licence: row.licence || 'none',
      ppaCivil: Number(row.ppa_civil) === 1, ppaHunt: Number(row.ppa_hunt) === 1, ppaPro: Number(row.ppa_pro) === 1,
      wantedReason: row.wanted_reason, wantedAt: row.wanted_at, missingAt: row.missing_at, updatedAt: row.updated_at,
      jobLabel: row.job_label, job: row.job_label || 'Inconnu',
    });
  }
  return c;
}

MDT.register('bootstrap', async (ctx) => {
  const raw = ctx.raw;
  if (!raw) return { ok: false, error: 'Compte introuvable.' };
  if (!raw.hasAccess) return { ok: false, error: raw.denied || 'Accès au MDT refusé.' };
  const types = {};
  for (const [id, spec] of Object.entries(MDTTypes)) {
    types[id] = {
      label: spec.label, prefix: spec.prefix, create: spec.create ? MDT.can(raw, spec.create) : false, citizen: spec.citizen,
      charges: spec.charges === true, content: spec.content === true, members: spec.members === true, notes: spec.notes === true,
      status: spec.status, viewAll: MDT.viewAllOfType(raw, id),
    };
  }
  return {
    ok: true,
    me: {
      name: raw.name, signature: raw.signature, matricule: raw.matricule, job: raw.job, jobLabel: raw.extLabel || raw.jobLabel,
      gradeLabel: raw.gradeLabel, roles: raw.roles, role: raw.primaryRole, caps: raw.caps, station: raw.station, phone: raw.phone,
      isAdmin: raw.isAdmin, division: raw.division,
    },
    types,
    status: Config.Status,
    tags: Config.PhotoTags,
    ethnicities: Config.Ethnicities,
    licences: Config.LicenceStates,
    stations: await MDT.stations(),
    images: { maxDimension: Config.Images.maxDimension, quality: Config.Images.jpegQuality, maxPdfBytes: Config.Images.maxPdfBytes },
    canPrint: false,
    pageSize: Config.PageSize,
  };
});

// Recherche (nom, prénom, téléphone) parmi les citoyens recensés
MDT.register('citizens:search', async (ctx, payload) => {
  const [p, err] = MDT.require(ctx, 'citizens.view');
  if (!p) return { ok: false, error: err };
  const q = MDT.text(payload.query, 40);
  if (q.length < 2) return { ok: true, items: [] };
  const like = `%${q}%`;
  const rows = await db.query(`SELECT id, firstname, lastname, phone, dob, photo, wanted, missing, deceased FROM mdt_citizens
    WHERE CONCAT(firstname, ' ', lastname) ILIKE ? OR CONCAT(lastname, ' ', firstname) ILIKE ? OR phone ILIKE ?
    ORDER BY lastname, firstname LIMIT 15`, [like, like, like]);
  return { ok: true, items: rows.map((r) => publicCitizen(r, false)) };
});

MDT.register('citizens:recent', async (ctx) => {
  const [p, err] = MDT.require(ctx, 'citizens.view');
  if (!p) return { ok: false, error: err };
  const rows = await db.query('SELECT id, firstname, lastname, phone, dob, photo, wanted, missing, deceased, created_by_name, created_at FROM mdt_citizens ORDER BY created_at DESC LIMIT ?', [Config.RecentCensus]);
  return { ok: true, items: rows.map((r) => publicCitizen(r, false)) };
});

const TAB_ORDER = { warrant: 1, ticket: 2, report: 3, arrest_file: 4, complaint: 5, deposition: 6, audition: 7, bracelet: 8, medical: 9, investigation: 10, weapon: 11, clamp: 12, vehicle: 13, operation: 14 };

MDT.register('citizens:get', async (ctx, payload) => {
  const [p, err] = MDT.require(ctx, 'citizens.view');
  if (!p) return { ok: false, error: err };
  const row = await db.single('SELECT * FROM mdt_citizens WHERE id = ?', [MDT.num(payload.id)]);
  if (!row) return { ok: false, error: 'Citoyen introuvable.' };
  const c = publicCitizen(row, true);
  if (!MDT.can(p, 'citizens.create')) delete c.identifier;
  const tabs = [];
  for (const typeId of MDT.visibleTypes(p)) {
    const spec = MDTTypes[typeId];
    if (spec.citizen === 'none') continue;
    const [vis, vparams] = MDT.visibilityClause(p, typeId);
    const count = Number(await db.scalar(`SELECT COUNT(*) FROM mdt_records r WHERE r.type = ?
      AND (r.citizen_id = ? OR EXISTS (SELECT 1 FROM mdt_record_citizens rc WHERE rc.record_id = r.id AND rc.citizen_id = ?))${vis}`, [typeId, c.id, c.id, ...vparams])) || 0;
    tabs.push({ type: typeId, label: spec.label, count });
  }
  tabs.sort((a, b) => (TAB_ORDER[a.type] || 99) - (TAB_ORDER[b.type] || 99));
  return { ok: true, citizen: c, tabs };
});

// Recensement / modification de fiche
MDT.register('citizens:save', async (ctx, payload) => {
  const [p, err] = MDT.require(ctx, 'citizens.create');
  if (!p) return { ok: false, error: err };
  if (!MDT.rateLimit(p.identifier, 'citizenSave', 1500)) return { ok: false, error: 'Patientez.' };
  let id = MDT.num(payload.id);
  const existing = id ? await db.single('SELECT * FROM mdt_citizens WHERE id = ?', [id]) : null;
  if (id && !existing) return { ok: false, error: 'Citoyen introuvable.' };
  const licence = Config.LicenceStates[payload.licence] ? payload.licence : (existing ? existing.licence : 'none');
  const f = {
    firstname: MDT.text(payload.firstname, 60),
    lastname: MDT.text(payload.lastname, 60),
    dob: MDT.text(payload.dob, 20),
    sex: MDT.text(payload.sex, 16),
    phone: MDT.text(payload.phone, 20),
    email: MDT.text(payload.email, 120),
    photo: MDT.num(payload.photo) || (existing ? existing.photo : null),
    weight: MDT.int(payload.weight, 0, 400, null), height: MDT.int(payload.height, 0, 260, null),
    ethnicity: MDT.text(payload.ethnicity, 40), hair: MDT.text(payload.hair, 40), eyes: MDT.text(payload.eyes, 40),
    address: MDT.text(payload.address, 120), affiliation: MDT.text(payload.affiliation, 120), job_label: MDT.text(payload.jobLabel, 80),
    licence,
  };
  if (!f.firstname || !f.lastname) return { ok: false, error: 'Prénom et nom requis.' };
  if (!existing) {
    const dup = await db.scalar('SELECT id FROM mdt_citizens WHERE lower(firstname) = lower(?) AND lower(lastname) = lower(?) AND COALESCE(dob, \'\') = ?', [f.firstname, f.lastname, f.dob]);
    if (dup) return { ok: false, error: 'Ce citoyen est déjà recensé (même nom et date de naissance).' };
  }
  const now = MDT.now();
  if (existing) {
    await db.update(`UPDATE mdt_citizens SET firstname=?, lastname=?, dob=?, sex=?, phone=?, email=?, photo=?, weight=?, height=?,
      ethnicity=?, hair=?, eyes=?, address=?, affiliation=?, job_label=?, licence=?, updated_at=? WHERE id=?`, [
      f.firstname, f.lastname, f.dob, f.sex, f.phone, f.email, f.photo, f.weight, f.height, f.ethnicity, f.hair, f.eyes,
      f.address, f.affiliation, f.job_label, f.licence, now, id]);
  } else {
    id = await db.insert(`INSERT INTO mdt_citizens (firstname, lastname, dob, sex, phone, email, photo, weight, height,
      ethnicity, hair, eyes, address, affiliation, job_label, licence, created_by, created_by_name, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
      f.firstname, f.lastname, f.dob, f.sex, f.phone, f.email, f.photo, f.weight, f.height, f.ethnicity, f.hair, f.eyes,
      f.address, f.affiliation, f.job_label, f.licence, p.identifier, p.signature, now, now]);
  }
  await MDT.log(p, existing ? 'citizen_edit' : 'citizen_create', `${f.firstname} ${f.lastname}`);
  return { ok: true, id };
});

// Signalements / permis (pastilles de la fiche)
MDT.register('citizens:flag', async (ctx, payload) => {
  const [p, err] = MDT.require(ctx, 'citizens.flags');
  if (!p) return { ok: false, error: err };
  const id = MDT.num(payload.id);
  const flag = String(payload.flag || '');
  if (!id || !FLAGS[flag]) return { ok: false, error: 'Signalement invalide.' };
  const value = payload.value === true ? 1 : 0;
  const now = MDT.now();
  if (flag === 'wanted') {
    await db.update('UPDATE mdt_citizens SET wanted = ?, wanted_reason = ?, wanted_at = ?, updated_at = ? WHERE id = ?', [
      value, value === 1 ? MDT.text(payload.reason, 200) : null, value === 1 ? now : null, now, id]);
  } else if (flag === 'missing') {
    await db.update('UPDATE mdt_citizens SET missing = ?, missing_at = ?, updated_at = ? WHERE id = ?', [value, value === 1 ? now : null, now, id]);
  } else {
    await db.update(`UPDATE mdt_citizens SET ${flag} = ?, updated_at = ? WHERE id = ?`, [value, now, id]);
  }
  await MDT.log(p, 'citizen_flag', `#${id} ${flag}=${value}`);
  return { ok: true };
});

MDT.register('citizens:delete', async (ctx, payload) => {
  const [p, err] = MDT.require(ctx, 'citizens.delete');
  if (!p) return { ok: false, error: err };
  const id = MDT.num(payload.id);
  const count = Number(await db.scalar('SELECT COUNT(*) FROM mdt_records WHERE citizen_id = ?', [id])) || 0;
  if (count > 0) return { ok: false, error: `Impossible : ${count} document(s) liés à ce citoyen.` };
  await db.update('DELETE FROM mdt_record_citizens WHERE citizen_id = ?', [id]);
  await db.update('DELETE FROM mdt_citizens WHERE id = ?', [id]);
  await MDT.log(p, 'citizen_delete', `#${id}`);
  return { ok: true };
});

// Extrait de casier judiciaire
MDT.register('citizens:casier', async (ctx, payload) => {
  const [p, err] = MDT.require(ctx, 'casier');
  if (!p) return { ok: false, error: err };
  const row = await db.single('SELECT * FROM mdt_citizens WHERE id = ?', [MDT.num(payload.id)]);
  if (!row) return { ok: false, error: 'Citoyen introuvable.' };
  const records = await db.query(`SELECT id, type, ref, title, status, data, created_at, author_name FROM mdt_records
    WHERE citizen_id = ? AND type IN ('report','ticket','arrest_file','warrant') ORDER BY created_at DESC LIMIT 100`, [row.id]);
  const out = [];
  for (const r of records) {
    if (r.type === 'warrant' && r.status !== 'approved' && r.status !== 'executed') continue;
    const data = MDT.decode(r.data, {});
    const charges = r.type === 'report' || r.type === 'ticket' ? await db.query('SELECT label, fine, jail, qty FROM mdt_charges WHERE record_id = ?', [r.id]) : [];
    out.push({ type: r.type, ref: r.ref, title: r.title, status: r.status, createdAt: r.created_at, authorName: r.author_name,
      fine: data.fine, jail: data.jail, verdict: data.verdict, charges });
  }
  await MDT.log(p, 'casier', `#${row.id}`);
  return { ok: true, citizen: publicCitizen(row, true), records: out, issuedBy: p.signature, issuedAt: MDT.now() };
});
