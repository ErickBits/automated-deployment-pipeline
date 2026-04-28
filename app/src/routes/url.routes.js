const express = require('express');
const router = express.Router();
const {
  createShortUrl,
  getStats,
  listUrls,
  deleteUrl
} = require('../controllers/url.controller');

router.post('/', createShortUrl);
router.get('/', listUrls);
router.get('/:code/stats', getStats);
router.delete('/:code', deleteUrl);

module.exports = router;
