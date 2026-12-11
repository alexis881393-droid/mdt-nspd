// =====================================================================
// Documents (tickets, RA, DA, plaintes, dépositions, auditions, mandats,
// bracelets, dossiers médicaux, enquêtes, opérations, registres…).
// Une seule table + liens (citoyens, membres, charges, notes, documents).
// =====================================================================
'use strict';

const db = require('../db');
const MDT = require('../core');
const { Config, MDTTypes } = require('../config');

// ------------------------------ Droits ------------------------------
const viewAll = (p, spec) => (spec.view === 'police' ? p.roles.police === true : MDT.can(p, spec.view));
MDT.viewAllOfType = (p, typeId) => { const spec = MDTTypes[typeId]; return spec ? viewAll(p, spec) : false; };

async function isMember(recordId, identifier) {
  return (await db.scalar('SELECT 1 FROM mdt_members WHERE record_id = ? AND identifier = ? LIMIT 1', [recordId, identifier])) !== null;
}
MDT.isMember = isMember;

MDT.canViewRecord = async (p, rec) => {
  const spec = MDTTypes[rec.type];
  if (!spec) return false;
  if (rec.author_identifier === p.identifier) return true;
  if (viewAll(p, spec)) return true;
  // Dossiers médicaux : jamais par invitation
  if (rec.type === 'medical') return false;
  return spec.members ? isMember(rec.id, p.identifier) : false;
};

// Les membres invités ajoutent des notes, ils ne modifient pas le document
function canEdit(p, rec) {
  if (rec.author_identifier === p.identifier) return true;
  return MDT.can(p, 'files.all') && rec.type !== 'medical';
}
MDT.canEditRecord = canEdit;

// Types visibles par ce profil (onglets de la fiche citoyen)
MDT.visibleTypes = (p) => Object.keys(MDTTypes).filter((id) => {
  const spec = MDTTypes[id];
  return viewAll(p, spec) || (spec.members && p.caps.invitable) || (spec.create && MDT.can(p, spec.create));
});

// Filtre SQL : documents visibles d'un type → [sql, params]
function visibilityClause(p, typeId, alias) {
  alias = alias || 'r';
  const spec = MDTTypes[typeId];
  if (viewAll(p, spec)) return ['', []];
  if (spec.members && typeId !== 'medical') {
    return [` AND (${alias}.author_identifier = ? OR EXISTS (SELECT 1 FROM mdt_members m WHERE m.record_id = ${alias}.id AND m.identifier = ?))`, [p.identifier, p.identifier]];
  }
  return [` AND ${alias}.author_identifier = ?`, [p.identifier]];
}
MDT.visibilityClause = visibilityClause;

// ------------------------------ Lecture ------------------------------
async function citizenName(id) {
  if (!id) return null;
  const row = await db.single('SELECT firstname, lastname FROM mdt_citizens WHERE id = ?', [id]);
  return row ? MDT.fullName(row) : null;
}

function listItem(row) {
  const data = MDT.decode(row.data, {});
  return {
    id: row.id, type: row.type, ref: row.ref, title: row.title, status: row.status,
    citizenId: row.citizen_id, citizenName: row.citizen_name ? MDT.trim(row.citizen_name) || null : null,
    authorName: row.author_name, createdAt: row.created_at, updatedAt: row.updated_at,
    summary: data.summary, plate: data.plate, fine: data.fine, jail: data.jail, kind: data.kind,
    serial: data.serial, model: data.model, code: data.code, location: data.location,
  };
}

MDT.loadRecord = async (id) => {
  const n = MDT.num(id);
  if (!n) return null;
  return db.single('SELECT * FROM mdt_records WHERE id = ?', [Math.floor(n)]);
};

// Dossiers de preuves joints à un document (data.folders) : titre + photos (étiquettes en clair)
const TagLabel = {};
Config.PhotoTags.forEach((t) => { TagLabel[t.id] = t.label; });
MDT.MaxFolders = 10;
MDT.folderInfo = async (ids) => {
  const list = (Array.isArray(ids) ? ids : []).map(Number).filter((v) => v > 0).slice(0, MDT.MaxFolders);
  if (!list.length) return [];
  const rows = await db.query('SELECT id, title FROM mdt_photo_folders WHERE id = ANY(?)', [list]);
  const out = [];
  for (const id of list) {
    const f = rows.find((r) => r.id === id);
    if (!f) continue;   // dossier supprimé depuis
    const photos = await db.query('SELECT image_id, tags, caption FROM mdt_photos WHERE folder_id = ? ORDER BY id', [id]);
    out.push({
      id, title: f.title,
      photos: photos.map((ph) => ({ imageId: ph.image_id, caption: ph.caption || '', tags: MDT.decode(ph.tags, []).map((t) => TagLabel[t] || t) })),
    });
  }
  return out;
};

MDT.fullRecord = async (p, rec) => {
  const data = MDT.decode(rec.data, {});
  const out = {
    id: rec.id, type: rec.type, ref: rec.ref, title: rec.title, status: rec.status,
    citizenId: rec.citizen_id, citizenName: await citizenName(rec.citizen_id),
    data, content: rec.content, authorIdentifier: rec.author_identifier, authorName: rec.author_name,
    authorJob: rec.author_job, createdAt: rec.created_at, updatedAt: rec.updated_at,
    canEdit: canEdit(p, rec), isMember: await isMember(rec.id, p.identifier),
  };
  out.charges = await db.query('SELECT charge_id AS "chargeId", label, fine, jail, qty FROM mdt_charges WHERE record_id = ? ORDER BY id', [rec.id]);
  out.members = await db.query('SELECT identifier, role, name, label, added_by_name AS "addedBy", created_at AS "createdAt" FROM mdt_members WHERE record_id = ? ORDER BY created_at', [rec.id]);
  out.citizens = await db.query('SELECT c.id, c.firstname, c.lastname FROM mdt_record_citizens rc JOIN mdt_citizens c ON c.id = rc.citizen_id WHERE rc.record_id = ?', [rec.id]);
  out.citizens.forEach((c) => { c.name = MDT.fullName(c); });
  const links = await db.query(`
    SELECT r.id, r.type, r.ref, r.title, r.status, r.created_at, r.author_identifier FROM mdt_record_links l
    JOIN mdt_records r ON r.id = l.linked_id WHERE l.record_id = ?
    UNION
    SELECT r.id, r.type, r.ref, r.title, r.status, r.created_at, r.author_identifier FROM mdt_record_links l
    JOIN mdt_records r ON r.id = l.record_id WHERE l.linked_id = ?`, [rec.id, rec.id]);
  out.links = [];
  for (const l of links) {
    if (await MDT.canViewRecord(p, l)) out.links.push({ id: l.id, type: l.type, ref: l.ref, title: l.title, status: l.status, createdAt: l.created_at });
  }
  if (MDTTypes[rec.type] && MDTTypes[rec.type].notes) {
    const notes = await db.query('SELECT id, author_name AS "authorName", content, images, created_at AS "createdAt" FROM mdt_notes WHERE record_id = ? ORDER BY id DESC LIMIT 100', [rec.id]);
    notes.forEach((n) => { n.images = MDT.decode(n.images, []); });
    out.notes = notes;
  }
  out.folders = await MDT.folderInfo(data.folders);
  return out;
};

// ------------------------------ Nettoyage ------------------------------
function cleanData(data) {
  const out = {};
  if (!data || typeof data !== 'object' || Array.isArray(data)) return out;
  let n = 0;
  for (const k of Object.keys(data)) {
    if (n >= 40) break;
    const key = String(k).replace(/[^A-Za-z0-9_]/g, '').slice(0, 30);
    if (!key) continue;
    const v = data[k];
    if (typeof v === 'string') { out[key] = MDT.text(v, 400); n++; }
    else if (typeof v === 'number' && Number.isFinite(v)) { out[key] = v; n++; }
    else if (typeof v === 'boolean') { out[key] = v; n++; }
    else if (Array.isArray(v)) {
      const arr = [];
      for (const item of v.slice(0, 40)) {
        if (typeof item === 'number' && Number.isFinite(item)) arr.push(Math.floor(item));
        else if (typeof item === 'string') arr.push(MDT.text(item, 120));
      }
      out[key] = arr;
      n++;
    }
  }
  return out;
}

// Charges : montants lus dans le code pénal (jamais ceux envoyés par le navigateur)
MDT.resolveCharges = async (list) => {
  const out = [];
  let fine = 0;
  let jail = 0;
  if (!Array.isArray(list)) return [out, 0, 0];
  for (const item of list) {
    if (out.length >= 40) break;
    const cid = MDT.num(item && typeof item === 'object' ? item.chargeId : item);
    const qty = MDT.int(item && typeof item === 'object' ? item.qty : 1, 1, 50, 1);
    const row = cid ? await db.single('SELECT id, label, fine, jail FROM mdt_penal_charges WHERE id = ?', [Math.floor(cid)]) : null;
    if (row) {
      out.push({ chargeId: row.id, label: row.label, fine: Number(row.fine) || 0, jail: Number(row.jail) || 0, qty });
      fine += (Number(row.fine) || 0) * qty;
      jail += (Number(row.jail) || 0) * qty;
    }
  }
  return [out, fine, jail];
};

// Personne ajoutable (agent / avocat / invité)
async function allowedPerson(identifier, role) {
  if (!identifier) return null;
  const people = await MDT.people();
  const person = people.find((x) => x.identifier === identifier);
  return person && MDT.personMatches(person, role === 'invited' ? 'invite' : role) ? person : null;
}
MDT.allowedPerson = allowedPerson;

async function setMembers(recordId, members, p) {
  if (!Array.isArray(members)) return;
  await db.update("DELETE FROM mdt_members WHERE record_id = ? AND role IN ('lawyer','officer')", [recordId]);
  const people = await MDT.people();
  for (const m of members.slice(0, 30)) {
    if (!m || typeof m !== 'object') continue;
    const role = m.role === 'lawyer' || m.role === 'officer' ? m.role : 'invited';
    const identifier = MDT.text(m.identifier, 80);
    const person = people.find((x) => x.identifier === identifier);
    if (person && MDT.personMatches(person, role === 'invited' ? 'invite' : role)) {
      await db.update(`INSERT INTO mdt_members (record_id, identifier, role, name, label, added_by_name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT DO NOTHING`, [recordId, identifier, role, person.name, MDT.personLabel(person), p.signature, MDT.now()]);
    }
  }
}

async function setCitizens(recordId, list) {
  if (!Array.isArray(list)) return;
  await db.update('DELETE FROM mdt_record_citizens WHERE record_id = ?', [recordId]);
  for (const v of list.slice(0, 30)) {
    const cid = MDT.num(v);
    if (cid && await db.scalar('SELECT 1 FROM mdt_citizens WHERE id = ?', [Math.floor(cid)])) {
      await db.update('INSERT INTO mdt_record_citizens (record_id, citizen_id) VALUES (?, ?) ON CONFLICT DO NOTHING', [recordId, Math.floor(cid)]);
    }
  }
}

async function setLinks(p, recordId, list) {
  if (!Array.isArray(list)) return;
  await db.update('DELETE FROM mdt_record_links WHERE record_id = ?', [recordId]);
  for (const v of list.slice(0, 30)) {
    const lid = MDT.num(v);
    const rec = lid && lid !== recordId ? await MDT.loadRecord(lid) : null;
    if (rec && await MDT.canViewRecord(p, rec)) {
      await db.update('INSERT INTO mdt_record_links (record_id, linked_id) VALUES (?, ?) ON CONFLICT DO NOTHING', [recordId, rec.id]);
    }
  }
}

// Avis de recherche automatique : mandat d'arrêt approuvé
MDT.refreshWanted = async (citizenId) => {
  if (!citizenId) return;
  const active = await db.single(`SELECT id, title FROM mdt_records WHERE type = 'warrant' AND citizen_id = ? AND status = 'approved'
    AND data->>'kind' = 'arrest' ORDER BY id DESC LIMIT 1`, [citizenId]);
  if (active) {
    await db.update('UPDATE mdt_citizens SET wanted = 1, wanted_reason = ?, wanted_at = COALESCE(wanted_at, ?) WHERE id = ?', [`Mandat d’arrêt : ${active.title || ''}`, MDT.now(), citizenId]);
  }
};

// ------------------------------ Appels ------------------------------
MDT.register('records:list', async (ctx, payload) => {
  const [p, err] = MDT.profile(ctx);
  if (!p) return { ok: false, error: err };
  const typeId = String(payload.type || '');
  const spec = MDTTypes[typeId];
  if (!spec) return { ok: false, error: 'Type inconnu.' };
  let where = ' WHERE r.type = ?';
  const params = [typeId];
  if (payload.mine) {
    where += ' AND r.author_identifier = ?';
    params.push(p.identifier);
  } else {
    const [vis, vparams] = visibilityClause(p, typeId);
    where += vis;
    params.push(...vparams);
  }
  const citizenId = MDT.num(payload.citizenId);
  if (citizenId) {
    where += ' AND (r.citizen_id = ? OR EXISTS (SELECT 1 FROM mdt_record_citizens rc WHERE rc.record_id = r.id AND rc.citizen_id = ?))';
    params.push(citizenId, citizenId);
  }
  if (payload.status) {
    where += ' AND r.status = ?';
    params.push(MDT.text(payload.status, 20));
  }
  const q = MDT.text(payload.query, 60);
  if (q.length >= 2) {
    where += " AND (r.title ILIKE ? OR r.ref ILIKE ? OR CONCAT(COALESCE(c.firstname,''),' ',COALESCE(c.lastname,'')) ILIKE ? OR r.data::text ILIKE ?)";
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }
  const page = MDT.int(payload.page, 0, 10000, 0);
  const size = MDT.int(payload.size, 5, 50, Config.PageSize);
  const total = Number(await db.scalar(`SELECT COUNT(*) FROM mdt_records r LEFT JOIN mdt_citizens c ON c.id = r.citizen_id${where}`, params)) || 0;
  const rows = await db.query(`SELECT r.id, r.type, r.ref, r.title, r.status, r.citizen_id, r.data, r.author_name, r.created_at, r.updated_at,
      CONCAT(COALESCE(c.firstname,''),' ',COALESCE(c.lastname,'')) AS citizen_name
    FROM mdt_records r LEFT JOIN mdt_citizens c ON c.id = r.citizen_id${where} ORDER BY r.created_at DESC, r.id DESC LIMIT ? OFFSET ?`, [...params, size, page * size]);
  return { ok: true, items: rows.map(listItem), total, page, size };
});

MDT.register('records:get', async (ctx, payload) => {
  const [p, err] = MDT.profile(ctx);
  if (!p) return { ok: false, error: err };
  const rec = await MDT.loadRecord(payload.id);
  if (!rec || !(await MDT.canViewRecord(p, rec))) return { ok: false, error: 'Document introuvable ou accès refusé.' };
  return { ok: true, record: await MDT.fullRecord(p, rec) };
});

const DEFAULT_STATUS = { warrant: 'pending', arrest_file: 'open', investigation: 'open', complaint: 'open', bracelet: 'active', weapon: 'registered', clamp: 'active', vehicle: 'open' };
const FREE_STATUS = { weapon: true, clamp: true, vehicle: true };

MDT.register('records:save', async (ctx, payload) => {
  const [p, err] = MDT.profile(ctx);
  if (!p) return { ok: false, error: err };
  const typeId = String(payload.type || '');
  const spec = MDTTypes[typeId];
  if (!spec) return { ok: false, error: 'Type inconnu.' };
  let id = MDT.num(payload.id);
  const existing = id ? await MDT.loadRecord(id) : null;
  if (id && (!existing || existing.type !== typeId)) return { ok: false, error: 'Document introuvable.' };
  if (existing) {
    if (!canEdit(p, existing)) return { ok: false, error: 'Seul l’auteur peut modifier ce document.' };
  } else if (!MDT.can(p, spec.create)) {
    return { ok: false, error: 'Accès refusé.' };
  }
  if (!MDT.rateLimit(p.identifier, 'save', 1200)) return { ok: false, error: 'Patientez.' };

  let citizenId = MDT.num(payload.citizenId);
  if (spec.citizen === 'required' && !citizenId && !existing) return { ok: false, error: 'Citoyen requis.' };
  if (citizenId && !(await db.scalar('SELECT 1 FROM mdt_citizens WHERE id = ?', [citizenId]))) return { ok: false, error: 'Citoyen introuvable.' };
  if (spec.citizen === 'none') citizenId = null;

  const data = cleanData(payload.data);
  // Dossiers de preuves : seuls ceux qui ont accès aux preuves peuvent les choisir ; ids vérifiés en base
  if (Array.isArray(data.folders) && MDT.can(p, 'evidence')) {
    const ids = [...new Set(data.folders.map(Number).filter((v) => v > 0))].slice(0, MDT.MaxFolders);
    const found = ids.length ? (await db.query('SELECT id FROM mdt_photo_folders WHERE id = ANY(?)', [ids])).map((r) => r.id) : [];
    data.folders = ids.filter((v) => found.includes(v));
  } else if (existing) {
    delete data.folders;                                   // on garde ceux déjà enregistrés
  } else {
    data.folders = [];
  }
  let title = MDT.text(payload.title, 160);
  if (!title) title = spec.label;
  const content = spec.content ? MDT.html(payload.content) : null;
  let charges = [];
  if (spec.charges) {
    const [list, fine, jail] = await MDT.resolveCharges(payload.charges);
    charges = list;
    data.fine = fine;
    data.jail = jail;
  }
  if (typeId === 'ticket' && !data.plate) return { ok: false, error: 'Plaque requise.' };
  if (typeId === 'ticket' && !data.location) return { ok: false, error: 'Localisation requise.' };

  // Statut
  let status = existing ? existing.status : null;
  if (spec.status && !existing) {
    const allowed = Config.Status[spec.status] || {};
    status = FREE_STATUS[typeId] && allowed[payload.status] ? payload.status : DEFAULT_STATUS[typeId] || Object.keys(allowed)[0] || null;
  }

  const now = MDT.now();
  if (existing) {
    if (existing.type === 'warrant' && existing.status !== 'pending') return { ok: false, error: 'Un mandat traité ne peut plus être modifié.' };
    const oldData = MDT.decode(existing.data, {});
    Object.assign(oldData, data);
    await db.update('UPDATE mdt_records SET title = ?, citizen_id = ?, data = ?, content = ?, updated_at = ? WHERE id = ?', [
      title, citizenId || existing.citizen_id, JSON.stringify(oldData), content, now, id,
    ]);
  } else {
    id = await db.insert(`INSERT INTO mdt_records (type, citizen_id, title, status, data, content, author_identifier, author_name, author_job, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [typeId, citizenId, title, status, JSON.stringify(data), content, p.identifier, p.signature, p.extLabel || p.jobLabel, now, now]);
    if (!id) return { ok: false, error: 'Erreur SQL.' };
    await db.update('UPDATE mdt_records SET ref = ? WHERE id = ?', [`${spec.prefix}-${String(id).padStart(6, '0')}`, id]);
  }

  if (spec.charges) {
    await db.update('DELETE FROM mdt_charges WHERE record_id = ?', [id]);
    for (const ch of charges) {
      await db.update('INSERT INTO mdt_charges (record_id, charge_id, label, fine, jail, qty) VALUES (?, ?, ?, ?, ?, ?)', [id, ch.chargeId, ch.label, ch.fine, ch.jail, ch.qty]);
    }
  }
  if (spec.members) await setMembers(id, payload.members, p);
  if (typeId === 'investigation' || typeId === 'operation') await setCitizens(id, payload.citizens);
  if (payload.links) await setLinks(p, id, payload.links);

  // Invités prévenus
  if (spec.members && !existing) {
    const members = await db.query('SELECT identifier FROM mdt_members WHERE record_id = ?', [id]);
    for (const m of members) {
      if (m.identifier !== p.identifier) await MDT.notify(m.identifier, `Vous avez été ajouté(e) au ${spec.label.toLowerCase()} « ${title} ».`);
    }
  }

  await MDT.log(p, existing ? 'record_edit' : 'record_create', `${typeId} #${id}`);
  return { ok: true, id };
});

MDT.register('records:status', async (ctx, payload) => {
  const [p, err] = MDT.profile(ctx);
  if (!p) return { ok: false, error: err };
  const rec = await MDT.loadRecord(payload.id);
  if (!rec || !(await MDT.canViewRecord(p, rec))) return { ok: false, error: 'Document introuvable.' };
  const spec = MDTTypes[rec.type];
  const status = MDT.text(payload.status, 20);
  const allowed = spec.status ? Config.Status[spec.status] : null;
  if (!allowed || !allowed[status]) return { ok: false, error: 'Statut invalide.' };
  const data = MDT.decode(rec.data, {});
  if (rec.type === 'warrant') {
    if (status === 'approved' || status === 'refused') {
      if (!MDT.can(p, 'warrants.approve')) return { ok: false, error: 'Réservé aux juges / officiers habilités.' };
      if (rec.status !== 'pending') return { ok: false, error: 'Mandat déjà traité.' };
      data.decidedBy = p.signature;
      data.decidedAt = MDT.now();
      data.decision = MDT.text(payload.comment, 300);
    } else if (status === 'executed') {
      if (!p.roles.police || rec.status !== 'approved') return { ok: false, error: 'Seul un mandat approuvé peut être exécuté.' };
      data.executedBy = p.signature;
    } else if (status === 'cancelled') {
      if (rec.author_identifier !== p.identifier && !MDT.can(p, 'warrants.approve')) return { ok: false, error: 'Action non autorisée.' };
    }
  } else {
    if (!canEdit(p, rec) && !(spec.members && rec.type === 'arrest_file' && p.roles.doj && await isMember(rec.id, p.identifier))) {
      return { ok: false, error: 'Action non autorisée.' };
    }
    if (payload.comment !== undefined && payload.comment !== null) data.verdict = MDT.text(payload.comment, 1000);
  }
  await db.update('UPDATE mdt_records SET status = ?, data = ?, updated_at = ? WHERE id = ?', [status, JSON.stringify(data), MDT.now(), rec.id]);
  if (rec.type === 'warrant') {
    if (status === 'approved') {
      await MDT.refreshWanted(rec.citizen_id);
      await MDT.notify(rec.author_identifier, `Votre demande de mandat ${rec.ref || ''} a été approuvée.`);
    } else if (status === 'refused') {
      await MDT.notify(rec.author_identifier, `Votre demande de mandat ${rec.ref || ''} a été refusée.`);
    } else if (status === 'executed' || status === 'cancelled') {
      const still = Number(await db.scalar("SELECT COUNT(*) FROM mdt_records WHERE type = 'warrant' AND citizen_id = ? AND status = 'approved' AND id <> ?", [rec.citizen_id, rec.id])) || 0;
      if (still === 0 && rec.citizen_id) await db.update('UPDATE mdt_citizens SET wanted = 0, wanted_reason = NULL, wanted_at = NULL WHERE id = ?', [rec.citizen_id]);
    }
  }
  await MDT.log(p, 'record_status', `${rec.type} #${rec.id} → ${status}`);
  return { ok: true };
});

MDT.register('records:delete', async (ctx, payload) => {
  const [p, err] = MDT.profile(ctx);
  if (!p) return { ok: false, error: err };
  const rec = await MDT.loadRecord(payload.id);
  if (!rec) return { ok: false, error: 'Document introuvable.' };
  if (!MDT.can(p, 'files.all') && !(rec.author_identifier === p.identifier && MDT.now() - Number(rec.created_at) < 3600)) {
    return { ok: false, error: 'Suppression réservée (auteur pendant 1 h, ou droit « tous les dossiers »).' };
  }
  for (const t of ['mdt_charges', 'mdt_members', 'mdt_record_citizens', 'mdt_notes']) {
    await db.update(`DELETE FROM ${t} WHERE record_id = ?`, [rec.id]);
  }
  await db.update('DELETE FROM mdt_record_links WHERE record_id = ? OR linked_id = ?', [rec.id, rec.id]);
  await db.update('DELETE FROM mdt_records WHERE id = ?', [rec.id]);
  await MDT.log(p, 'record_delete', `${rec.type} ${rec.ref || rec.id}`);
  return { ok: true };
});

MDT.register('records:addNote', async (ctx, payload) => {
  const [p, err] = MDT.profile(ctx);
  if (!p) return { ok: false, error: err };
  const rec = await MDT.loadRecord(payload.id);
  if (!rec || !MDTTypes[rec.type] || !MDTTypes[rec.type].notes) return { ok: false, error: 'Document introuvable.' };
  if (!(await MDT.canViewRecord(p, rec))) return { ok: false, error: 'Accès refusé.' };
  const content = MDT.html(payload.content);
  const images = (Array.isArray(payload.images) ? payload.images : []).slice(0, 12).map(MDT.num).filter((v) => v).map(Math.floor);
  if (!MDT.trim(content.replace(/<[^>]+>/g, '')) && !/<img[^>]*data-img/i.test(content) && !images.length) return { ok: false, error: 'Note vide.' };
  await db.insert('INSERT INTO mdt_notes (record_id, author_identifier, author_name, content, images, created_at) VALUES (?, ?, ?, ?, ?, ?)', [
    rec.id, p.identifier, `${p.signature} (${p.extLabel || p.jobLabel})`, content, JSON.stringify(images), MDT.now(),
  ]);
  await db.update('UPDATE mdt_records SET updated_at = ? WHERE id = ?', [MDT.now(), rec.id]);
  return { ok: true };
});

MDT.register('records:member', async (ctx, payload) => {
  const [p, err] = MDT.profile(ctx);
  if (!p) return { ok: false, error: err };
  const rec = await MDT.loadRecord(payload.id);
  if (!rec || !MDTTypes[rec.type] || !MDTTypes[rec.type].members) return { ok: false, error: 'Document introuvable.' };
  if (!canEdit(p, rec)) return { ok: false, error: 'Seul l’auteur gère les membres.' };
  const identifier = MDT.text(payload.identifier, 80);
  const role = payload.role === 'lawyer' || payload.role === 'officer' ? payload.role : 'invited';
  if (payload.remove) {
    await db.update('DELETE FROM mdt_members WHERE record_id = ? AND identifier = ? AND role = ?', [rec.id, identifier, role]);
    return { ok: true };
  }
  const person = await allowedPerson(identifier, role);
  if (!person) return { ok: false, error: 'Cette personne ne peut pas être ajoutée.' };
  await db.update(`INSERT INTO mdt_members (record_id, identifier, role, name, label, added_by_name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT DO NOTHING`, [rec.id, identifier, role, person.name, MDT.personLabel(person), p.signature, MDT.now()]);
  await MDT.notify(identifier, `Vous avez été ajouté(e) au ${MDTTypes[rec.type].label.toLowerCase()} ${rec.ref || ''}.`);
  return { ok: true };
});

// Recherche de personnes : invités, avocats, agents
MDT.register('people:search', async (ctx, payload) => {
  const [p, err] = MDT.profile(ctx);
  if (!p) return { ok: false, error: err };
  const q = MDT.text(payload.query, 40).toLowerCase();
  if (q.length < 2) return { ok: true, people: [] };
  const kind = payload.kind === 'lawyer' || payload.kind === 'officer' ? payload.kind : 'invite';
  const people = (await MDT.people())
    .filter((x) => MDT.personMatches(x, kind) && `${x.name} ${x.matricule || ''}`.toLowerCase().includes(q))
    .slice(0, 12)
    .map((x) => ({ identifier: x.identifier, name: x.matricule ? `${x.matricule} | ${x.name}` : x.name, label: MDT.personLabel(x) }));
  return { ok: true, people };
});

// Registre des délits : toutes les charges des rapports d'arrestation / tickets
MDT.register('registers:offences', async (ctx, payload) => {
  const [p, err] = MDT.require(ctx, 'registers');
  if (!p) return { ok: false, error: err };
  const page = MDT.int(payload.page, 0, 10000, 0);
  const q = MDT.text(payload.query, 60);
  let where = " WHERE r.type IN ('report','ticket')";
  const params = [];
  if (q.length >= 2) {
    where += " AND (ch.label ILIKE ? OR CONCAT(COALESCE(c.firstname,''),' ',COALESCE(c.lastname,'')) ILIKE ?)";
    params.push(`%${q}%`, `%${q}%`);
  }
  const base = ` FROM mdt_charges ch JOIN mdt_records r ON r.id = ch.record_id LEFT JOIN mdt_citizens c ON c.id = r.citizen_id${where}`;
  const total = Number(await db.scalar(`SELECT COUNT(*)${base}`, params)) || 0;
  const rows = await db.query(`SELECT ch.label, ch.fine, ch.jail, ch.qty, r.id AS record_id, r.ref, r.type, r.created_at, r.author_name, r.citizen_id,
    CONCAT(COALESCE(c.firstname,''),' ',COALESCE(c.lastname,'')) AS citizen_name${base} ORDER BY r.created_at DESC LIMIT ? OFFSET ?`, [...params, Config.PageSize, page * Config.PageSize]);
  return { ok: true, items: rows, total, page, size: Config.PageSize };
});

// Plaques signalées (ex-LAPI)
MDT.register('registers:flagged', async (ctx) => {
  const [p, err] = MDT.require(ctx, 'registers');
  if (!p) return { ok: false, error: err };
  const rows = await db.query('SELECT id, plate, reason, flagged_by_name, created_at FROM mdt_flagged_plates ORDER BY created_at DESC LIMIT 200');
  return { ok: true, flagged: rows };
});

MDT.register('plates:save', async (ctx, payload) => {
  const [p, err] = MDT.require(ctx, 'registers');
  if (!p) return { ok: false, error: err };
  const plate = MDT.text(payload.plate, 12).toUpperCase();
  if (plate.length < 2) return { ok: false, error: 'Plaque requise.' };
  await db.insert('INSERT INTO mdt_flagged_plates (plate, reason, flagged_by_name, created_at) VALUES (?, ?, ?, ?)', [plate, MDT.text(payload.reason, 200), p.signature, MDT.now()]);
  await MDT.log(p, 'plate_flag', plate);
  return { ok: true };
});

MDT.register('plates:delete', async (ctx, payload) => {
  const [p, err] = MDT.require(ctx, 'registers');
  if (!p) return { ok: false, error: err };
  await db.update('DELETE FROM mdt_flagged_plates WHERE id = ?', [MDT.num(payload.id)]);
  return { ok: true };
});
