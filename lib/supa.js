// =====================================================================
// Supabase : authentification (GoTrue) et stockage (Storage) via l'API REST.
// La clé « service_role » ne quitte jamais le serveur.
// =====================================================================
'use strict';

const env = (...names) => {
  for (const n of names) if (process.env[n]) return process.env[n];
  return '';
};
const baseUrl = () => env('SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL').replace(/\/+$/, '');
const anonKey = () => env('SUPABASE_ANON_KEY', 'NEXT_PUBLIC_SUPABASE_ANON_KEY');
const serviceKey = () => env('SUPABASE_SERVICE_ROLE_KEY');
const bucket = () => env('SUPABASE_BUCKET') || 'mdt-files';

async function call(path, { method = 'GET', body, key, token } = {}) {
  // Les nouvelles clés Supabase (sb_publishable_ / sb_secret_) ne sont pas des JWT : seulement dans « apikey »
  const headers = { apikey: key };
  if (token) headers.Authorization = `Bearer ${token}`;
  else if (String(key).startsWith('eyJ')) headers.Authorization = `Bearer ${key}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(baseUrl() + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  let data = null;
  try { data = await res.json(); } catch (e) { data = null; }
  return { status: res.status, ok: res.ok, data };
}

// ------------------------------ Auth ------------------------------
function session(d) {
  return { access_token: d.access_token, refresh_token: d.refresh_token, expires_at: d.expires_at || Math.floor(Date.now() / 1000) + (d.expires_in || 3600) };
}

async function login(email, password) {
  const r = await call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password }, key: anonKey() });
  return r.ok && r.data && r.data.access_token ? session(r.data) : null;
}

async function refresh(refreshToken) {
  const r = await call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: refreshToken }, key: anonKey() });
  return r.ok && r.data && r.data.access_token ? session(r.data) : null;
}

// Vérification du jeton : mise en cache 60 s (par instance serveur)
const TokenCache = new Map();
async function getUser(token) {
  const now = Date.now();
  const hit = TokenCache.get(token);
  if (hit && hit.until > now) return hit.user;
  const r = await call('/auth/v1/user', { key: anonKey(), token });
  const user = r.ok && r.data && r.data.id ? { id: r.data.id, email: (r.data.email || '').toLowerCase() } : null;
  if (TokenCache.size > 500) TokenCache.clear();
  if (user) TokenCache.set(token, { user, until: now + 60000 });
  return user;
}

async function adminCreateUser(email, password) {
  const r = await call('/auth/v1/admin/users', { method: 'POST', body: { email, password, email_confirm: true }, key: serviceKey() });
  if (r.ok && r.data && r.data.id) return { ok: true, id: r.data.id };
  return { ok: false, error: (r.data && (r.data.msg || r.data.message || r.data.error_description || r.data.error)) || 'Création du compte impossible.' };
}

async function adminUpdateUser(id, attrs) {
  const r = await call(`/auth/v1/admin/users/${encodeURIComponent(id)}`, { method: 'PUT', body: attrs, key: serviceKey() });
  if (r.ok) return { ok: true };
  return { ok: false, error: (r.data && (r.data.msg || r.data.message || r.data.error)) || 'Mise à jour du compte impossible.' };
}

async function adminDeleteUser(id) {
  const r = await call(`/auth/v1/admin/users/${encodeURIComponent(id)}`, { method: 'DELETE', key: serviceKey() });
  return r.ok;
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

module.exports = { login, refresh, getUser, adminCreateUser, adminUpdateUser, adminDeleteUser, signUpload, signRead, anonKey };
