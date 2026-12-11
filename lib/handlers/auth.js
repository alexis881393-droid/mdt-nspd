// =====================================================================
// Connexion par numéro de téléphone RP + mot de passe (comptes en base,
// sans Supabase Auth). auth:login / auth:refresh / auth:logout ne demandent
// pas de session ; auth:password change le mot de passe du compte connecté.
// =====================================================================
'use strict';

const db = require('../db');
const MDT = require('../core');
const acc = require('../accounts');

const LoginTries = new Map();

// Aucun compte en base : la première connexion crée l'administrateur
async function createFirstAdmin(phone, password) {
  if (await db.scalar('SELECT 1 FROM mdt_users LIMIT 1')) return null;
  const grade = await db.single("SELECT id FROM mdt_grades WHERE role = 'police' ORDER BY level DESC, id LIMIT 1");
  const service = await db.single("SELECT job FROM mdt_services WHERE kind = 'police' ORDER BY sort, job LIMIT 1");
  const row = await db.single(`INSERT INTO mdt_users (phone, password_hash, firstname, lastname, job, grade_id, is_admin, active, created_at)
    VALUES (?, ?, 'Administrateur', '', ?, ?, true, true, ?) RETURNING id`, [
    MDT.text(phone, 20), acc.hashPassword(password), service ? service.job : null, grade ? grade.id : null, MDT.now(),
  ]);
  return row ? { id: row.id, active: true } : null;
}

const Public = {
  'auth:login': async (payload, ip) => {
    const phone = MDT.text(payload.phone, 20);
    const password = String(payload.password || '');
    if (!acc.normPhone(phone) || !password) return { ok: false, error: 'Numéro de téléphone et mot de passe requis.' };
    const key = `${ip}|${acc.normPhone(phone)}`;
    const now = Date.now();
    const t = LoginTries.get(key) || { n: 0, at: now };
    if (now - t.at > 10 * 60000) { t.n = 0; t.at = now; }
    if (t.n >= 8) return { ok: false, error: 'Trop de tentatives, réessayez dans quelques minutes.' };

    let user = await acc.findByPhone(phone);
    if (user && !acc.checkPassword(password, user.password_hash)) user = null;
    if (!user) {
      if (password.length >= 6) user = await createFirstAdmin(phone, password);
      if (!user) {
        t.n += 1;
        if (LoginTries.size > 5000) LoginTries.clear();
        LoginTries.set(key, t);
        return { ok: false, error: 'Numéro ou mot de passe incorrect.' };
      }
    }
    if (user.active === false) return { ok: false, error: 'Votre compte est désactivé.' };
    LoginTries.delete(key);
    return { ok: true, session: await acc.createSession(user.id) };
  },
  'auth:refresh': async (payload) => {
    const session = await acc.refreshSession(payload.refresh_token);
    return session ? { ok: true, session } : { ok: false, error: 'Session expirée.' };
  },
  'auth:logout': async (payload) => {
    if (payload.token) await acc.logout(payload.token);
    return { ok: true };
  },
};

MDT.register('auth:password', async (ctx, payload) => {
  const password = String(payload.password || '');
  if (password.length < 6) return { ok: false, error: 'Mot de passe : 6 caractères minimum.' };
  if (!MDT.rateLimit(ctx.user.id, 'password', 5000)) return { ok: false, error: 'Patientez.' };
  await db.update('UPDATE mdt_users SET password_hash = ? WHERE id = ?', [acc.hashPassword(password), ctx.user.id]);
  await acc.dropSessions(ctx.user.id, ctx.token);
  return { ok: true };
});

module.exports = Public;
