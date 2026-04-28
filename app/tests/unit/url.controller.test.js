jest.mock('../../src/models/Url');
jest.mock('nanoid', () => ({ nanoid: () => 'abc12345' }));
jest.mock('../../src/middleware/metrics', () => ({
  urlsCreatedTotal: { inc: jest.fn() },
  urlRedirectsTotal: { inc: jest.fn() }
}));

const Url = require('../../src/models/Url');
const {
  createShortUrl,
  redirectUrl,
  getStats,
  listUrls,
  deleteUrl
} = require('../../src/controllers/url.controller');

const mockRes = () => {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  res.redirect = jest.fn().mockReturnValue(res);
  return res;
};

const mockNext = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
});

describe('createShortUrl', () => {
  it('returns 400 when originalUrl is missing', async () => {
    const req = { body: {} };
    const res = mockRes();
    await createShortUrl(req, res, mockNext);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ error: 'Invalid URL provided' });
  });

  it('returns 400 when originalUrl is invalid', async () => {
    const req = { body: { originalUrl: 'not-a-url' } };
    const res = mockRes();
    await createShortUrl(req, res, mockNext);
    expect(res.status).toHaveBeenCalledWith(400);
  });

  it('creates a short URL successfully', async () => {
    const req = { body: { originalUrl: 'https://example.com' } };
    const res = mockRes();
    const fakeUrl = {
      shortCode: 'abc12345',
      originalUrl: 'https://example.com',
      clicks: 0,
      createdAt: new Date()
    };
    Url.findOne = jest.fn().mockResolvedValue(null);
    Url.create = jest.fn().mockResolvedValue(fakeUrl);

    await createShortUrl(req, res, mockNext);

    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ shortCode: 'abc12345', originalUrl: 'https://example.com' })
    );
  });

  it('returns 409 when customCode is already taken', async () => {
    const req = { body: { originalUrl: 'https://example.com', customCode: 'taken' } };
    const res = mockRes();
    Url.findOne = jest.fn().mockResolvedValue({ shortCode: 'taken' });

    await createShortUrl(req, res, mockNext);

    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith({ error: 'Short code already in use' });
  });

  it('calls next on database error', async () => {
    const req = { body: { originalUrl: 'https://example.com' } };
    const res = mockRes();
    Url.create = jest.fn().mockRejectedValue(new Error('DB error'));

    await createShortUrl(req, res, mockNext);

    expect(mockNext).toHaveBeenCalledWith(expect.any(Error));
  });
});

describe('redirectUrl', () => {
  it('redirects to the original URL', async () => {
    const req = { params: { code: 'abc12345' } };
    const res = mockRes();
    Url.findOneAndUpdate = jest
      .fn()
      .mockResolvedValue({ originalUrl: 'https://example.com', clicks: 1 });

    await redirectUrl(req, res, mockNext);

    expect(res.redirect).toHaveBeenCalledWith('https://example.com');
  });

  it('returns 404 when code does not exist', async () => {
    const req = { params: { code: 'nope1234' } };
    const res = mockRes();
    Url.findOneAndUpdate = jest.fn().mockResolvedValue(null);

    await redirectUrl(req, res, mockNext);

    expect(res.status).toHaveBeenCalledWith(404);
  });
});

describe('getStats', () => {
  it('returns stats for a valid code', async () => {
    const req = { params: { code: 'abc12345' } };
    const res = mockRes();
    Url.findOne = jest.fn().mockResolvedValue({
      shortCode: 'abc12345',
      originalUrl: 'https://example.com',
      clicks: 42,
      createdAt: new Date()
    });

    await getStats(req, res, mockNext);

    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ clicks: 42 }));
  });

  it('returns 404 when code does not exist', async () => {
    const req = { params: { code: 'nope1234' } };
    const res = mockRes();
    Url.findOne = jest.fn().mockResolvedValue(null);

    await getStats(req, res, mockNext);

    expect(res.status).toHaveBeenCalledWith(404);
  });
});

describe('listUrls', () => {
  it('returns paginated list of URLs', async () => {
    const req = { query: { page: '1', limit: '5' } };
    const res = mockRes();
    const fakeUrls = [{ shortCode: 'abc12345', originalUrl: 'https://example.com', clicks: 0 }];
    Url.find = jest.fn().mockReturnValue({
      sort: jest.fn().mockReturnValue({
        skip: jest.fn().mockReturnValue({
          limit: jest.fn().mockResolvedValue(fakeUrls)
        })
      })
    });
    Url.countDocuments = jest.fn().mockResolvedValue(1);

    await listUrls(req, res, mockNext);

    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ pagination: expect.objectContaining({ total: 1 }) })
    );
  });
});

describe('deleteUrl', () => {
  it('deletes a URL successfully', async () => {
    const req = { params: { code: 'abc12345' } };
    const res = mockRes();
    Url.findOneAndDelete = jest
      .fn()
      .mockResolvedValue({ shortCode: 'abc12345', originalUrl: 'https://example.com' });

    await deleteUrl(req, res, mockNext);

    expect(res.json).toHaveBeenCalledWith({ message: 'URL deleted successfully' });
  });

  it('returns 404 when code does not exist', async () => {
    const req = { params: { code: 'nope1234' } };
    const res = mockRes();
    Url.findOneAndDelete = jest.fn().mockResolvedValue(null);

    await deleteUrl(req, res, mockNext);

    expect(res.status).toHaveBeenCalledWith(404);
  });
});
