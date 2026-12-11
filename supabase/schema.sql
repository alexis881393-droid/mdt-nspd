-- =====================================================================
-- MDT (site web) — schéma Supabase / Postgres
-- À exécuter UNE fois : Supabase → SQL Editor → New query → coller → Run.
-- Le script est ré-exécutable (IF NOT EXISTS / ON CONFLICT).
-- Les dates sont stockées en secondes Unix (bigint), comme dans le MDT FiveM.
-- =====================================================================

-- --------------------------- Organisation ---------------------------
-- Services (ex-jobs ESX) : LSPD, BCSO, EMS, Gouvernement, cabinets d'avocats…
--   kind = police | ems | gov | ext  (les services « police » sont les postes de police)
create table if not exists mdt_services (
  job text primary key,
  label text not null,
  kind text not null default 'police' check (kind in ('police', 'ems', 'gov', 'ext')),
  sort int not null default 0
);

-- Grades / postes : rôle MDT + permissions (remplace les permissions lxo_police / lxo_government)
create table if not exists mdt_grades (
  id serial primary key,
  name text not null,
  role text not null check (role in ('police', 'ems', 'doj', 'are', 'ext')),
  level int not null default 0,
  perms text[] not null default '{}',
  sort int not null default 0
);

-- Pôles / spécialités (ex-divisions lxo_police)
create table if not exists mdt_divisions (
  id serial primary key,
  job text,
  name text not null,
  description text,
  leader_id uuid,
  radio_freq text
);

-- Comptes du MDT : uniquement dans cette table (pas de Supabase Auth, pas d'e-mail).
-- Connexion avec le numéro de téléphone RP + mot de passe (haché).
create table if not exists mdt_users (
  id uuid primary key default gen_random_uuid(),
  firstname text not null default '',
  lastname text not null default '',
  matricule text,
  phone text,
  password_hash text,
  job text references mdt_services (job) on update cascade on delete set null,
  grade_id int references mdt_grades (id) on delete set null,
  division_id int references mdt_divisions (id) on delete set null,
  is_admin boolean not null default false,
  active boolean not null default true,
  last_seen bigint,
  created_at bigint not null default extract(epoch from now())::bigint
);
-- Mise à niveau d'une base créée avec l'ancienne version (comptes Supabase Auth)
alter table mdt_users drop constraint if exists mdt_users_id_fkey;
alter table mdt_users alter column id set default gen_random_uuid();
alter table mdt_users add column if not exists password_hash text;
alter table mdt_users drop column if exists email;
create unique index if not exists idx_mdt_users_phone on mdt_users (lower(regexp_replace(coalesce(phone, ''), '[^0-9a-zA-Z]', '', 'g')))
  where phone is not null and phone <> '';

-- Sessions de connexion (jeton aléatoire, 30 jours)
create table if not exists mdt_sessions (
  token text primary key,
  user_id uuid not null references mdt_users (id) on delete cascade,
  expires_at bigint not null,
  created_at bigint not null
);
create index if not exists idx_mdt_sessions_user on mdt_sessions (user_id);

-- ------------------------------ Citoyens ------------------------------
create table if not exists mdt_citizens (
  id serial primary key,
  identifier text not null unique default gen_random_uuid()::text,
  firstname text not null default '',
  lastname text not null default '',
  dob text, sex text, phone text, email text,
  photo int,
  weight int, height int,
  ethnicity text, hair text, eyes text,
  address text, affiliation text, job_label text,
  licence text not null default 'none',
  ppa_civil smallint not null default 0, ppa_hunt smallint not null default 0, ppa_pro smallint not null default 0,
  wanted smallint not null default 0, wanted_reason text, wanted_at bigint,
  missing smallint not null default 0, missing_at bigint,
  deceased smallint not null default 0,
  created_by text, created_by_name text,
  created_at bigint not null, updated_at bigint not null
);
create index if not exists idx_mdt_citizen_name on mdt_citizens (lastname, firstname);
create index if not exists idx_mdt_citizen_flags on mdt_citizens (wanted, missing);

-- ------------------------------ Documents ------------------------------
create table if not exists mdt_records (
  id serial primary key,
  type text not null,
  ref text,
  citizen_id int,
  title text not null default '',
  status text,
  data jsonb,
  content text,
  author_identifier text, author_name text, author_job text,
  created_at bigint not null, updated_at bigint not null
);
create index if not exists idx_mdt_rec_type on mdt_records (type, created_at);
create index if not exists idx_mdt_rec_citizen on mdt_records (citizen_id, type);
create index if not exists idx_mdt_rec_author on mdt_records (author_identifier, type);

create table if not exists mdt_record_citizens (
  record_id int not null, citizen_id int not null,
  primary key (record_id, citizen_id)
);
create index if not exists idx_mdt_rc_citizen on mdt_record_citizens (citizen_id);

create table if not exists mdt_record_links (
  record_id int not null, linked_id int not null,
  primary key (record_id, linked_id)
);
create index if not exists idx_mdt_link_rev on mdt_record_links (linked_id);

create table if not exists mdt_members (
  record_id int not null, identifier text not null, role text not null default 'invited',
  name text, label text, added_by_name text,
  created_at bigint not null,
  primary key (record_id, identifier, role)
);
create index if not exists idx_mdt_member_id on mdt_members (identifier);

create table if not exists mdt_charges (
  id serial primary key, record_id int not null, charge_id int,
  label text not null, fine int not null default 0, jail int not null default 0, qty int not null default 1
);
create index if not exists idx_mdt_charge_record on mdt_charges (record_id);

create table if not exists mdt_notes (
  id serial primary key, record_id int not null,
  author_identifier text, author_name text,
  content text, images jsonb, created_at bigint not null
);
create index if not exists idx_mdt_note_record on mdt_notes (record_id);

-- Fichiers (images / PDF) stockés dans Supabase Storage (bucket privé)
create table if not exists mdt_images (
  id serial primary key,
  path text not null,
  url text, expires_at bigint,
  mime text, size int,
  uploader text,
  created_at bigint not null
);
create index if not exists idx_mdt_images_uploader on mdt_images (uploader, created_at);

-- ------------------------------ Preuves ------------------------------
create table if not exists mdt_photo_folders (
  id serial primary key, title text not null,
  created_by text, created_by_name text,
  created_at bigint not null, updated_at bigint not null
);
create index if not exists idx_mdt_folder_date on mdt_photo_folders (created_at);

create table if not exists mdt_photos (
  id serial primary key, folder_id int not null, image_id int not null,
  tags jsonb, caption text, created_by_name text, created_at bigint not null
);
create index if not exists idx_mdt_photo_folder on mdt_photos (folder_id);

-- ------------------------------ Code pénal ------------------------------
create table if not exists mdt_penal_categories (
  id serial primary key, label text not null, sort int not null default 0
);
create table if not exists mdt_penal_charges (
  id serial primary key, category_id int not null, label text not null,
  fine int not null default 0, jail int not null default 0, description text, sort int not null default 0
);
create index if not exists idx_mdt_charge_cat on mdt_penal_charges (category_id);

-- ------------------------------ Divers ------------------------------
create table if not exists mdt_events (
  id serial primary key, title text not null, description text, location text,
  starts_at bigint not null, ends_at bigint,
  created_by text, created_by_name text, created_at bigint not null
);
create index if not exists idx_mdt_event_start on mdt_events (starts_at);

create table if not exists mdt_notepads (
  identifier text primary key, content text, updated_at bigint not null
);

create table if not exists mdt_sanctions (
  id serial primary key, target_identifier text not null, target_name text,
  kind text not null default 'sanction', title text not null, details text,
  due_at bigint, status text not null default 'active',
  created_by_name text, created_at bigint not null
);
create index if not exists idx_mdt_sanction_target on mdt_sanctions (target_identifier, status);

create table if not exists mdt_documents (
  id serial primary key, category text not null default 'Général', title text not null,
  description text, content text,
  created_by text, created_by_name text, updated_by_name text,
  created_at bigint not null, updated_at bigint not null
);

create table if not exists mdt_doc_files (
  id serial primary key, doc_id int not null, kind text not null default 'image',
  image_id int not null, name text, size int, sort int not null default 0,
  created_by text, created_by_name text, created_at bigint not null
);
create index if not exists idx_mdt_docfile_doc on mdt_doc_files (doc_id, sort);

-- Plaques signalées (ex-LAPI lxo_police)
create table if not exists mdt_flagged_plates (
  id serial primary key, plate text not null, reason text,
  flagged_by_name text, created_at bigint not null
);

-- Notifications (invitations, mandats approuvés, sanctions…)
create table if not exists mdt_notifications (
  id bigserial primary key, identifier text not null, message text not null,
  read boolean not null default false, created_at bigint not null
);
create index if not exists idx_mdt_notif on mdt_notifications (identifier, read);

create table if not exists mdt_logs (
  id bigserial primary key, actor_identifier text, actor_name text,
  action text not null, details text, created_at bigint not null
);
create index if not exists idx_mdt_log_date on mdt_logs (created_at);

-- ------------------------------ Sécurité ------------------------------
-- Toutes les tables sont fermées à l'API publique Supabase (RLS sans politique) :
-- seul le serveur Vercel (connexion Postgres directe) lit et écrit, avec ses propres contrôles de droits.
do $$
declare t text;
begin
  foreach t in array array[
    'mdt_services','mdt_grades','mdt_divisions','mdt_users','mdt_sessions','mdt_citizens','mdt_records','mdt_record_citizens',
    'mdt_record_links','mdt_members','mdt_charges','mdt_notes','mdt_images','mdt_photo_folders','mdt_photos',
    'mdt_penal_categories','mdt_penal_charges','mdt_events','mdt_notepads','mdt_sanctions','mdt_documents',
    'mdt_doc_files','mdt_flagged_plates','mdt_notifications','mdt_logs'
  ] loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

-- Bucket de stockage privé (photos, PDF) : 8 Mo max par fichier
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('mdt-files', 'mdt-files', false, 8388608, array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf'])
on conflict (id) do nothing;

-- ------------------------------ Données de départ ------------------------------
insert into mdt_services (job, label, kind, sort) values
  ('lspd', 'LSPD', 'police', 1),
  ('bcso', 'BCSO', 'police', 2),
  ('ems', 'EMS', 'ems', 3),
  ('gouv', 'Gouvernement', 'gov', 4),
  ('avocats', 'Cabinet d’avocats', 'ext', 5)
on conflict (job) do nothing;

insert into mdt_grades (name, role, level, perms, sort)
select * from (values
  ('Cadet', 'police', 0, array['mdt.tickets', 'mdt.reports', 'mdt.complaints', 'mdt.depositions'], 1),
  ('Officier', 'police', 1, array['mdt.citizens.create', 'mdt.citizens.flags', 'mdt.tickets', 'mdt.reports', 'mdt.arrest_files', 'mdt.complaints',
    'mdt.depositions', 'mdt.bracelets', 'mdt.warrants.request', 'mdt.evidence', 'mdt.registers', 'mdt.operations'], 2),
  ('Sergent', 'police', 2, array['mdt.citizens.create', 'mdt.citizens.flags', 'mdt.tickets', 'mdt.reports', 'mdt.arrest_files', 'mdt.complaints',
    'mdt.depositions', 'mdt.bracelets', 'mdt.warrants.request', 'mdt.evidence', 'mdt.registers', 'mdt.operations', 'mdt.investigations',
    'mdt.investigations.all', 'mdt.calendar.manage', 'mdt.documents.manage'], 3),
  ('Capitaine', 'police', 3, array['mdt.citizens.create', 'mdt.citizens.flags', 'mdt.tickets', 'mdt.reports', 'mdt.arrest_files', 'mdt.complaints',
    'mdt.depositions', 'mdt.bracelets', 'mdt.warrants.request', 'mdt.warrants.approve', 'mdt.evidence', 'mdt.registers', 'mdt.investigations',
    'mdt.investigations.all', 'mdt.operations', 'mdt.calendar.manage', 'mdt.documents.manage', 'mdt.penal.manage', 'mdt.sanctions',
    'mdt.files.all', 'mdt.citizens.delete'], 4),
  ('Médecin', 'ems', 1, array[]::text[], 5),
  ('Juge', 'doj', 1, array[]::text[], 6),
  ('Agent ARE', 'are', 1, array[]::text[], 7),
  ('Avocat', 'ext', 1, array['ext.citizens', 'ext.casier', 'ext.lawyer', 'ext.warrants', 'ext.penal'], 8)
) as v(name, role, level, perms, sort)
where not exists (select 1 from mdt_grades);

-- Code pénal de départ (modifiable ensuite dans le MDT)
do $$
declare cat_id int;
begin
  if exists (select 1 from mdt_penal_categories) then return; end if;

  insert into mdt_penal_categories (label, sort) values ('Code de la route', 1) returning id into cat_id;
  insert into mdt_penal_charges (category_id, label, fine, jail, sort) values
    (cat_id, 'Circulation sans plaques d’immatriculation', 250, 0, 1),
    (cat_id, 'Conduite dangereuse mineur', 500, 0, 2),
    (cat_id, 'Conduite dangereuse majeur', 1500, 10, 3),
    (cat_id, 'Conduite en contre-sens', 400, 0, 4),
    (cat_id, 'Conduite sans port de casque', 150, 0, 5),
    (cat_id, 'Excès de vitesse', 300, 0, 6),
    (cat_id, 'Délit de fuite', 2500, 15, 7),
    (cat_id, 'Conduite sans permis', 1000, 0, 8);

  insert into mdt_penal_categories (label, sort) values ('Atteintes aux personnes', 2) returning id into cat_id;
  insert into mdt_penal_charges (category_id, label, fine, jail, sort) values
    (cat_id, 'Atteinte à la pudeur', 500, 5, 1),
    (cat_id, 'Menace de mort', 2000, 15, 2),
    (cat_id, 'Coups et blessures', 2500, 20, 3),
    (cat_id, 'Tentative de meurtre', 15000, 60, 4),
    (cat_id, 'Tentative de meurtre sur agent', 25000, 90, 5),
    (cat_id, 'Meurtre', 40000, 120, 6),
    (cat_id, 'Prise d’otage', 20000, 60, 7),
    (cat_id, 'Enlèvement', 15000, 45, 8);

  insert into mdt_penal_categories (label, sort) values ('Atteintes aux biens', 3) returning id into cat_id;
  insert into mdt_penal_charges (category_id, label, fine, jail, sort) values
    (cat_id, 'Vol simple', 1000, 5, 1),
    (cat_id, 'Vol de véhicule', 3000, 15, 2),
    (cat_id, 'Braquage de commerce', 10000, 40, 3),
    (cat_id, 'Braquage de banque', 25000, 80, 4),
    (cat_id, 'Dégradation de biens', 800, 0, 5);

  insert into mdt_penal_categories (label, sort) values ('Armes & stupéfiants', 4) returning id into cat_id;
  insert into mdt_penal_charges (category_id, label, fine, jail, sort) values
    (cat_id, 'Port d’arme illégal', 5000, 20, 1),
    (cat_id, 'Possession d’arme de guerre', 15000, 45, 2),
    (cat_id, 'Exhibition d’arme lourde', 8000, 20, 3),
    (cat_id, 'Possession de stupéfiants', 2000, 10, 4),
    (cat_id, 'Trafic de stupéfiants', 10000, 40, 5);

  insert into mdt_penal_categories (label, sort) values ('Ordre public', 5) returning id into cat_id;
  insert into mdt_penal_charges (category_id, label, fine, jail, sort) values
    (cat_id, 'Outrage à agent', 1000, 5, 1),
    (cat_id, 'Refus d’obtempérer', 2000, 10, 2),
    (cat_id, 'Diffusion de contenu offensant sur les réseaux sociaux', 750, 0, 3),
    (cat_id, 'Cruauté sur animal', 1500, 10, 4),
    (cat_id, 'Projet d’attentat', 50000, 180, 5);
end $$;
