'use strict';
/*
 * Data store for the local/demo backend.
 *
 * One JSON document on disk holding named collections (arrays of records).
 * Node runs request handlers one at a time, so a handler that changes data and
 * then calls save() is atomic. save() writes a temporary file and renames it
 * over the old one, so a crash never leaves a half-written file.
 *
 * Production note: the browser only talks to /api. To move to the intended
 * MRP-owned Supabase (Postgres) backend, replace this module and the queries in
 * server/routes/*.js with a database adapter; the collections below map one to
 * one onto tables (see docs/ARCHITECTURE.md).
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const COLLECTIONS = [
  'users', 'staffRoles', 'sessions', 'programmes', 'courses', 'curricula', 'cohorts',
  'courseInstructors', 'taAssignments', 'invitations', 'invitationBatches', 'outbox',
  'admissions', 'enrolments', 'assignments', 'submissions', 'reviews', 'files',
  'attendance', 'progress', 'notifications', 'auditEvents'
];

function createStore(dataDir) {
  fs.mkdirSync(dataDir, { recursive: true });
  const file = path.join(dataDir, 'hub.json');
  let db = null;

  function empty() {
    const d = { meta: { schema: 1, createdAt: new Date().toISOString() }, content: {}, settings: {} };
    COLLECTIONS.forEach((c) => { d[c] = []; });
    return d;
  }
  function load() {
    if (fs.existsSync(file)) {
      db = JSON.parse(fs.readFileSync(file, 'utf8'));
      COLLECTIONS.forEach((c) => { if (!Array.isArray(db[c])) db[c] = []; });
    } else db = null;
    return db;
  }
  function save() {
    const tmp = file + '.' + process.pid + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(db));
    fs.renameSync(tmp, file);
  }
  function replace(next) { db = next; save(); }

  return {
    file, dataDir, empty, load, save, replace,
    get db() { return db; },
    find(coll, pred) { return db[coll].find(pred) || null; },
    filter(coll, pred) { return db[coll].filter(pred); },
    byId(coll, id) { return id ? db[coll].find((r) => r.id === id) || null : null; },
    insert(coll, rec) { db[coll].push(rec); return rec; },
    remove(coll, pred) { db[coll] = db[coll].filter((r) => !pred(r)); }
  };
}

function newId(prefix) { return prefix + '_' + crypto.randomBytes(9).toString('base64url'); }
function now() { return new Date().toISOString(); }

module.exports = { createStore, newId, now, COLLECTIONS };
