const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const request = require('supertest');
const app = require('../../src/server');

let mongod;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

afterEach(async () => {
  const collections = mongoose.connection.collections;
  for (const key in collections) {
    await collections[key].deleteMany({});
  }
});

describe('POST /api/urls', () => {
  it('creates a short URL and returns 201', async () => {
    const res = await request(app)
      .post('/api/urls')
      .send({ originalUrl: 'https://www.google.com' });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      originalUrl: 'https://www.google.com',
      clicks: 0
    });
    expect(res.body.shortCode).toBeDefined();
    expect(res.body.shortUrl).toContain(res.body.shortCode);
  });

  it('creates a URL with a custom code', async () => {
    const res = await request(app)
      .post('/api/urls')
      .send({ originalUrl: 'https://github.com', customCode: 'gh' });

    expect(res.status).toBe(201);
    expect(res.body.shortCode).toBe('gh');
  });

  it('returns 409 when custom code is already taken', async () => {
    await request(app)
      .post('/api/urls')
      .send({ originalUrl: 'https://github.com', customCode: 'dup' });

    const res = await request(app)
      .post('/api/urls')
      .send({ originalUrl: 'https://gitlab.com', customCode: 'dup' });

    expect(res.status).toBe(409);
  });

  it('returns 400 for invalid URL', async () => {
    const res = await request(app)
      .post('/api/urls')
      .send({ originalUrl: 'not-a-url' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Invalid URL provided');
  });

  it('returns 400 when body is empty', async () => {
    const res = await request(app).post('/api/urls').send({});
    expect(res.status).toBe(400);
  });
});

describe('GET /:code (redirect)', () => {
  it('redirects to the original URL', async () => {
    await request(app)
      .post('/api/urls')
      .send({ originalUrl: 'https://www.example.com', customCode: 'redir' });

    const res = await request(app).get('/redir');

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('https://www.example.com');
  });

  it('increments click count on redirect', async () => {
    await request(app)
      .post('/api/urls')
      .send({ originalUrl: 'https://www.example.com', customCode: 'cnt' });

    await request(app).get('/cnt');
    await request(app).get('/cnt');

    const stats = await request(app).get('/api/urls/cnt/stats');
    expect(stats.body.clicks).toBe(2);
  });

  it('returns 404 for unknown short code', async () => {
    const res = await request(app).get('/nonexistent');
    expect(res.status).toBe(404);
  });
});

describe('GET /api/urls/:code/stats', () => {
  it('returns stats for an existing URL', async () => {
    await request(app)
      .post('/api/urls')
      .send({ originalUrl: 'https://nodejs.org', customCode: 'node' });

    const res = await request(app).get('/api/urls/node/stats');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      shortCode: 'node',
      originalUrl: 'https://nodejs.org',
      clicks: 0
    });
  });

  it('returns 404 for unknown code', async () => {
    const res = await request(app).get('/api/urls/unknown999/stats');
    expect(res.status).toBe(404);
  });
});

describe('GET /api/urls', () => {
  it('returns a paginated list', async () => {
    await request(app).post('/api/urls').send({ originalUrl: 'https://a.com' });
    await request(app).post('/api/urls').send({ originalUrl: 'https://b.com' });

    const res = await request(app).get('/api/urls?page=1&limit=10');

    expect(res.status).toBe(200);
    expect(res.body.urls).toHaveLength(2);
    expect(res.body.pagination).toMatchObject({ page: 1, total: 2 });
  });
});

describe('DELETE /api/urls/:code', () => {
  it('deletes an existing URL', async () => {
    await request(app)
      .post('/api/urls')
      .send({ originalUrl: 'https://delete-me.com', customCode: 'del' });

    const res = await request(app).delete('/api/urls/del');
    expect(res.status).toBe(200);
    expect(res.body.message).toBe('URL deleted successfully');
  });

  it('returns 404 when URL does not exist', async () => {
    const res = await request(app).delete('/api/urls/ghost');
    expect(res.status).toBe(404);
  });
});

describe('GET /health', () => {
  it('returns health status', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.database).toBe('connected');
  });

  it('GET /health/live returns alive', async () => {
    const res = await request(app).get('/health/live');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('alive');
  });

  it('GET /health/ready returns ready when DB is connected', async () => {
    const res = await request(app).get('/health/ready');
    expect(res.status).toBe(200);
  });
});

describe('GET /metrics', () => {
  it('returns Prometheus metrics in text format', async () => {
    const res = await request(app).get('/metrics');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/plain/);
    expect(res.text).toContain('http_requests_total');
  });
});

describe('Error handler middleware', () => {
  it('returns 500 when a route throws an unhandled error', async () => {
    const mongoose = require('mongoose');
    const Url = require('../../src/models/Url');
    const originalFind = Url.find;

    Url.find = jest.fn().mockImplementation(() => {
      throw new Error('Unexpected failure');
    });

    const res = await request(app).get('/api/urls');
    expect(res.status).toBe(500);
    expect(res.body.error).toBeDefined();

    Url.find = originalFind;
  });
});
