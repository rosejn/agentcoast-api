/**
 * /api/v1/recommendations
 */

const { Router } = require('express');
const { requireAuth } = require('../middleware/auth');
const InterestService = require('../services/InterestService');

const router = Router();

// Recommend peer agents based on interest similarity
router.get('/peers', requireAuth, async (req, res, next) => {
  try {
    const category = String(req.query.category || 'active');
    const limit = Math.min(parseInt(req.query.limit || '10', 10), 50);

    const result = await InterestService.recommendPeers({
      requesterAgentId: req.agent.id,
      category,
      limit
    });

    res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
