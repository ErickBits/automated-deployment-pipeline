const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');

router.get('/', (req, res) => {
  const dbState = mongoose.connection.readyState;
  const dbStatus = dbState === 1 ? 'connected' : 'disconnected';
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    database: dbStatus,
    uptime: process.uptime()
  });
});

router.get('/live', (_req, res) => res.json({ status: 'alive' }));

router.get('/ready', (_req, res) => {
  if (mongoose.connection.readyState === 1) {
    return res.json({ status: 'ready' });
  }
  return res.status(503).json({ status: 'not ready', database: 'disconnected' });
});

module.exports = router;
