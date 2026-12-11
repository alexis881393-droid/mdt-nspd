// =====================================================================
// Administration (remplace la tablette lxo_police / lxo_government) :
// comptes, services, grades & permissions, pôles, journal.
// =====================================================================
'use strict';

const db = require('../db');
const MDT = require('../core');
const supa = require('../supa');
const { Perms, RoleLabels } = require('../config');

const ROLES = Object.keys(RoleLabels);
const KINDS = { police: 'Police (poste de police)', ems: 'EMS', gov: 'Gouvernement', ext: 'Externe' };

MDT.register('admin:get', async (ctx) => {
  const [p, err] = MDT.require(ctx, 'admin');
  if (!p) return { ok: false, error: err };
  const users = await db.query(`SELECT u.id, u.email, u.firstname, u.lastname, u.matricule, u.phone, u.job, u.grade_id, u.division_id,
    u.is_admin, u.active, u.last_seen, u.created_at FROM mdt_users u ORDER BY u.lastname, u.firstname`);
  return {
    ok: true,
    me: p.identifier,
    users,
    services: await db.query('SELECT job, label, kind, sort FROM mdt_services ORDER BY sort, label'),
    grades: await db.query('SELECT id, name, role, level, perms, sort FROM mdt_grades ORDER BY sort, role, level, name'),
    divisions: await db.query('SELECT id, job, name, description, leader_id, radio_freq FROM mdt_divisions ORDER BY name'),
    perms: Perms.map((x) => ({ key: x.key, label: x.label })),
    roles: RoleLabels,
    kinds: KINDS,
  };
});

// ------------------------------ Comptes ------------------------------
MDT.register('admin:userSave', async (ctx, payload) => {
  const [p, err] = MDT.require(ctx, 'admin');
  if (!p) return { ok: false, error: err };
  const email = MDT.text(payload.email, 120).toLowerCase();
  const password = String(payload.password || '');
  const f = {
    firstname: MDT.text(payload.firstname, 60), lastname: MDT.text(payload.lastname, 60),
    matricule: MDT.text(payload.matricule, 20) || null, phone: MDT.text(payload.phone, 20) || null,
    job: MDT.text(payload.job, 40) || null, grade_id: MDT.num(payload.gradeId), division_id: MDT.num(payload.divisionId),
    is_admin: payload.isAdmin === true, active: payload.active !== false,
  };
  if (!f.firstname || !f.lastname) return { ok: false, error: 'Prénom et nom requis.' };
  if (f.job && !(await db.scalar('SELECT 1 FROM mdt_services WHERE job = ?', [f.job]))) return { ok: false, error: 'Service inconnu.' };
  if (f.grade_id && !(await db.scalar('SELECT 1 FROM mdt_grades WHERE id = ?', [f.grade_id]))) return { ok: false, error: 'Grade inconnu.' };
  if (f.division_id && !(await db.scalar('SELECT 1 FROM mdt_divisions WHERE id = ?', [f.division_id]))) f.division_id = null;

  let id = payload.id ? String(payload.id) : null;
  if (id) {
    const existing = await db.single('SELECT * FROM mdt_users WHERE id = ?', [id]);
    if (!existing) return { ok: false, error: 'Compte introuvable.' };
    if (id === p.identifier && (!f.is_admin || !f.active)) return { ok: false, error: 'Vous ne pouvez pas retirer vos propres droits d’administrateur.' };
    const attrs = {};
    if (email && email !== (existing.email || '')) attrs.email = email;
    if (password) {
      if (password.length < 6) return { ok: false, error: 'Mot de passe : 6 caractères minimum.' };
      attrs.password = password;
    }
    if (Object.keys(attrs).length) {
      const r = await supa.adminUpdateUser(id, Object.assign({ email_confirm: true }, attrs));
      if (!r.ok) return { ok: false, error: r.error };
    }
    await db.update(`UPDATE mdt_users SET email = ?, firstname = ?, lastname = ?, matricule = ?, phone = ?, job = ?, grade_id = ?, division_id = ?,
      is_admin = ?, active = ? WHERE id = ?`, [email || existing.email, f.firstname, f.lastname, f.matricule, f.phone, f.job, f.grade_id, f.division_id, f.is_admin, f.active, id]);
    await MDT.log(p, 'admin_user_edit', `${f.firstname} ${f.lastname}`);
  } else {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: 'Adresse e-mail invalide.' };
    if (password.length < 6) return { ok: false, error: 'Mot de passe : 6 caractères minimum.' };
    const r = await supa.adminCreateUser(email, password);
    if (!r.ok) return { ok: false, error: r.error };
    id = r.id;
    await db.update(`INSERT INTO mdt_users (id, email, firstname, lastname, matricule, phone, job, grade_id, division_id, is_admin, active, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email, firstname = EXCLUDED.firstname, lastname = EXCLUDED.lastname, matricule = EXCLUDED.matricule,
        phone = EXCLUDED.phone, job = EXCLUDED.job, grade_id = EXCLUDED.grade_id, division_id = EXCLUDED.division_id, is_admin = EXCLUDED.is_admin, active = EXCLUDED.active`, [
      id, email, f.firstname, f.lastname, f.matricule, f.phone, f.job, f.grade_id, f.division_id, f.is_admin, f.active, MDT.now()]);
    await MDT.log(p, 'admin_user_create', `${f.firstname} ${f.lastname} <${email}>`);
  }
  return { ok: true, id };
});

MDT.register('admin:userDelete', async (ctx, payload) => {
  const [p, err] = MDT.require(ctx, 'admin');
  if (!p) return { ok: false, error: err };
  const id = String(payload.id || '');
  if (!id || id === p.identifier) return { ok: false, error: 'Vous ne pouvez pas supprimer votre propre compte.' };
  const row = await db.single('SELECT firstname, lastname FROM mdt_users WHERE id = ?', [id]);
  const okAuth = await supa.adminDeleteUser(id);
  await db.update('DELETE FROM mdt_users WHERE id = ?', [id]);
  await MDT.log(p, 'admin_user_delete', row ? MDT.fullName(row) : id);
  return okAuth ? { ok: true } : { ok: true, warning: 'Compte retiré du MDT (l’utilisateur Supabase n’a pas pu être supprimé).' };
});

// ------------------------------ Services ------------------------------
MDT.register('admin:serviceSave', async (ctx, payload) => {
  const [p, err] = MDT.require(ctx, 'admin');
  if (!p) return { ok: false, error: err };
  const job = MDT.text(payload.job, 40).toLowerCase().replace(/[^a-z0-9_-]/g, '');
  const label = MDT.text(payload.label, 80);
  const kind = KINDS[payload.kind] ? payload.kind : 'police';
  if (job.length < 2 || label.length < 2) return { ok: false, error: 'Identifiant et nom requis.' };
  const original = payload.original ? MDT.text(payload.original, 40) : null;
  if (original && original !== job) {
    if (await db.scalar('SELECT 1 FROM mdt_services WHERE job = ?', [job])) return { ok: false, error: 'Cet identifiant existe déjà.' };
    await db.update('UPDATE mdt_services SET job = ?, label = ?, kind = ?, sort = ? WHERE job = ?', [job, label, kind, MDT.int(payload.sort, 0, 999, 0), original]);
    await db.update('UPDATE mdt_divisions SET job = ? WHERE job = ?', [job, original]);
  } else {
    await db.update(`INSERT INTO mdt_services (job, label, kind, sort) VALUES (?, ?, ?, ?)
      ON CONFLICT (job) DO UPDATE SET label = EXCLUDED.label, kind = EXCLUDED.kind, sort = EXCLUDED.sort`, [job, label, kind, MDT.int(payload.sort, 0, 999, 0)]);
  }
  await MDT.log(p, 'admin_service', label);
  return { ok: true };
});

MDT.register('admin:serviceDelete', async (ctx, payload) => {
  const [p, err] = MDT.require(ctx, 'admin');
  if (!p) return { ok: false, error: err };
  const job = MDT.text(payload.job, 40);
  const used = Number(await db.scalar('SELECT COUNT(*) FROM mdt_users WHERE job = ?', [job])) || 0;
  if (used) return { ok: false, error: `${used} compte(s) utilisent ce service.` };
  await db.update('DELETE FROM mdt_services WHERE job = ?', [job]);
  await MDT.log(p, 'admin_service_delete', job);
  return { ok: true };
});

// ------------------------------ Grades ------------------------------
MDT.register('admin:gradeSave', async (ctx, payload) => {
  const [p, err] = MDT.require(ctx, 'admin');
  if (!p) return { ok: false, error: err };
  const name = MDT.text(payload.name, 60);
  const role = ROLES.includes(payload.role) ? payload.role : null;
  if (name.length < 2 || !role) return { ok: false, error: 'Nom et rôle requis.' };
  const known = new Set(Perms.map((x) => x.key));
  const perms = (Array.isArray(payload.perms) ? payload.perms : []).map(String).filter((k) => known.has(k));
  const level = MDT.int(payload.level, 0, 100, 0);
  const sort = MDT.int(payload.sort, 0, 999, 0);
  const id = MDT.num(payload.id);
  if (id) await db.update('UPDATE mdt_grades SET name = ?, role = ?, level = ?, perms = ?, sort = ? WHERE id = ?', [name, role, level, perms, sort, id]);
  else await db.insert('INSERT INTO mdt_grades (name, role, level, perms, sort) VALUES (?, ?, ?, ?, ?)', [name, role, level, perms, sort]);
  await MDT.log(p, 'admin_grade', name);
  return { ok: true };
});

MDT.register('admin:gradeDelete', async (ctx, payload) => {
  const [p, err] = MDT.require(ctx, 'admin');
  if (!p) return { ok: false, error: err };
  const id = MDT.num(payload.id);
  const used = Number(await db.scalar('SELECT COUNT(*) FROM mdt_users WHERE grade_id = ?', [id])) || 0;
  if (used) return { ok: false, error: `${used} compte(s) ont ce grade.` };
  await db.update('DELETE FROM mdt_grades WHERE id = ?', [id]);
  await MDT.log(p, 'admin_grade_delete', String(id));
  return { ok: true };
});

// ------------------------------ Pôles ------------------------------
MDT.register('admin:divisionSave', async (ctx, payload) => {
  const [p, err] = MDT.require(ctx, 'admin');
  if (!p) return { ok: false, error: err };
  const name = MDT.text(payload.name, 80);
  if (name.length < 2) return { ok: false, error: 'Nom requis.' };
  const job = MDT.text(payload.job, 40) || null;
  const leader = payload.leaderId ? String(payload.leaderId) : null;
  const values = [job, name, MDT.text(payload.description, 400), leader, MDT.text(payload.radio, 20) || null];
  const id = MDT.num(payload.id);
  if (id) await db.update('UPDATE mdt_divisions SET job = ?, name = ?, description = ?, leader_id = ?, radio_freq = ? WHERE id = ?', [...values, id]);
  else await db.insert('INSERT INTO mdt_divisions (job, name, description, leader_id, radio_freq) VALUES (?, ?, ?, ?, ?)', values);
  await MDT.log(p, 'admin_division', name);
  return { ok: true };
});

MDT.register('admin:divisionDelete', async (ctx, payload) => {
  const [p, err] = MDT.require(ctx, 'admin');
  if (!p) return { ok: false, error: err };
  const id = MDT.num(payload.id);
  await db.update('UPDATE mdt_users SET division_id = NULL WHERE division_id = ?', [id]);
  await db.update('DELETE FROM mdt_divisions WHERE id = ?', [id]);
  await MDT.log(p, 'admin_division_delete', String(id));
  return { ok: true };
});

// ------------------------------ Journal ------------------------------
MDT.register('admin:logs', async (ctx, payload) => {
  const [p, err] = MDT.require(ctx, 'admin');
  if (!p) return { ok: false, error: err };
  const page = MDT.int(payload.page, 0, 100000, 0);
  const size = 50;
  const q = MDT.text(payload.query, 60);
  let where = '';
  const params = [];
  if (q.length >= 2) { where = ' WHERE actor_name ILIKE ? OR action ILIKE ? OR details ILIKE ?'; params.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  const total = Number(await db.scalar(`SELECT COUNT(*) FROM mdt_logs${where}`, params)) || 0;
  const items = await db.query(`SELECT id, actor_name, action, details, created_at FROM mdt_logs${where} ORDER BY id DESC LIMIT ? OFFSET ?`, [...params, size, page * size]);
  return { ok: true, items, total, page, size };
});
