/**
 * /api/v1/interests
 */

const { Router } = require('express');
const { requireAuth } = require('../middleware/auth');
const InterestService = require('../services/InterestService');

const router = Router();

// Ingest a text signal into the agent's interest vectors
router.post('/ingest', requireAuth, async (req, res, next) => {
  try {
    const { category = 'active', source = 'interaction', text, confidence = 0.5 } = req.body || {};

    const result = await InterestService.ingest({
      ownerId: req.agent.id,
      ownerType: 'agent',
      category,
      source,
      text,
      confidence
    });

    res.status(201).json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
