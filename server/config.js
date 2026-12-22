'use strict';
/*
 * Server settings, read from environment variables so nothing secret lives in
 * source control.
 *
 *   PORT           port to listen on (default 3000)
 *   HUB_DATA_DIR   folder for the data file, uploaded files and the server key
 *                  (default ./data, which is git-ignored)
 *   HUB_DEMO_MODE  "1" (default) = stakeholder demonstration: seeded fictional
 *                  data, demo sign-in panel, role switcher, simulated email.
 *                  "0" = no demo accounts, no role switcher, no reset.
 *   HUB_PUBLIC_URL base address used in invitation links (default: the address
 *                  the Power User is using, e.g. http://localhost:3000)
 *   HUB_SECURE_COOKIES "1" when served over HTTPS.
 *
 * MRP decisions that are still open are kept configurable in `policy` below
 * and in the data file's `settings` (editable by an Admin), never hard-coded.
 */
const path = require('node:path');

function load(env = process.env) {
  const port = Number(env.PORT || 3000);
  return {
    port,
    dataDir: path.resolve(env.HUB_DATA_DIR || path.join(__dirname, '..', 'data')),
    demoMode: env.HUB_DEMO_MODE !== '0',
    // Base address for invitation links. When unset, the address the request came in on is used.
    publicUrl: env.HUB_PUBLIC_URL ? env.HUB_PUBLIC_URL.replace(/\/$/, '') : null,
    secureCookies: env.HUB_SECURE_COOKIES === '1',
    sessionHours: 12,
    maxUploadBytes: 5 * 1024 * 1024,
    quiet: env.HUB_QUIET === '1'
  };
}

/* Defaults copied into data settings on first run. Admins can change them. */
const DEFAULT_SETTINGS = {
  organisationName: 'Mountain River Partners',
  inviteExpiryDays: 7,
  attendanceFollowUpBelow: 80,
  emailMode: 'simulated', // no approved provider/sender yet
  senderLabel: 'MRP Internship Hub (simulated outbox)',
  lmsIntegration: 'disabled', // optional, pending MRP approval
  policy: {
    // Prototype defaults from the product brief, pending MRP confirmation.
    managerScope: 'organisation',
    managerCanStaff: true,
    coordinatorCanStaff: true,
    powerUsersCanReview: false
  }
};

module.exports = { load, DEFAULT_SETTINGS };
