// =====================================================================
// Connexion (Supabase Auth). auth:login / auth:refresh ne demandent pas
// de session ; auth:password change le mot de passe du compte connecté.
// =====================================================================
'use strict';

const MDT = require('../core');
const supa = require('../supa');

const LoginTries = new Map();

const Public = {
  'auth:login': async (payload, ip) => {
    const email = MDT.text(payload.email, 120).toLowerCase();
    const password = String(payload.password || '');
    if (!email || !password) return { ok: false, error: 'E-mail et mot de passe requis.' };
    const key = `${ip}|${email}`;
    const now = Date.now();
    const t = LoginTries.get(key) || { n: 0, at: now };
    if (now - t.at > 10 * 60000) { t.n = 0; t.at = now; }
    if (t.n >= 8) return { ok: false, error: 'Trop de tentatives, réessayez dans quelques minutes.' };
    const session = await supa.login(email, password);
    if (!session) {
      t.n += 1;
      if (LoginTries.size > 5000) LoginTries.clear();
      LoginTries.set(key, t);
      return { ok: false, error: 'Identifiants invalides.' };
    }
    LoginTries.delete(key);
    return { ok: true, session };
  },
  'auth:refresh': async (payload) => {
    const token = String(payload.refresh_token || '');
    if (!token) return { ok: false, error: 'Session expirée.' };
    const session = await supa.refresh(token);
    return session ? { ok: true, session } : { ok: false, error: 'Session expirée.' };
  },
};

MDT.register('auth:password', async (ctx, payload) => {
  const password = String(payload.password || '');
  if (password.length < 6) return { ok: false, error: 'Mot de passe : 6 caractères minimum.' };
  if (!MDT.rateLimit(ctx.user.id, 'password', 5000)) return { ok: false, error: 'Patientez.' };
  const r = await supa.adminUpdateUser(ctx.user.id, { password });
  return r.ok ? { ok: true } : { ok: false, error: r.error };
});

module.exports = Public;
