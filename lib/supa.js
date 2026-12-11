// =====================================================================
// Supabase : stockage des fichiers (Storage) via l'API REST.
// Les comptes ne passent pas par Supabase Auth (voir lib/accounts.js).
// La clé « service_role » ne quitte jamais le serveur.
// =====================================================================
'use strict';

// Cherche la variable exacte, sinon la même avec un préfixe (intégration Vercel ↔ Supabase)
const env = (...names) => {
  for (const n of names) if (process.env[n]) return process.env[n];
  for (const n of names) {
    const k = Object.keys(process.env).find((x) => x.endsWith(`_${n}`) && process.env[x]);
    if (k) return process.env[k];
  }
  return '';
};
const baseUrl = () => env('SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL').replace(/\/+$/, '');
// Clé publique du projet (publishable) : pas secrète, peut rester dans le code. Une variable d'environnement la remplace.
const PUBLISHABLE_KEY = 'sb_publishable_v9d0lavR3oX8qpNddJKwwA_jdn8uyw2';
const anonKey = () => env('SUPABASE_ANON_KEY', 'NEXT_PUBLIC_SUPABASE_ANON_KEY') || PUBLISHABLE_KEY;
const serviceKey = () => env('SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_SECRET_KEY');
const bucket = () => env('SUPABASE_BUCKET') || 'mdt-files';

async function call(path, { method = 'GET', body, key } = {}) {
  // Les nouvelles clés Supabase (sb_publishable_ / sb_secret_) ne sont pas des JWT : seulement dans « apikey »
  const headers = { apikey: key };
  if (String(key).startsWith('eyJ')) headers.Authorization = `Bearer ${key}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(baseUrl() + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  let data = null;
  try { data = await res.json(); } catch (e) { data = null; }
  return { status: res.status, ok: res.ok, data };
}

// ------------------------------ Storage ------------------------------
// URL d'envoi signée : le navigateur envoie le fichier directement à Supabase (pas de limite Vercel)
async function signUpload(path) {
  const r = await call(`/storage/v1/object/upload/sign/${bucket()}/${path}`, { method: 'POST', body: {}, key: serviceKey() });
  if (!r.ok || !r.data || !r.data.url) return null;
  return `${baseUrl()}/storage/v1${r.data.url}`;
}

// Liens de lecture signés (plusieurs fichiers d'un coup)
async function signRead(paths, expiresIn) {
  if (!paths.length) return {};
  const r = await call(`/storage/v1/object/sign/${bucket()}`, { method: 'POST', body: { expiresIn, paths }, key: serviceKey() });
  const out = {};
  if (r.ok && Array.isArray(r.data)) {
    r.data.forEach((it) => { if (it && it.path && it.signedURL) out[it.path] = `${baseUrl()}/storage/v1${it.signedURL}`; });
  }
  return out;
}

module.exports = { signUpload, signRead, anonKey };
