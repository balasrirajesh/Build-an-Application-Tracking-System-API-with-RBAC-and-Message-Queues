const jwt = require('jsonwebtoken');
const { authenticateToken, requireRole, JWT_SECRET } = require('../src/middleware/auth');

function createMockReqRes(headers = {}, user = null) {
  const req = {
    headers,
    user
  };
  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis()
  };
  const next = jest.fn();
  return { req, res, next };
}

describe('RBAC & Auth Middleware', () => {
  describe('authenticateToken', () => {
    test('returns 401 if Authorization header is missing', () => {
      const { req, res, next } = createMockReqRes({});
      authenticateToken(req, res, next);
      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ error: expect.stringMatching(/missing/i) }));
      expect(next).not.toHaveBeenCalled();
    });

    test('returns 401 if token is invalid', () => {
      const { req, res, next } = createMockReqRes({ authorization: 'Bearer invalid_token_123' });
      authenticateToken(req, res, next);
      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ error: expect.stringMatching(/invalid/i) }));
      expect(next).not.toHaveBeenCalled();
    });

    test('attaches user to req and calls next if token is valid', () => {
      const payload = { id: 'u-1', email: 'test@example.com', role: 'recruiter', company_id: 'c-1' };
      const token = jwt.sign(payload, JWT_SECRET);

      const { req, res, next } = createMockReqRes({ authorization: `Bearer ${token}` });
      authenticateToken(req, res, next);

      expect(req.user).toBeDefined();
      expect(req.user.id).toBe('u-1');
      expect(req.user.role).toBe('recruiter');
      expect(next).toHaveBeenCalled();
    });
  });

  describe('requireRole', () => {
    test('calls next if user role is included in allowedRoles', () => {
      const middleware = requireRole(['recruiter', 'hiring_manager']);
      const { req, res, next } = createMockReqRes({}, { role: 'recruiter' });

      middleware(req, res, next);
      expect(next).toHaveBeenCalled();
      expect(res.status).not.toHaveBeenCalled();
    });

    test('returns 403 Forbidden if user role is not allowed', () => {
      const middleware = requireRole(['recruiter']);
      const { req, res, next } = createMockReqRes({}, { role: 'candidate' });

      middleware(req, res, next);
      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ error: expect.stringMatching(/Forbidden/i) }));
      expect(next).not.toHaveBeenCalled();
    });

    test('returns 401 if user is missing on req', () => {
      const middleware = requireRole(['recruiter']);
      const { req, res, next } = createMockReqRes({}, null);

      middleware(req, res, next);
      expect(res.status).toHaveBeenCalledWith(401);
      expect(next).not.toHaveBeenCalled();
    });
  });
});
