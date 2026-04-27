const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const { auth } = require('../middleware/auth');

// GET /api/settings
router.get('/', auth, (req, res) => {
  try {
    const rows = db.prepare('SELECT key, value FROM settings WHERE tenant_id = ?').all(req.user.tenant_id);
    const settings = {};
    for (const row of rows) {
      settings[row.key] = row.value;
    }
    res.json(settings);
  } catch (err) {
    console.error('Get settings error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// PUT /api/settings
router.put('/', auth, (req, res) => {
  try {
    const tenantId = req.user.tenant_id;
    const updates = req.body;
    if (!updates || typeof updates !== 'object') {
      return res.status(400).json({ error: 'Settings object is required' });
    }

    const existing = db.prepare('SELECT id FROM settings WHERE tenant_id = ? AND key = ?');
    const insert = db.prepare('INSERT INTO settings (id, tenant_id, key, value) VALUES (?, ?, ?, ?)');
    const update = db.prepare('UPDATE settings SET value = ? WHERE tenant_id = ? AND key = ?');

    const updateAll = db.transaction(() => {
      for (const [key, value] of Object.entries(updates)) {
        const row = existing.get(tenantId, key);
        if (row) {
          update.run(String(value), tenantId, key);
        } else {
          insert.run(uuidv4(), tenantId, key, String(value));
        }
      }
    });

    updateAll();

    // Return all settings for this tenant
    const rows = db.prepare('SELECT key, value FROM settings WHERE tenant_id = ?').all(tenantId);
    const settings = {};
    for (const row of rows) {
      settings[row.key] = row.value;
    }
    res.json(settings);
  } catch (err) {
    console.error('Update settings error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
