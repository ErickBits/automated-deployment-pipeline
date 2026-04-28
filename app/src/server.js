const express = require('express');
const cors = require('cors');
const urlRoutes = require('./routes/url.routes');
const healthRoutes = require('./routes/health.routes');
const errorHandler = require('./middleware/errorHandler');
const { metricsMiddleware, metricsEndpoint } = require('./middleware/metrics');
const { redirectUrl } = require('./controllers/url.controller');

const app = express();

app.use(cors());
app.use(express.json());
app.use(metricsMiddleware);

app.use('/health', healthRoutes);
app.get('/metrics', metricsEndpoint);
app.use('/api/urls', urlRoutes);
app.get('/:code', redirectUrl);

app.use(errorHandler);

module.exports = app;
