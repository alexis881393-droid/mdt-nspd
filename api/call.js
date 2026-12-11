// =====================================================================
// Point d'entrée unique de l'API (fonction Vercel) : POST /api/call
//   { name, payload }  +  en-tête Authorization: Bearer <jeton de session MDT>
// Équivalent de l'événement lxo_mdt:req du MDT FiveM.
// =====================================================================
'use strict';

const MDT = require('../lib/core');
const db = require('../lib/db');
const acc = require('../lib/accounts');
const Public = require('../lib/handlers/auth');
require('../lib/handlers/records');
require('../lib/handlers/citizens');
require('../lib/handlers/penal');
require('../lib/handlers/home');
require('../lib/handlers/evidence');
require('../lib/handlers/images');
require('../lib/handlers/printdoc');
require('../lib/handlers/admin');

const WRITE = /:(save|delete|status|addNote|flag|member|close|tags|add|userSave|userDelete|serviceSave|serviceDelete|gradeSave|gradeDelete|divisionSave|divisionDelete|password)/;
const Burst = new Map();

function tooMany(uid, name) {
  const second = Math.floor(Date.now() / 1000);
  let b = Burst.get(uid);
  if (!b || b.s !== second) { b = { s: second, n: 0 }; Burst.set(uid, b); }
  b.n += 1;
  if (Burst.size > 5000) Burst.clear();
  return b.n > 40 || (WRITE.test(name) && !MDT.rateLimit(uid, `req:${name}`, 300));
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.status(405).json({ ok: false, error: 'Méthode non autorisée.' }); return; }
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  body = body && typeof body === 'object' ? body : {};
  const name = String(body.name || '');
  const payload = body.payload && typeof body.payload === 'object' && !Array.isArray(body.payload) ? body.payload : {};

  try {
    if (Public[name]) {
      const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'local';
      res.status(200).json(await Public[name](payload, ip));
      return;
    }
    const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    const user = token ? await acc.userFromToken(token) : null;
    if (!user) { res.status(401).json({ ok: false, auth: false, error: 'Session expirée, reconnectez-vous.' }); return; }
    const handler = MDT.handlers[name];
    if (!handler) { res.status(200).json({ ok: false, error: 'Action inconnue.' }); return; }
    if (tooMany(user.id, name)) { res.status(200).json({ ok: false, error: 'Patientez.' }); return; }
    const ctx = { user, token, raw: await MDT.buildProfile(user) };
    const result = await handler(ctx, payload);
    res.status(200).json(result || { ok: false });
  } catch (e) {
    console.error(`[mdt] ${name} :`, e);
    res.status(200).json({ ok: false, error: db.describeError(e) || 'Erreur serveur.' });
  }
};
