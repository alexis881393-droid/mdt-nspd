// =====================================================================
// MDT — configuration (port de config.lua + shared/types.lua)
// =====================================================================
'use strict';

const Config = {
  Government: {
    dojCanApproveWarrants: true, // un juge (DOJ) valide les demandes de mandat
  },

  Images: {
    maxBytes: 1500000,      // taille max d'une image (après compression dans le navigateur)
    maxPerMinute: 20,       // anti-spam par utilisateur
    maxDimension: 1280,     // redimensionnement côté navigateur (px)
    jpegQuality: 0.72,
    maxPdfBytes: 7000000,   // ≈ 5 Mo de fichier PDF
    signedUrlSeconds: 86400, // durée de validité des liens de lecture (Supabase Storage)
  },

  PhotoTags: [
    { id: 'arme', label: 'Arme', color: '#8b5e3c' },
    { id: 'otage', label: 'Otage', color: '#16a34a' },
    { id: 'possession', label: 'Possession', color: '#ca8a04' },
    { id: 'situation', label: 'Situation', color: '#2563eb' },
    { id: 'suspect', label: 'Suspect', color: '#9333ea' },
    { id: 'poudre', label: 'Test de poudre', color: '#0891b2' },
    { id: 'vehicule', label: 'Véhicule', color: '#4f46e5' },
  ],

  // Documents générés (feuilles A4) : l'en-tête dépend du poste de la personne qui génère
  Documents: {
    maxImages: 12,
    place: 'Los Santos',
    entities: [
      { id: 'bcso', role: 'police', match: ['bcso', 'sheriff', 'shérif', 'sherif', 'blaine'],
        entity: 'Blaine County Sheriff’s Office', short: 'BCSO', subtitle: 'Bureau du Shérif du comté de Blaine',
        motto: 'Honor · Service · Integrity', accent: '#6b4f1d' },
      { id: 'lspd', role: 'police', default: true, match: ['lspd', 'police', 'los santos'],
        entity: 'Los Santos Police Department', short: 'LSPD', subtitle: 'Département de Police de Los Santos',
        motto: 'To Protect and To Serve', accent: '#1f3a5f' },
      { id: 'ems', role: 'ems', default: true, match: ['ems', 'ambulance', 'medic', 'médic'],
        entity: 'Emergency Medical Services', short: 'EMS', subtitle: 'Services médicaux d’urgence de San Andreas',
        motto: 'Sauver · Soigner · Protéger', accent: '#9b1c2e' },
      { id: 'doj', role: 'doj', default: true, match: [],
        entity: 'Department of Justice', short: 'DOJ', subtitle: 'Département de la Justice de San Andreas',
        motto: 'Justice · Équité · Vérité', accent: '#2b2f33' },
      { id: 'are', role: 'are', default: true, match: [],
        entity: 'Agence de Régulation et d’Enquête', short: 'ARE', subtitle: 'Gouvernement de San Andreas',
        motto: '', accent: '#1f5d4a' },
    ],
    fallback: { short: 'MDT', accent: '#2b2f33', motto: '' },
  },

  OfficialDocs: {
    membersCanUpload: true,
    maxFiles: 30,
    maxPdf: 8,
  },

  PageSize: 20,
  RecentCensus: 5,
  MaxContentLength: 60000,

  Status: {
    warrant: { pending: 'En attente', approved: 'Approuvée par un juge', refused: 'Refusée', executed: 'Exécutée', cancelled: 'Annulée' },
    arrest_file: { open: 'En cours', doj: 'Transmis au DOJ', judged: 'Jugé', closed: 'Classé' },
    investigation: { open: 'En cours', paused: 'En pause', closed: 'Clôturée' },
    complaint: { open: 'Ouverte', processing: 'En traitement', closed: 'Classée' },
    bracelet: { active: 'Actif', ended: 'Terminé' },
    weapon: { registered: 'Enregistrée', seized: 'Saisie', stolen: 'Volée', destroyed: 'Détruite' },
    clamp: { active: 'Posé', paid: 'Payé', removed: 'Retiré' },
    vehicle: { open: 'En infraction', resolved: 'Régularisé', impounded: 'Fourrière' },
  },

  Ethnicities: ['Caucasien', 'Afro-américain', 'Asiatique', 'Hispanique', 'Moyen-oriental', 'Métis', 'Autre'],
  LicenceStates: { valid: 'Valide', invalid: 'Non-valide', suspended: 'Suspendu', none: 'Aucun' },
};

// Types de documents (tous stockés dans mdt_records)
const MDTTypes = {
  ticket:        { label: 'Ticket routier',           prefix: 'TR', create: 'tickets',               view: 'police',             citizen: 'required', charges: true },
  report:        { label: 'Rapport d’arrestation',     prefix: 'RA', create: 'reports',               view: 'police',             citizen: 'required', charges: true, content: true, members: true },
  arrest_file:   { label: 'Dossier d’arrestation',     prefix: 'DA', create: 'arrest_files',          view: 'police',             citizen: 'required', content: true, members: true, notes: true, status: 'arrest_file' },
  complaint:     { label: 'Plainte',                   prefix: 'PL', create: 'complaints',            view: 'police',             citizen: 'required', content: true, status: 'complaint' },
  deposition:    { label: 'Déposition',                prefix: 'DP', create: 'depositions',           view: 'police',             citizen: 'required', content: true },
  audition:      { label: 'Audition / interrogatoire', prefix: 'AU', create: 'depositions',           view: 'police',             citizen: 'required', content: true },
  incident:      { label: 'Rapport d’incident',        prefix: 'RI', create: 'incidents',             view: 'police',             citizen: 'none',     content: true },
  operation:     { label: 'Rapport d’opération',       prefix: 'PO', create: 'operations',            view: 'police',             citizen: 'optional', content: true, members: true },
  warrant:       { label: 'Demande de mandat',         prefix: 'MA', create: 'warrants.request',      view: 'warrants.view',      citizen: 'required', content: true, status: 'warrant' },
  bracelet:      { label: 'Bracelet électronique',     prefix: 'BR', create: 'bracelets',             view: 'police',             citizen: 'required', content: true, status: 'bracelet' },
  medical:       { label: 'Dossier médical',           prefix: 'DM', create: 'medical',               view: 'medical',            citizen: 'required', content: true },
  investigation: { label: 'Enquête',                   prefix: 'EN', create: 'investigations.create', view: 'investigations.all', citizen: 'optional', content: true, members: true, notes: true, status: 'investigation' },
  weapon:        { label: 'Arme enregistrée',          prefix: 'AR', create: 'registers',             view: 'registers',          citizen: 'optional', content: true, status: 'weapon' },
  clamp:         { label: 'Sabot',                     prefix: 'SB', create: 'registers',             view: 'registers',          citizen: 'optional', content: true, status: 'clamp' },
  vehicle:       { label: 'Véhicule en infraction',    prefix: 'VI', create: 'registers',             view: 'registers',          citizen: 'optional', content: true, status: 'vehicle' },
};

// Permissions attribuables à un grade (page Administration → Grades)
const Perms = [
  { key: 'mdt.citizens.create', label: 'Recenser / modifier les citoyens', caps: ['citizens.create'] },
  { key: 'mdt.citizens.flags', label: 'Signalements des fiches (recherché, disparu, PPA…)', caps: ['citizens.flags'] },
  { key: 'mdt.citizens.delete', label: 'Supprimer une fiche citoyen', caps: ['citizens.delete'] },
  { key: 'mdt.tickets', label: 'Tickets routiers', caps: ['tickets'] },
  { key: 'mdt.reports', label: 'Rapports d’arrestation', caps: ['reports'] },
  { key: 'mdt.arrest_files', label: 'Dossiers d’arrestation', caps: ['arrest_files'] },
  { key: 'mdt.complaints', label: 'Plaintes', caps: ['complaints'] },
  { key: 'mdt.depositions', label: 'Dépositions et auditions', caps: ['depositions'] },
  { key: 'mdt.bracelets', label: 'Bracelets électroniques', caps: ['bracelets'] },
  { key: 'mdt.warrants.request', label: 'Demander un mandat', caps: ['warrants.request'] },
  { key: 'mdt.warrants.approve', label: 'Approuver / refuser les mandats', caps: ['warrants.approve'] },
  { key: 'mdt.evidence', label: 'Photos / preuves', caps: ['evidence'] },
  { key: 'mdt.registers', label: 'Registres (armes, délits, sabots, véhicules, plaques)', caps: ['registers'] },
  { key: 'mdt.investigations', label: 'Ouvrir des enquêtes', caps: ['investigations.create'] },
  { key: 'mdt.investigations.all', label: 'Voir toutes les enquêtes', caps: ['investigations.all'] },
  { key: 'mdt.operations', label: 'Rapports d’opération et d’incident', caps: ['operations', 'incidents'] },
  { key: 'mdt.calendar.manage', label: 'Gérer le calendrier', caps: ['calendar.manage'] },
  { key: 'mdt.documents.manage', label: 'Gérer les documents officiels', caps: ['documents.manage'] },
  { key: 'mdt.penal.manage', label: 'Modifier le code pénal', caps: ['penal.manage'] },
  { key: 'mdt.sanctions', label: 'Sanctions & convocations', caps: ['sanctions.manage'] },
  { key: 'mdt.files.all', label: 'Tous les dossiers (modifier / supprimer ceux des autres)', caps: ['files.all'] },
  { key: 'mdt.medical', label: 'Dossiers médicaux', caps: ['medical'] },
  // Droits des entreprises externes (avocats…)
  { key: 'ext.citizens', label: 'Externe : voir les fiches citoyens', caps: ['citizens.view'] },
  { key: 'ext.casier', label: 'Externe : extrait de casier judiciaire', caps: ['casier'] },
  { key: 'ext.lawyer', label: 'Externe : avocat (sélectionnable dans les RA / DA)', caps: ['lawyer', 'invitable'] },
  { key: 'ext.invite', label: 'Externe : peut être invité dans les DA / enquêtes', caps: ['invitable'] },
  { key: 'ext.warrants', label: 'Externe : voir les mandats', caps: ['warrants.view'] },
  { key: 'ext.penal', label: 'Externe : voir le code pénal', caps: ['penal.view'] },
];
const PermIndex = {};
Perms.forEach((p) => { PermIndex[p.key] = p; });

// Droits de base selon le rôle du grade
const RoleBase = {
  police: ['citizens.view', 'casier', 'warrants.view', 'calendar.view', 'documents.view', 'penal.view', 'directory', 'poles', 'home', 'invitable', 'incidents'],
  ems: ['citizens.view', 'medical', 'invitable', 'home', 'calendar.view'],
  doj: ['citizens.view', 'casier', 'invitable', 'home', 'penal.view', 'calendar.view', 'warrants.view'],
  are: ['citizens.view', 'investigations.create', 'invitable', 'home', 'calendar.view'],
  ext: ['home'],
};
const RoleLabels = { police: 'Police', ems: 'EMS', doj: 'DOJ', are: 'ARE', ext: 'Externe (avocats…)' };

module.exports = { Config, MDTTypes, Perms, PermIndex, RoleBase, RoleLabels };
