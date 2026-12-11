// =====================================================================
// Accueil (avis de recherche, disparus, événements, bloc-note, sanctions),
// calendrier, annuaire, pôles / spécialités, documents officiels,
// sanctions & convocations, notifications.
// =====================================================================
'use strict';

const db = require('../db');
const MDT = require('../core');
const { Config } = require('../config');

// ------------------------------ Accueil ------------------------------
MDT.register('home:get', async (ctx) => {
  const [p, err] = MDT.profile(ctx);
  if (!p) return { ok: false, error: err };
  const out = { ok: true };
  if (MDT.can(p, 'citizens.view')) {
    out.wanted = await db.query('SELECT id, firstname, lastname, phone, dob, sex, photo, wanted_reason, wanted_at FROM mdt_citizens WHERE wanted = 1 ORDER BY wanted_at DESC NULLS LAST LIMIT 50');
    out.missing = await db.query('SELECT id, firstname, lastname, phone, dob, sex, photo, missing_at FROM mdt_citizens WHERE missing = 1 ORDER BY missing_at DESC NULLS LAST LIMIT 50');
  }
  out.events = await db.query('SELECT id, title, location, starts_at, ends_at FROM mdt_events WHERE starts_at >= ? ORDER BY starts_at LIMIT 8', [MDT.now() - 3600]);
  out.notepad = (await db.scalar('SELECT content FROM mdt_notepads WHERE identifier = ?', [p.identifier])) || '';
  out.sanctions = await db.query("SELECT id, kind, title, details, due_at, created_by_name, created_at FROM mdt_sanctions WHERE target_identifier = ? AND status = 'active' ORDER BY created_at DESC LIMIT 20", [p.identifier]);
  return out;
});

MDT.register('notepad:save', async (ctx, payload) => {
  const [p, err] = MDT.profile(ctx);
  if (!p) return { ok: false, error: err };
  if (!MDT.rateLimit(p.identifier, 'notepad', 800)) return { ok: false, error: 'Patientez.' };
  await db.update(`INSERT INTO mdt_notepads (identifier, content, updated_at) VALUES (?, ?, ?)
    ON CONFLICT (identifier) DO UPDATE SET content = EXCLUDED.content, updated_at = EXCLUDED.updated_at`, [p.identifier, MDT.html(payload.content), MDT.now()]);
  return { ok: true };
});

// Notifications (remplacent les notifications en jeu)
MDT.register('notifications:poll', async (ctx) => {
  const [p, err] = MDT.profile(ctx);
  if (!p) return { ok: false, error: err };
  const rows = await db.query('SELECT id, message, created_at FROM mdt_notifications WHERE identifier = ? AND read = false ORDER BY id LIMIT 10', [p.identifier]);
  if (rows.length) await db.update('UPDATE mdt_notifications SET read = true WHERE id = ANY(?)', [rows.map((r) => r.id)]);
  return { ok: true, items: rows };
});

// ----------------------------- Calendrier ----------------------------
MDT.register('calendar:list', async (ctx, payload) => {
  const [p, err] = MDT.require(ctx, 'calendar.view');
  if (!p) return { ok: false, error: err };
  const from = MDT.int(payload.from, 0, null, MDT.now() - 31 * 86400);
  const to = MDT.int(payload.to, 0, null, MDT.now() + 62 * 86400);
  const rows = await db.query('SELECT id, title, description, location, starts_at, ends_at, created_by_name FROM mdt_events WHERE starts_at BETWEEN ? AND ? ORDER BY starts_at LIMIT 300', [from, to]);
  return { ok: true, events: rows, canManage: MDT.can(p, 'calendar.manage') };
});

MDT.register('calendar:save', async (ctx, payload) => {
  const [p, err] = MDT.require(ctx, 'calendar.manage');
  if (!p) return { ok: false, error: err };
  const title = MDT.text(payload.title, 120);
  const starts = MDT.int(payload.startsAt, 0, null, null);
  if (title.length < 2 || starts === null) return { ok: false, error: 'Titre et date requis.' };
  const ends = MDT.int(payload.endsAt, starts, null, null);
  const id = MDT.num(payload.id);
  if (id) {
    await db.update('UPDATE mdt_events SET title = ?, description = ?, location = ?, starts_at = ?, ends_at = ? WHERE id = ?', [
      title, MDT.text(payload.description, 1000), MDT.text(payload.location, 120), starts, ends, id]);
  } else {
    await db.insert('INSERT INTO mdt_events (title, description, location, starts_at, ends_at, created_by, created_by_name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [
      title, MDT.text(payload.description, 1000), MDT.text(payload.location, 120), starts, ends, p.identifier, p.signature, MDT.now()]);
  }
  return { ok: true };
});

MDT.register('calendar:delete', async (ctx, payload) => {
  const [p, err] = MDT.require(ctx, 'calendar.manage');
  if (!p) return { ok: false, error: err };
  await db.update('DELETE FROM mdt_events WHERE id = ?', [MDT.num(payload.id)]);
  return { ok: true };
});

// ------------------------------ Annuaire -----------------------------
MDT.register('directory:list', async (ctx) => {
  const [p, err] = MDT.require(ctx, 'directory');
  if (!p) return { ok: false, error: err };
  const people = (await MDT.people()).filter((x) => x.hasAccess && x.primaryRole);
  people.sort((a, b) => (a.jobLabel || '').localeCompare(b.jobLabel || '', 'fr') || b.gradeLevel - a.gradeLevel || a.name.localeCompare(b.name, 'fr'));
  return {
    ok: true,
    people: people.map((x) => ({
      name: x.name, matricule: x.matricule, grade: x.gradeLabel, gradeLevel: x.gradeLevel,
      station: x.extLabel || x.jobLabel || 'Sans service', division: x.division, phone: x.phone, online: !!x.online,
    })),
  };
});

// -------------------------- Pôles / spécialités -------------------------
MDT.register('poles:list', async (ctx) => {
  const [p, err] = MDT.require(ctx, 'poles');
  if (!p) return { ok: false, error: err };
  const divisions = await db.query(`SELECT d.id, d.job, d.name, d.description, d.leader_id, d.radio_freq, s.label AS station
    FROM mdt_divisions d LEFT JOIN mdt_services s ON s.job = d.job ORDER BY s.sort, d.name`);
  const people = await MDT.people();
  const out = divisions.map((d) => ({
    id: d.id, name: d.name, description: d.description, station: d.station || d.job || '', radio: d.radio_freq,
    members: people.filter((x) => x.divisionId === d.id).sort((a, b) => b.gradeLevel - a.gradeLevel)
      .map((x) => ({ name: x.name, matricule: x.matricule, grade: x.gradeLabel, leader: x.identifier === d.leader_id })),
  }));
  return { ok: true, poles: out };
});

// -------------------------- Documents officiels --------------------------
const canCreateDoc = (p) => MDT.can(p, 'documents.manage') || (Config.OfficialDocs.membersCanUpload && MDT.can(p, 'documents.view'));
const canEditDoc = (p, row) => MDT.can(p, 'documents.manage') || (!!row.created_by && row.created_by === p.identifier);

const filesOf = (docId) => db.query('SELECT id, kind, image_id AS "imageId", name, size FROM mdt_doc_files WHERE doc_id = ? ORDER BY sort, id', [docId]);

MDT.register('documents:list', async (ctx) => {
  const [p, err] = MDT.require(ctx, 'documents.view');
  if (!p) return { ok: false, error: err };
  const rows = await db.query(`SELECT id, category, title, description, created_by, created_by_name, updated_by_name, updated_at, created_at,
    (content IS NOT NULL AND content <> '') AS has_text FROM mdt_documents ORDER BY category, title`);
  const files = await db.query('SELECT doc_id, kind, image_id FROM mdt_doc_files ORDER BY doc_id, sort, id LIMIT 5000');
  const byDoc = {};
  files.forEach((f) => {
    let e = byDoc[f.doc_id];
    if (!e) { e = { count: 0, pdf: 0, cover: { kind: f.kind, imageId: f.image_id } }; byDoc[f.doc_id] = e; }
    e.count += 1;
    if (f.kind === 'pdf') e.pdf += 1;
  });
  rows.forEach((d) => {
    const e = byDoc[d.id];
    d.fileCount = e ? e.count : 0;
    d.pdfCount = e ? e.pdf : 0;
    d.cover = e ? e.cover : null;
    d.hasText = d.has_text === true;
    delete d.has_text;
    d.canEdit = canEditDoc(p, d);
    delete d.created_by;
  });
  return { ok: true, documents: rows, canManage: MDT.can(p, 'documents.manage'), canCreate: canCreateDoc(p) };
});

MDT.register('documents:get', async (ctx, payload) => {
  const [p, err] = MDT.require(ctx, 'documents.view');
  if (!p) return { ok: false, error: err };
  const row = await db.single('SELECT * FROM mdt_documents WHERE id = ?', [MDT.num(payload.id)]);
  if (!row) return { ok: false, error: 'Document introuvable.' };
  row.canEdit = canEditDoc(p, row);
  delete row.created_by;
  return { ok: true, document: row, files: await filesOf(row.id) };
});

MDT.register('documents:save', async (ctx, payload) => {
  const [p, err] = MDT.profile(ctx);
  if (!p) return { ok: false, error: err };
  let id = MDT.num(payload.id);
  const existing = id ? await db.single('SELECT * FROM mdt_documents WHERE id = ?', [id]) : null;
  if (id && !existing) return { ok: false, error: 'Document introuvable.' };
  if (existing) {
    if (!canEditDoc(p, existing)) return { ok: false, error: 'Seul l’auteur ou un responsable peut modifier ce document.' };
  } else if (!canCreateDoc(p)) {
    return { ok: false, error: 'Accès refusé.' };
  }
  if (!MDT.rateLimit(p.identifier, 'docsave', 1200)) return { ok: false, error: 'Patientez.' };
  const title = MDT.text(payload.title, 140);
  if (title.length < 2) return { ok: false, error: 'Titre requis.' };
  const category = MDT.text(payload.category, 60) || 'Général';
  const description = MDT.text(payload.description, 500);
  const content = MDT.html(payload.content);

  // pièces jointes : uniquement des fichiers envoyés par cet utilisateur ou déjà dans ce document
  const files = [];
  let pdfs = 0;
  for (const f of (Array.isArray(payload.files) ? payload.files : []).slice(0, Config.OfficialDocs.maxFiles || 30)) {
    const imageId = MDT.num(f && f.imageId);
    const img = imageId ? await db.single('SELECT id, mime, uploader FROM mdt_images WHERE id = ?', [imageId]) : null;
    if (!img) continue;
    const owned = img.uploader === p.identifier
      || (existing && (await db.scalar('SELECT 1 FROM mdt_doc_files WHERE doc_id = ? AND image_id = ? LIMIT 1', [existing.id, imageId])) !== null);
    if (!owned) continue;
    const kind = img.mime === 'application/pdf' ? 'pdf' : 'image';
    if (kind === 'pdf') pdfs += 1;
    files.push({ imageId, kind, name: MDT.text(f.name, 160), size: MDT.int(f.size, 0, 50000000, 0) });
  }
  if (pdfs > (Config.OfficialDocs.maxPdf || 8)) return { ok: false, error: `Maximum ${Config.OfficialDocs.maxPdf || 8} PDF par document.` };

  const now = MDT.now();
  if (existing) {
    await db.update('UPDATE mdt_documents SET category = ?, title = ?, description = ?, content = ?, updated_by_name = ?, updated_at = ? WHERE id = ?', [
      category, title, description, content, p.signature, now, id]);
  } else {
    id = await db.insert('INSERT INTO mdt_documents (category, title, description, content, created_by, created_by_name, updated_by_name, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [
      category, title, description, content, p.identifier, p.signature, p.signature, now, now]);
    if (!id) return { ok: false, error: 'Erreur SQL.' };
  }
  await db.update('DELETE FROM mdt_doc_files WHERE doc_id = ?', [id]);
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    await db.insert('INSERT INTO mdt_doc_files (doc_id, kind, image_id, name, size, sort, created_by, created_by_name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [
      id, f.kind, f.imageId, f.name, f.size, i + 1, p.identifier, p.signature, now]);
  }
  await MDT.log(p, 'document_save', title);
  return { ok: true, id };
});

MDT.register('documents:delete', async (ctx, payload) => {
  const [p, err] = MDT.profile(ctx);
  if (!p) return { ok: false, error: err };
  const row = await db.single('SELECT id, title, created_by FROM mdt_documents WHERE id = ?', [MDT.num(payload.id)]);
  if (!row) return { ok: false, error: 'Document introuvable.' };
  if (!canEditDoc(p, row)) return { ok: false, error: 'Seul l’auteur ou un responsable peut supprimer ce document.' };
  await db.update('DELETE FROM mdt_doc_files WHERE doc_id = ?', [row.id]);
  await db.update('DELETE FROM mdt_documents WHERE id = ?', [row.id]);
  await MDT.log(p, 'document_delete', row.title);
  return { ok: true };
});

// ------------------------ Sanctions & convocations ------------------------
MDT.register('sanctions:list', async (ctx) => {
  const [p, err] = MDT.require(ctx, 'sanctions.manage');
  if (!p) return { ok: false, error: err };
  return { ok: true, sanctions: await db.query('SELECT * FROM mdt_sanctions ORDER BY created_at DESC LIMIT 100') };
});

MDT.register('sanctions:save', async (ctx, payload) => {
  const [p, err] = MDT.require(ctx, 'sanctions.manage');
  if (!p) return { ok: false, error: err };
  const identifier = MDT.text(payload.identifier, 80);
  const target = (await MDT.people()).find((x) => x.identifier === identifier);
  const title = MDT.text(payload.title, 120);
  if (!target || title.length < 2) return { ok: false, error: 'Agent et titre requis.' };
  const kind = payload.kind === 'convocation' ? 'convocation' : 'sanction';
  await db.insert('INSERT INTO mdt_sanctions (target_identifier, target_name, kind, title, details, due_at, status, created_by_name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [
    identifier, target.name, kind, title, MDT.text(payload.details, 1000), MDT.int(payload.dueAt, 0, null, null), 'active', p.signature, MDT.now()]);
  await MDT.notify(identifier, kind === 'convocation' ? `Nouvelle convocation : ${title}` : `Nouvelle sanction : ${title}`);
  await MDT.log(p, 'sanction', `${title} → ${target.name}`);
  return { ok: true };
});

MDT.register('sanctions:close', async (ctx, payload) => {
  const [p, err] = MDT.require(ctx, 'sanctions.manage');
  if (!p) return { ok: false, error: err };
  await db.update("UPDATE mdt_sanctions SET status = 'closed' WHERE id = ?", [MDT.num(payload.id)]);
  return { ok: true };
});
