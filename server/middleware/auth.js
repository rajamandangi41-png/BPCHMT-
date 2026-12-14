import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';

export function signAdminToken(admin, jwtSecret) {
  return jwt.sign(
    {
      sub: admin.id,
      email: admin.email,
      fullName: admin.full_name,
      role: admin.role || 'admin',
    },
    jwtSecret,
    { expiresIn: '12h' }
  );
}

export function createRequireAdmin(jwtSecret) {
  return function requireAdmin(req, res, next) {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      return res.status(401).json({ error: 'Authentication required. Please sign in as an administrator.' });
    }
    try {
      const payload = jwt.verify(token, jwtSecret);
      req.admin = {
        id: payload.sub,
        email: payload.email,
        fullName: payload.fullName,
        role: payload.role,
      };
      return next();
    } catch {
      return res.status(401).json({ error: 'Invalid or expired admin session. Please log in again.' });
    }
  };
}

export function createRateLimiters({ enabled = true } = {}) {
  const skip = () => !enabled;

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
    skip,
    message: { error: 'Too many requests. Please wait a moment and try again.' },
  });

  const submissionLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 40,
    standardHeaders: true,
    legacyHeaders: false,
    skip,
    message: { error: 'Too many submission attempts. Please slow down and verify your entries.' },
  });

  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    skip,
    message: { error: 'Too many login attempts. Please try again after 15 minutes.' },
  });

  return { apiLimiter, submissionLimiter, loginLimiter };
}
