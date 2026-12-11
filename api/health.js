// =====================================================================
// Diagnostic : GET /api/health
// Dit si les variables sont présentes (jamais leur valeur), si la base
// répond et si les tables du MDT sont installées.
// =====================================================================
'use strict';

const db = require('../lib/db');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const has = (re) => Object.keys(process.env).some((k) => re.test(k) && process.env[k]);
  const out = {
    variables: {
      base_postgres: db.urlVarName() || 'MANQUANTE',
      supabase_url: has(/SUPABASE_URL$/) ? 'ok' : 'MANQUANTE',
      supabase_service_key: has(/SUPABASE_(SERVICE_ROLE|SECRET)_KEY$/) ? 'ok' : 'MANQUANTE',
    },
    base: null,
    tables: null,
    comptes: null,
  };
  try {
    await db.query('SELECT 1');
    out.base = 'ok';
    const cols = await db.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'mdt_users'");
    const names = cols.map((c) => c.column_name);
    if (!names.length) out.tables = 'ABSENTES : exécutez supabase/schema.sql dans Supabase → SQL Editor';
    else if (!names.includes('password_hash')) out.tables = 'ANCIENNE VERSION : relancez supabase/schema.sql';
    else if (!(await db.scalar("SELECT to_regclass('public.mdt_sessions') IS NOT NULL AS x"))) out.tables = 'INCOMPLÈTES : relancez supabase/schema.sql';
    else {
      out.tables = 'ok';
      const r = await db.single('SELECT count(*) AS n, count(*) FILTER (WHERE is_admin AND password_hash IS NOT NULL) AS admins FROM mdt_users');
      out.comptes = { total: r.n, administrateurs: r.admins };
    }
  } catch (e) {
    out.base = db.describeError(e) || `ERREUR : ${String(e.code || e.message).slice(0, 120)}`;
  }
  res.status(200).json(out);
};
