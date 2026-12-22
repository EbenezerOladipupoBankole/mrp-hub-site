'use strict';
/* Shared helpers: audit log, notifications, simulated email, validation. */
const { newId, now } = require('./store');
const { HttpError } = require('./policy');

const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$/;
function normEmail(e) { return String(e || '').trim().toLowerCase(); }
function validEmail(e) { return EMAIL_RE.test(e) && e.length <= 254; }

/* Append-only audit trail. Never stores raw tokens or passwords. */
function audit(ctx, action, targetType, targetId, details) {
  return ctx.store.insert('auditEvents', {
    id: newId('aud'), at: now(), actorId: ctx.user ? ctx.user.id : null, actorRole: ctx.role || null,
    action, targetType, targetId: targetId || null, programmeId: (details && details.programmeId) || null,
    cohortId: (details && details.cohortId) || null, details: details || {}
  });
}

function notify(store, userId, type, text, link) {
  if (!userId) return;
  store.insert('notifications', { id: newId('ntf'), userId, type, text, link: link || '', createdAt: now(), readAt: null });
}

/*
 * Simulated email. No message leaves the server: it is stored in the outbox,
 * clearly labelled, until MRP approves an email provider and sender.
 * Test hook: an address containing "+bounce" fails on its first attempt.
 */
function sendEmail(store, { to, subject, body, invitationId, batchId, attempt }) {
  const fail = /\+bounce/i.test(to) && (attempt || 1) === 1;
  const msg = {
    id: newId('out'), to, subject, body, invitationId: invitationId || null, batchId: batchId || null,
    createdAt: now(), simulated: true, status: fail ? 'failed' : 'delivered-simulated',
    error: fail ? 'Simulated delivery failure (test address)' : null
  };
  store.insert('outbox', msg);
  return msg;
}

function publicUser(u) { return u ? { id: u.id, name: u.name, email: u.email } : null; }
function str(v, max, field) {
  const s = String(v == null ? '' : v).trim();
  if (s.length > (max || 500)) throw new HttpError(400, (field || 'Text') + ' is too long (max ' + (max || 500) + ' characters).');
  return s;
}
function required(v, field, max) { const s = str(v, max, field); if (!s) throw new HttpError(400, field + ' is required.'); return s; }
function isoDate(v, field) {
  if (!v) return '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || isNaN(Date.parse(v))) throw new HttpError(400, (field || 'Date') + ' must be a date (YYYY-MM-DD).');
  return v;
}
function safeUrl(u) { u = String(u || '').trim(); return /^https?:\/\/[^\s]+$/i.test(u) ? u.slice(0, 1000) : ''; }
function slugify(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60); }
function oneOf(v, list, field) { if (list.indexOf(v) < 0) throw new HttpError(400, (field || 'Value') + ' must be one of: ' + list.join(', ') + '.'); return v; }

module.exports = { normEmail, validEmail, audit, notify, sendEmail, publicUser, str, required, isoDate, safeUrl, slugify, oneOf };
