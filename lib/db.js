// =====================================================================
// Accès Postgres (Supabase) — requêtes paramétrées avec « ? » comme
// dans le MDT FiveM (converties en $1, $2… pour Postgres).
// =====================================================================
'use strict';

const { Pool, types } = require('pg');

types.setTypeParser(20, (v) => (v === null ? null : parseInt(v, 10)));      // bigint / count(*)
types.setTypeParser(1700, (v) => (v === null ? null : parseFloat(v)));      // numeric

let pool = null;

// Nom de la variable qui contient la chaîne de connexion. L'intégration Vercel ↔ Supabase crée
// POSTGRES_URL (parfois avec un préfixe, ex. MDT_POSTGRES_URL) : on la retrouve toute seule.
function urlVarName() {
  for (const n of ['SUPABASE_DB_URL', 'POSTGRES_URL', 'DATABASE_URL']) if (process.env[n]) return n;
  return Object.keys(process.env).find((n) => /POSTGRES_URL$/.test(n) && process.env[n]) || null;
}

function connectionString() {
  const name = urlVarName();
  const raw = name ? process.env[name] : '';
  if (!raw) { const e = new Error('no_db_url'); e.code = 'MDT_NO_DB_URL'; throw e; }
  try {
    const u = new URL(raw);
    // sslmode est géré par l'option ssl ci-dessous (certificat Supabase accepté)
    u.searchParams.delete('sslmode');
    u.searchParams.delete('supa');
    return u.toString();
  } catch (e) {
    return raw;
  }
}

function getPool() {
  if (!pool) {
    pool = new Pool({
      connectionString: connectionString(),
      max: Number(process.env.MDT_PG_MAX) || 3,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 10000,
      ssl: process.env.SUPABASE_DB_SSL === 'false' ? false : { rejectUnauthorized: false },
    });
    pool.on('error', (e) => console.error('[mdt] pg pool', e.message));
  }
  return pool;
}

function convert(sql) {
  let i = 0;
  return sql.replace(/\?/g, () => `$${++i}`);
}

async function run(sql, params) {
  return getPool().query(convert(sql), params || []);
}

async function query(sql, params) {
  return (await run(sql, params)).rows;
}

async function single(sql, params) {
  return (await query(sql, params))[0] || null;
}

async function scalar(sql, params) {
  const row = await single(sql, params);
  if (!row) return null;
  return row[Object.keys(row)[0]];
}

async function insert(sql, params) {
  const row = await single(`${sql} RETURNING id`, params);
  return row ? row.id : null;
}

async function update(sql, params) {
  return (await run(sql, params)).rowCount;
}

// Message lisible (sans secret) pour les erreurs de configuration de la base
function describeError(e) {
  const code = e && e.code;
  const msg = String((e && e.message) || '');
  if (code === 'MDT_NO_DB_URL') return 'Base non configurée : aucune variable POSTGRES_URL / SUPABASE_DB_URL sur Vercel (reliez Supabase au projet puis redéployez).';
  if (code === '42P01' || code === '42703') return 'Tables du MDT absentes ou anciennes : exécutez supabase/schema.sql dans Supabase → SQL Editor.';
  if (code === '28P01' || /password authentication failed/i.test(msg)) return 'Connexion à la base refusée : mot de passe incorrect dans la chaîne de connexion.';
  if (code === '3D000') return 'Base de données introuvable : vérifiez la chaîne de connexion.';
  if (/ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ETIMEDOUT|timeout|Tenant or user not found/i.test(`${code} ${msg}`)) return 'Base injoignable : vérifiez la chaîne de connexion (Transaction pooler, port 6543).';
  return null;
}

module.exports = { query, single, scalar, insert, update, describeError, urlVarName };
