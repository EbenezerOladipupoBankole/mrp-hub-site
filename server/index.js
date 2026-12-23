'use strict';
/* Start the MRP Internship Hub: `npm start` or `node server/index.js`. */
const { createApp } = require('./app');

const app = createApp();
app.listen().then((port) => {
  const mode = app.cfg.demoMode ? 'DEMO MODE (fictional data, simulated email)' : 'standard mode';
  console.log('MRP Internship Hub running at http://localhost:' + port + ' - ' + mode);
  console.log('Data file: ' + app.store.file);
  if (!app.cfg.demoMode && app.store.find('users', (u) => u.demo)) {
    console.warn('WARNING: this data folder contains demo data. Demo accounts are blocked, but use a new, empty HUB_DATA_DIR for real use.');
  }
});
function stop() { app.close().then(() => process.exit(0)); }
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
