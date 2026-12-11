// =====================================================================
// Preuves : dossiers photos (tags, CTRL+V).
// =====================================================================
'use strict';

const db = require('../db');
const MDT = require('../core');
const { Config } = require('../config');

const TagIndex = {};
Config.PhotoTags.forEach((t) => { TagIndex[t.id] = true; });

function cleanTags(list) {
  const out = [];
  (Array.isArray(list) ? list : []).forEach((t) => {
    t = String(t);
    if (TagIndex[t] && !out.includes(t)) out.push(t);
  });
  return out;
}

MDT.register('folders:list', async (ctx, payload) => {
  const [p, err] = MDT.require(ctx, 'evidence');
  if (!p) return { ok: false, error: err };
  const page = MDT.int(payload.page, 0, 10000, 0);
  const size = 20;
  const q = MDT.text(payload.query, 60);
  let where = '';
  const params = [];
  if (q.length >= 2) { where = ' WHERE title ILIKE ?'; params.push(`%${q}%`); }
  const total = Number(await db.scalar(`SELECT COUNT(*) FROM mdt_photo_folders${where}`, params)) || 0;
  const rows = await db.query(`SELECT id, title, created_by_name, created_at, (SELECT COUNT(*) FROM mdt_photos ph WHERE ph.folder_id = mdt_photo_folders.id) AS count FROM mdt_photo_folders${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`, [...params, size, page * size]);
  return { ok: true, items: rows, total, page, size };
});

MDT.register('folders:save', async (ctx, payload) => {
  const [p, err] = MDT.require(ctx, 'evidence');
  if (!p) return { ok: false, error: err };
  const title = MDT.text(payload.title, 120);
  if (title.length < 2) return { ok: false, error: 'Titre requis.' };
  let id = MDT.num(payload.id);
  if (id) {
    await db.update('UPDATE mdt_photo_folders SET title = ?, updated_at = ? WHERE id = ?', [title, MDT.now(), id]);
  } else {
    id = await db.insert('INSERT INTO mdt_photo_folders (title, created_by, created_by_name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)', [
      title, p.identifier, p.signature, MDT.now(), MDT.now()]);
  }
  return { ok: true, id };
});

MDT.register('folders:delete', async (ctx, payload) => {
  const [p, err] = MDT.require(ctx, 'evidence');
  if (!p) return { ok: false, error: err };
  const id = MDT.num(payload.id);
  const folder = await db.single('SELECT created_by FROM mdt_photo_folders WHERE id = ?', [id]);
  if (!folder) return { ok: false, error: 'Dossier introuvable.' };
  if (folder.created_by !== p.identifier && !MDT.can(p, 'files.all')) return { ok: false, error: 'Seul le créateur peut supprimer ce dossier.' };
  await db.update('DELETE FROM mdt_photos WHERE folder_id = ?', [id]);
  await db.update('DELETE FROM mdt_photo_folders WHERE id = ?', [id]);
  await MDT.log(p, 'folder_delete', String(id));
  return { ok: true };
});

MDT.register('folders:get', async (ctx, payload) => {
  const [p, err] = MDT.require(ctx, 'evidence');
  if (!p) return { ok: false, error: err };
  const folder = await db.single('SELECT id, title, created_by_name, created_at FROM mdt_photo_folders WHERE id = ?', [MDT.num(payload.id)]);
  if (!folder) return { ok: false, error: 'Dossier introuvable.' };
  const photos = await db.query('SELECT id, image_id, tags, caption, created_by_name, created_at FROM mdt_photos WHERE folder_id = ? ORDER BY id', [folder.id]);
  photos.forEach((ph) => { ph.tags = MDT.decode(ph.tags, []); });
  return { ok: true, folder, photos };
});

MDT.register('photos:add', async (ctx, payload) => {
  const [p, err] = MDT.require(ctx, 'evidence');
  if (!p) return { ok: false, error: err };
  const folderId = MDT.num(payload.folderId);
  const imageId = MDT.num(payload.imageId);
  if (!folderId || !imageId || !(await db.scalar('SELECT 1 FROM mdt_photo_folders WHERE id = ?', [folderId]))) return { ok: false, error: 'Dossier introuvable.' };
  if (!(await db.scalar('SELECT 1 FROM mdt_images WHERE id = ?', [imageId]))) return { ok: false, error: 'Image introuvable.' };
  const id = await db.insert('INSERT INTO mdt_photos (folder_id, image_id, tags, caption, created_by_name, created_at) VALUES (?, ?, ?, ?, ?, ?)', [
    folderId, imageId, JSON.stringify(cleanTags(payload.tags)), MDT.text(payload.caption, 200), p.signature, MDT.now()]);
  await db.update('UPDATE mdt_photo_folders SET updated_at = ? WHERE id = ?', [MDT.now(), folderId]);
  return { ok: true, id };
});

MDT.register('photos:tags', async (ctx, payload) => {
  const [p, err] = MDT.require(ctx, 'evidence');
  if (!p) return { ok: false, error: err };
  await db.update('UPDATE mdt_photos SET tags = ? WHERE id = ?', [JSON.stringify(cleanTags(payload.tags)), MDT.num(payload.id)]);
  return { ok: true };
});

MDT.register('photos:delete', async (ctx, payload) => {
  const [p, err] = MDT.require(ctx, 'evidence');
  if (!p) return { ok: false, error: err };
  await db.update('DELETE FROM mdt_photos WHERE id = ?', [MDT.num(payload.id)]);
  return { ok: true };
});
