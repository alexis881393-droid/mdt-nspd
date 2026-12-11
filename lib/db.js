// =====================================================================
// Accès Postgres (Supabase) — requêtes paramétrées avec « ? » comme
// dans le MDT FiveM (converties en $1, $2… pour Postgres).
// =====================================================================
'use strict';

const { Pool, types } = require('pg');

types.setTypeParser(20, (v) => (v === null ? null : parseInt(v, 10)));      // bigint / count(*)
types.setTypeParser(1700, (v) => (v === null ? null : parseFloat(v)));      // numeric

let pool = null;

function connectionString() {
  const raw = process.env.SUPABASE_DB_URL || process.env.POSTGRES_URL || process.env.DATABASE_URL || '';
  if (!raw) throw new Error('Variable SUPABASE_DB_URL manquante (chaîne de connexion Postgres de Supabase).');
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

module.exports = { query, single, scalar, insert, update };
