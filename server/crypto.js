'use strict';
/*
 * Passwords, session ids and invitation tokens.
 *
 * Invitation tokens: 32 random bytes. The server stores a SHA-256 hash (used
 * to look the token up) and an AES-256-GCM encrypted copy (used only so "Copy
 * Link" can return the same active link without invalidating it). The raw
 * token is never written to the data file or to logs. The encryption key is
 * generated on first run in the data folder, which is git-ignored.
 */
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(String(pw), salt, 32, { N: 16384, r: 8, p: 1 });
  return 'scrypt$' + salt.toString('base64') + '$' + hash.toString('base64');
}
function verifyPassword(pw, stored) {
  if (!stored || !stored.startsWith('scrypt$')) return false;
  const [, s, h] = stored.split('$');
  const hash = crypto.scryptSync(String(pw), Buffer.from(s, 'base64'), 32, { N: 16384, r: 8, p: 1 });
  const want = Buffer.from(h, 'base64');
  return want.length === hash.length && crypto.timingSafeEqual(want, hash);
}

function randomToken() { return crypto.randomBytes(32).toString('base64url'); }
function sha256(s) { return crypto.createHash('sha256').update(String(s)).digest('hex'); }

function keyring(dataDir) {
  const file = path.join(dataDir, 'server.key');
  if (!fs.existsSync(file)) fs.writeFileSync(file, crypto.randomBytes(32).toString('base64'), { mode: 0o600 });
  const key = Buffer.from(fs.readFileSync(file, 'utf8').trim(), 'base64');
  return {
    encrypt(text) {
      const iv = crypto.randomBytes(12);
      const c = crypto.createCipheriv('aes-256-gcm', key, iv);
      const enc = Buffer.concat([c.update(String(text), 'utf8'), c.final()]);
      return [iv, c.getAuthTag(), enc].map((b) => b.toString('base64')).join('.');
    },
    decrypt(blob) {
      const [iv, tag, enc] = String(blob).split('.').map((s) => Buffer.from(s, 'base64'));
      const d = crypto.createDecipheriv('aes-256-gcm', key, iv);
      d.setAuthTag(tag);
      return Buffer.concat([d.update(enc), d.final()]).toString('utf8');
    }
  };
}

module.exports = { hashPassword, verifyPassword, randomToken, sha256, keyring };
