const express = require('express');
const router = express.Router();
const Analysis = require('../models/Analysis');

router.get('/:id', async (req, res) => {
  try {
    const doc = await Analysis.findById(req.params.id).lean();
    if (!doc) return res.status(404).json({ error: 'Result not found' });
    res.json(doc);
  } catch (err) {
    console.error('GET /results/:id error', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;