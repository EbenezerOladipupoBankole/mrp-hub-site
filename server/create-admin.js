'use strict';
/*
 * Creates the first Admin invitation for a non-demo installation and prints a
 * one-time link (to the terminal only, never to a file or log).
 *   node server/create-admin.js admin.person@mrp-domain.example
 */
const { createStore, newId, now } = require('./store');
const C = require('./crypto');
const config = require('./config').load();
const seed = require('./seed');

const email = String(process.argv[2] || '').trim().toLowerCase();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { console.error('Usage: node server/create-admin.js email@address'); process.exit(1); }
const store = createStore(config.dataDir);
const keys = C.keyring(config.dataDir);
if (!store.load()) seed.run(store, { demoMode: config.demoMode, keys });
if (store.find('users', (u) => u.email === email)) { console.error('An account with this email already exists.'); process.exit(1); }
const token = C.randomToken();
store.insert('invitations', { id: newId('inv'), kind: 'staff', email, programmeId: null, cohortId: null, role: 'admin', programmeIds: [],
  tokenHash: C.sha256(token), tokenEnc: keys.encrypt(token), status: 'sent', expiresAt: new Date(Date.now() + 2 * 864e5).toISOString(),
  batchId: null, previousInvitationId: null, invitedBy: null, createdAt: now(), history: [{ at: now(), action: 'created', by: 'create-admin script' }] });
store.save();
console.log('Admin invitation created for ' + email + '. Open this link within 48 hours (it works once):');
console.log((config.publicUrl || 'http://localhost:' + config.port) + '/invite.html?token=' + token);
