const { nanoid } = require('nanoid');
const validator = require('validator');
const Url = require('../models/Url');
const { urlsCreatedTotal, urlRedirectsTotal } = require('../middleware/metrics');

const createShortUrl = async (req, res, next) => {
  try {
    const { originalUrl, customCode } = req.body;

    if (!originalUrl || !validator.isURL(originalUrl)) {
      return res.status(400).json({ error: 'Invalid URL provided' });
    }

    const shortCode = customCode || nanoid(8);

    if (customCode) {
      const existing = await Url.findOne({ shortCode: customCode });
      if (existing) {
        return res.status(409).json({ error: 'Short code already in use' });
      }
    }

    const url = await Url.create({ originalUrl, shortCode });
    urlsCreatedTotal.inc();

    const baseUrl = process.env.BASE_URL || 'http://localhost:3000';
    return res.status(201).json({
      shortUrl: `${baseUrl}/${url.shortCode}`,
      shortCode: url.shortCode,
      originalUrl: url.originalUrl,
      clicks: url.clicks,
      createdAt: url.createdAt
    });
  } catch (err) {
    next(err);
  }
};

const redirectUrl = async (req, res, next) => {
  try {
    const { code } = req.params;
    const url = await Url.findOneAndUpdate(
      { shortCode: code },
      { $inc: { clicks: 1 } },
      { new: true }
    );

    if (!url) {
      return res.status(404).json({ error: 'Short URL not found' });
    }

    urlRedirectsTotal.inc();
    return res.redirect(url.originalUrl);
  } catch (err) {
    next(err);
  }
};

const getStats = async (req, res, next) => {
  try {
    const { code } = req.params;
    const url = await Url.findOne({ shortCode: code });

    if (!url) {
      return res.status(404).json({ error: 'Short URL not found' });
    }

    return res.json({
      shortCode: url.shortCode,
      originalUrl: url.originalUrl,
      clicks: url.clicks,
      createdAt: url.createdAt
    });
  } catch (err) {
    next(err);
  }
};

const listUrls = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 10));
    const skip = (page - 1) * limit;

    const [urls, total] = await Promise.all([
      Url.find({}, '-__v').sort({ createdAt: -1 }).skip(skip).limit(limit),
      Url.countDocuments()
    ]);

    return res.json({
      urls,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (err) {
    next(err);
  }
};

const deleteUrl = async (req, res, next) => {
  try {
    const { code } = req.params;
    const url = await Url.findOneAndDelete({ shortCode: code });

    if (!url) {
      return res.status(404).json({ error: 'Short URL not found' });
    }

    return res.json({ message: 'URL deleted successfully' });
  } catch (err) {
    next(err);
  }
};

module.exports = { createShortUrl, redirectUrl, getStats, listUrls, deleteUrl };
