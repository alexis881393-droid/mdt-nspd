// =====================================================================
// Images / PDF : le navigateur compresse l'image, demande une URL d'envoi
// signée, puis envoie le fichier directement à Supabase Storage (bucket
// privé). L'affichage passe par des liens signés, rafraîchis avant expiration.
// =====================================================================
'use strict';

const crypto = require('crypto');
const db = require('../db');
const MDT = require('../core');
const supa = require('../supa');
const { Config } = require('../config');

const IMAGE_MIMES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };

MDT.register('upload:sign', async (ctx, payload) => {
  const [p, err] = MDT.profile(ctx);
  if (!p) return { ok: false, error: err };
  const recent = Number(await db.scalar('SELECT COUNT(*) FROM mdt_images WHERE uploader = ? AND created_at > ?', [p.identifier, MDT.now() - 60])) || 0;
  if (recent >= (Config.Images.maxPerMinute || 20)) return { ok: false, error: 'Trop d’envois, patientez.' };
  const isPdf = payload.kind === 'pdf';
  const size = MDT.int(payload.size, 0, null, 0);
  let mime;
  let ext;
  if (isPdf) {
    mime = 'application/pdf';
    ext = 'pdf';
    if (size > Math.floor((Config.Images.maxPdfBytes || 7000000) * 0.75)) return { ok: false, error: 'PDF trop lourd (5 Mo max).' };
  } else {
    mime = IMAGE_MIMES[payload.mime] ? payload.mime : 'image/jpeg';
    ext = IMAGE_MIMES[mime];
    if (size > (Config.Images.maxBytes || 1500000)) return { ok: false, error: 'Image trop lourde.' };
  }
  if (size <= 0) return { ok: false, error: 'Fichier vide.' };
  const path = `${p.identifier}/${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
  const uploadUrl = await supa.signUpload(path);
  if (!uploadUrl) return { ok: false, error: 'Stockage indisponible (vérifiez le bucket « mdt-files » dans Supabase).' };
  const id = await db.insert('INSERT INTO mdt_images (path, mime, size, uploader, created_at) VALUES (?, ?, ?, ?, ?)', [path, mime, size, p.identifier, MDT.now()]);
  return { ok: true, id, uploadUrl, apikey: supa.anonKey(), mime };
});

// Liens d'affichage (signés, rafraîchis si expirés) : { [id] = url }
MDT.imageUrls = async (ids) => {
  const wanted = [];
  (Array.isArray(ids) ? ids : []).forEach((v) => {
    const id = MDT.num(v);
    if (id && wanted.length < 60 && !wanted.includes(Math.floor(id))) wanted.push(Math.floor(id));
  });
  const out = {};
  if (!wanted.length) return out;
  const rows = await db.query('SELECT id, path, url, expires_at FROM mdt_images WHERE id = ANY(?)', [wanted]);
  const now = MDT.now();
  const toSign = [];
  rows.forEach((row) => {
    if (row.url && row.expires_at && Number(row.expires_at) - 600 > now) out[String(row.id)] = row.url;
    else toSign.push(row);
  });
  if (toSign.length) {
    const ttl = Config.Images.signedUrlSeconds || 86400;
    const signed = await supa.signRead(toSign.map((r) => r.path), ttl);
    for (const row of toSign) {
      const url = signed[row.path];
      if (!url) continue;
      out[String(row.id)] = url;
      await db.update('UPDATE mdt_images SET url = ?, expires_at = ? WHERE id = ?', [url, now + ttl, row.id]);
    }
  }
  return out;
};

MDT.register('images:urls', async (ctx, payload) => {
  const [p, err] = MDT.profile(ctx);
  if (!p) return { ok: false, error: err };
  return { ok: true, urls: await MDT.imageUrls(payload.ids) };
});
