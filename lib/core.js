// =====================================================================
// Noyau serveur : profils / droits, utilitaires (port de server/core.lua).
// Les comptes, services et grades remplacent ESX / lxo_police / lxo_government.
// =====================================================================
'use strict';

const db = require('./db');
const { Config, PermIndex, RoleBase } = require('./config');

const MDT = {};
const Handlers = {};

MDT.register = (name, fn) => { Handlers[name] = fn; };
MDT.handlers = Handlers;
MDT.now = () => Math.floor(Date.now() / 1000);

// ------------------------------ Utilitaires ------------------------------
MDT.trim = (v) => String(v ?? '').trim();

// Texte simple : sans balises, longueur bornée
MDT.text = (v, max) => {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') return '';
  return MDT.trim(v).replace(/[<>]/g, '').slice(0, max || 200);
};

MDT.num = (v) => {
  if (v === null || v === undefined || v === '' || typeof v === 'boolean') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

MDT.int = (v, min, max, def) => {
  let n = MDT.num(v);
  if (n === null) return def;
  n = Math.floor(n);
  if (min !== null && min !== undefined && n < min) n = min;
  if (max !== null && max !== undefined && n > max) n = max;
  return n;
};

// Texte riche (HTML de l'éditeur) : balises dangereuses retirées ; le navigateur filtre en plus à l'affichage
MDT.html = (v) => {
  let s = String(v ?? '').slice(0, Config.MaxContentLength || 60000);
  s = s.replace(/<\s*\/?\s*(script|iframe|object|embed|style|link|meta|base|form)[^>]*>/gi, '');
  s = s.replace(/[\s/]+on[a-z]+\s*=\s*"[^"]*"/gi, ' ');
  s = s.replace(/[\s/]+on[a-z]+\s*=\s*'[^']*'/gi, ' ');
  s = s.replace(/[\s/]+on[a-z]+\s*=\s*[^\s>]+/gi, ' ');
  s = s.replace(/javascript\s*:/gi, '');
  return s;
};

MDT.decode = (v, def) => {
  if (v && typeof v === 'object') return v;
  if (typeof v !== 'string' || v === '') return def;
  try { const r = JSON.parse(v); return r === null || r === undefined ? def : r; } catch (e) { return def; }
};

// Anti-spam (par instance serveur)
const Rate = new Map();
MDT.rateLimit = (uid, key, ms) => {
  const k = `${uid}|${key}`;
  const now = Date.now();
  const last = Rate.get(k);
  if (last && now - last < ms) return false;
  if (Rate.size > 5000) Rate.clear();
  Rate.set(k, now);
  return true;
};

MDT.log = async (p, action, details) => {
  try {
    await db.insert('INSERT INTO mdt_logs (actor_identifier, actor_name, action, details, created_at) VALUES (?, ?, ?, ?, ?)', [
      p ? p.identifier : 'system', p ? p.name : 'Système', action, details ? String(details).slice(0, 500) : null, MDT.now(),
    ]);
  } catch (e) { console.error('[mdt] log', e.message); }
};

MDT.fullName = (row) => (row ? MDT.trim(`${row.firstname || ''} ${row.lastname || ''}`) || 'Inconnu' : 'Inconnu');

// ------------------------------ Profils ------------------------------
function capsFor(role, perms, isAdmin) {
  const caps = {};
  const grant = (list) => list.forEach((c) => { caps[c] = true; });
  if (role && RoleBase[role]) grant(RoleBase[role]);
  if (role === 'doj' && Config.Government.dojCanApproveWarrants) grant(['warrants.approve']);
  (perms || []).forEach((key) => { if (PermIndex[key]) grant(PermIndex[key].caps); });
  if (isAdmin) { caps.admin = true; caps.home = true; }
  return caps;
}
MDT.capsFor = capsFor;

const USER_SQL = `SELECT u.*, g.name AS grade_name, g.role, g.level, g.perms, s.label AS service_label, s.kind AS service_kind,
  d.name AS division_name
  FROM mdt_users u LEFT JOIN mdt_grades g ON g.id = u.grade_id LEFT JOIN mdt_services s ON s.job = u.job
  LEFT JOIN mdt_divisions d ON d.id = u.division_id`;
MDT.USER_SQL = USER_SQL;

function adminEmails() {
  return String(process.env.MDT_ADMIN_EMAILS || '').split(/[,;\s]+/).map((e) => e.trim().toLowerCase()).filter(Boolean);
}

// Premier administrateur : créé automatiquement à sa première connexion (MDT_ADMIN_EMAILS)
async function ensureAdminRow(user) {
  if (!user.email || !adminEmails().includes(user.email)) return null;
  const grade = await db.single("SELECT id FROM mdt_grades WHERE role = 'police' ORDER BY level DESC, id LIMIT 1");
  const service = await db.single("SELECT job FROM mdt_services WHERE kind = 'police' ORDER BY sort, job LIMIT 1");
  const local = user.email.split('@')[0];
  await db.update(`INSERT INTO mdt_users (id, email, firstname, lastname, job, grade_id, is_admin, active, created_at)
    VALUES (?, ?, ?, ?, ?, ?, true, true, ?) ON CONFLICT (id) DO NOTHING`, [
    user.id, user.email, local.slice(0, 60), '', service ? service.job : null, grade ? grade.id : null, MDT.now(),
  ]);
  return db.single(`${USER_SQL} WHERE u.id = ?`, [user.id]);
}

function profileFromRow(row) {
  const role = row.grade_id && row.role ? row.role : null;
  const caps = capsFor(role, row.perms, row.is_admin);
  const roles = {};
  if (role) roles[role] = true;
  const name = MDT.fullName(row);
  const profile = {
    identifier: row.id, email: row.email, name,
    job: row.job || '', jobLabel: row.service_label || row.grade_name || '', grade: Number(row.level) || 0, gradeLabel: row.grade_name || '',
    roles, caps, matricule: row.matricule || null, station: row.job || null, isAdmin: row.is_admin === true,
    division: row.division_name || null,
  };
  if (role === 'ext') profile.extLabel = row.service_label || row.grade_name || 'Externe';
  profile.hasAccess = row.active !== false && (role !== null || profile.isAdmin);
  if (row.active === false) profile.denied = 'Votre compte est désactivé.';
  else if (!profile.hasAccess) profile.denied = 'Aucun grade attribué à votre compte : demandez à un administrateur.';
  profile.primaryRole = role;
  profile.signature = profile.matricule ? `${profile.matricule} | ${name}` : name;
  return profile;
}
MDT.profileFromRow = profileFromRow;

MDT.buildProfile = async (user) => {
  let row = await db.single(`${USER_SQL} WHERE u.id = ?`, [user.id]);
  if (!row) row = await ensureAdminRow(user);
  if (!row) return { identifier: user.id, name: user.email, hasAccess: false, roles: {}, caps: {}, denied: 'Votre compte n’est pas encore configuré dans le MDT : demandez à un administrateur.' };
  if (!row.last_seen || MDT.now() - Number(row.last_seen) > 60) {
    db.update('UPDATE mdt_users SET last_seen = ?, email = COALESCE(email, ?) WHERE id = ?', [MDT.now(), user.email, user.id]).catch(() => {});
  }
  return profileFromRow(row);
};

MDT.can = (p, cap) => !!(p && p.caps && p.caps[cap] === true);

// [profil, erreur]
MDT.profile = (ctx) => {
  const p = ctx.raw;
  if (!p) return [null, 'Compte introuvable.'];
  if (!p.hasAccess) return [null, p.denied || 'Accès au MDT refusé.'];
  return [p, null];
};
MDT.require = (ctx, cap) => {
  const [p, err] = MDT.profile(ctx);
  if (!p) return [null, err];
  if (cap && !MDT.can(p, cap)) return [null, 'Accès refusé.'];
  return [p, null];
};

// ------------------------------ Personnes ------------------------------
// Tous les comptes actifs avec leurs droits calculés (agents, avocats, invités…)
MDT.people = async () => {
  const rows = await db.query(`${USER_SQL} WHERE u.active = true ORDER BY u.lastname, u.firstname`);
  return rows.map((r) => {
    const p = profileFromRow(r);
    p.online = r.last_seen && MDT.now() - Number(r.last_seen) < 300;
    p.phone = r.phone;
    p.gradeLevel = Number(r.level) || 0;
    p.divisionId = r.division_id;
    return p;
  });
};

// Personnes ajoutables : invités / avocats / agents
MDT.personMatches = (person, kind) => {
  if (!person.hasAccess) return false;
  if (kind === 'lawyer') return MDT.can(person, 'lawyer');
  if (kind === 'officer') return person.roles.police === true;
  return MDT.can(person, 'invitable');
};

MDT.personLabel = (person) => person.extLabel || person.jobLabel || person.gradeLabel || '';

MDT.stations = async () => db.query("SELECT job, label FROM mdt_services WHERE kind = 'police' ORDER BY sort, label");

MDT.notify = async (identifier, message) => {
  if (!identifier) return;
  try {
    await db.insert('INSERT INTO mdt_notifications (identifier, message, created_at) VALUES (?, ?, ?)', [String(identifier), String(message).slice(0, 300), MDT.now()]);
  } catch (e) { console.error('[mdt] notify', e.message); }
};

module.exports = MDT;
