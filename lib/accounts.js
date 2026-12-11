// =====================================================================
// Comptes du MDT : stockés uniquement dans la base (mdt_users), sans
// Supabase Auth. Connexion par numéro de téléphone RP + mot de passe.
// Sessions : jeton aléatoire dans mdt_sessions.
// =====================================================================
'use strict';

const crypto = require('crypto');
const db = require('./db');

const SESSION_TTL = 30 * 24 * 3600; // 30 jours, prolongée à chaque rafraîchissement
const now = () => Math.floor(Date.now() / 1000);

// Numéro RP normalisé : on ne garde que chiffres et lettres (« 555-0123 » = « 555 0123 » = « 5550123 »)
const normPhone = (v) => String(v || '').replace(/[^0-9a-zA-Z]/g, '').toLowerCase().slice(0, 20);
const PHONE_SQL = "lower(regexp_replace(coalesce(phone, ''), '[^0-9a-zA-Z]', '', 'g'))";

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 32).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

function checkPassword(password, stored) {
  const parts = String(stored || '').split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const expected = Buffer.from(parts[2], 'hex');
  const got = crypto.scryptSync(String(password), parts[1], expected.length);
  return got.length === expected.length && crypto.timingSafeEqual(got, expected);
}

async function findByPhone(phone) {
  const n = normPhone(phone);
  if (!n) return null;
  return db.single(`SELECT id, password_hash, active FROM mdt_users WHERE ${PHONE_SQL} = ? LIMIT 1`, [n]);
}

// Un autre compte utilise-t-il déjà ce numéro ?
async function phoneTaken(phone, exceptId) {
  const n = normPhone(phone);
  if (!n) return false;
  const row = await db.single(`SELECT id FROM mdt_users WHERE ${PHONE_SQL} = ? ${exceptId ? 'AND id <> ?' : ''} LIMIT 1`,
    exceptId ? [n, exceptId] : [n]);
  return !!row;
}

async function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const expires = now() + SESSION_TTL;
  await db.update('INSERT INTO mdt_sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)', [token, userId, expires, now()]);
  db.update('DELETE FROM mdt_sessions WHERE expires_at < ?', [now()]).catch(() => {});
  return { access_token: token, refresh_token: token, expires_at: expires };
}

async function refreshSession(token) {
  const t = String(token || '');
  if (!t) return null;
  const expires = now() + SESSION_TTL;
  const row = await db.single('UPDATE mdt_sessions SET expires_at = ? WHERE token = ? AND expires_at > ? RETURNING user_id', [expires, t, now()]);
  return row ? { access_token: t, refresh_token: t, expires_at: expires } : null;
}

// Jeton -> utilisateur (cache 60 s par instance serveur)
const Cache = new Map();
async function userFromToken(token) {
  const t = String(token || '');
  if (!t) return null;
  const hit = Cache.get(t);
  if (hit && hit.until > Date.now()) return hit.user;
  const row = await db.single('SELECT user_id FROM mdt_sessions WHERE token = ? AND expires_at > ?', [t, now()]);
  const user = row ? { id: row.user_id } : null;
  if (Cache.size > 500) Cache.clear();
  if (user) Cache.set(t, { user, until: Date.now() + 60000 });
  return user;
}

async function dropSessions(userId, exceptToken) {
  for (const [k, v] of Cache) if (v.user && v.user.id === userId && k !== exceptToken) Cache.delete(k);
  await db.update(`DELETE FROM mdt_sessions WHERE user_id = ? ${exceptToken ? 'AND token <> ?' : ''}`,
    exceptToken ? [userId, exceptToken] : [userId]);
}

async function logout(token) {
  Cache.delete(String(token || ''));
  await db.update('DELETE FROM mdt_sessions WHERE token = ?', [String(token || '')]);
}

module.exports = { normPhone, hashPassword, checkPassword, findByPhone, phoneTaken, createSession, refreshSession, userFromToken, dropSessions, logout };
