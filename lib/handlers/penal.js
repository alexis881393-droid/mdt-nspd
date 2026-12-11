// =====================================================================
// Code pénal (catégories + charges) et calculateur de peines.
// =====================================================================
'use strict';

const db = require('../db');
const MDT = require('../core');

const canRead = (p) => MDT.can(p, 'penal.view') || MDT.can(p, 'tickets') || MDT.can(p, 'reports');

MDT.penalCode = async () => {
  const cats = await db.query('SELECT id, label, sort FROM mdt_penal_categories ORDER BY sort, id');
  const charges = await db.query('SELECT id, category_id, label, fine, jail, description, sort FROM mdt_penal_charges ORDER BY sort, label');
  const byCat = {};
  cats.forEach((c) => { c.charges = []; byCat[c.id] = c; });
  charges.forEach((ch) => {
    const cat = byCat[ch.category_id];
    if (cat) cat.charges.push({ id: ch.id, label: ch.label, fine: ch.fine, jail: ch.jail, description: ch.description });
  });
  return cats;
};

MDT.register('penal:get', async (ctx) => {
  const [p, err] = MDT.profile(ctx);
  if (!p) return { ok: false, error: err };
  if (!canRead(p)) return { ok: false, error: 'Accès refusé.' };
  return { ok: true, categories: await MDT.penalCode(), canManage: MDT.can(p, 'penal.manage') };
});

MDT.register('penal:saveCategory', async (ctx, payload) => {
  const [p, err] = MDT.require(ctx, 'penal.manage');
  if (!p) return { ok: false, error: err };
  const label = MDT.text(payload.label, 80);
  if (label.length < 2) return { ok: false, error: 'Nom requis.' };
  const id = MDT.num(payload.id);
  if (id) {
    await db.update('UPDATE mdt_penal_categories SET label = ?, sort = ? WHERE id = ?', [label, MDT.int(payload.sort, 0, 999, 0), id]);
  } else {
    const sort = (Number(await db.scalar('SELECT MAX(sort) FROM mdt_penal_categories')) || 0) + 1;
    await db.insert('INSERT INTO mdt_penal_categories (label, sort) VALUES (?, ?)', [label, sort]);
  }
  await MDT.log(p, 'penal_category', label);
  return { ok: true };
});

MDT.register('penal:deleteCategory', async (ctx, payload) => {
  const [p, err] = MDT.require(ctx, 'penal.manage');
  if (!p) return { ok: false, error: err };
  const id = MDT.num(payload.id);
  await db.update('DELETE FROM mdt_penal_charges WHERE category_id = ?', [id]);
  await db.update('DELETE FROM mdt_penal_categories WHERE id = ?', [id]);
  await MDT.log(p, 'penal_category_delete', String(id));
  return { ok: true };
});

MDT.register('penal:saveCharge', async (ctx, payload) => {
  const [p, err] = MDT.require(ctx, 'penal.manage');
  if (!p) return { ok: false, error: err };
  const label = MDT.text(payload.label, 160);
  const cat = MDT.num(payload.categoryId);
  if (label.length < 2 || !cat || !(await db.scalar('SELECT 1 FROM mdt_penal_categories WHERE id = ?', [cat]))) return { ok: false, error: 'Données invalides.' };
  const fine = MDT.int(payload.fine, 0, 10000000, 0);
  const jail = MDT.int(payload.jail, 0, 100000, 0);
  const description = MDT.text(payload.description, 400);
  const id = MDT.num(payload.id);
  if (id) {
    await db.update('UPDATE mdt_penal_charges SET category_id = ?, label = ?, fine = ?, jail = ?, description = ? WHERE id = ?', [cat, label, fine, jail, description, id]);
  } else {
    await db.insert('INSERT INTO mdt_penal_charges (category_id, label, fine, jail, description, sort) VALUES (?, ?, ?, ?, ?, 0)', [cat, label, fine, jail, description]);
  }
  await MDT.log(p, 'penal_charge', label);
  return { ok: true };
});

MDT.register('penal:deleteCharge', async (ctx, payload) => {
  const [p, err] = MDT.require(ctx, 'penal.manage');
  if (!p) return { ok: false, error: err };
  await db.update('DELETE FROM mdt_penal_charges WHERE id = ?', [MDT.num(payload.id)]);
  await MDT.log(p, 'penal_charge_delete', String(payload.id));
  return { ok: true };
});

// Calculateur : totaux à partir des charges choisies
MDT.register('penal:compute', async (ctx, payload) => {
  const [p, err] = MDT.profile(ctx);
  if (!p) return { ok: false, error: err };
  const [charges, fine, jail] = await MDT.resolveCharges(payload.charges);
  return { ok: true, charges, fine, jail };
});
