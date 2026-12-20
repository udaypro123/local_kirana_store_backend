import * as __cjsModule0 from '../utils/authCookie.js';
import jwt from 'jsonwebtoken';
import User from '../models/User.models.js';
import asyncHandler from '../utils/asyncHandler.js';
import * as authDbc from '../dbc/auth.dbc.js';

const { AUTH_COOKIE_NAME } = __cjsModule0;


const protect = asyncHandler(async (req, res, next) => {
  const bearerToken = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.slice(7)
    : null;
  const token = req.cookies?.[AUTH_COOKIE_NAME] || bearerToken;

  if (!token) {
    return res.status(401).json({ success: false, message: 'Not authorized, no token' });
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch {
    return res.status(401).json({ success: false, message: 'Token invalid or expired' });
  }

  const [isBlacklisted, user] = await Promise.all([
    authDbc.isTokenBlacklisted(token),
    User.findById(decoded.id)
      .select('-password -otp -refreshToken +tokenVersion')
  ]);

  if (isBlacklisted) {
    return res.status(401).json({ success: false, message: 'Token has been revoked' });
  }

  if (!user || decoded.tokenVersion !== user.tokenVersion) {
    return res.status(401).json({ success: false, message: 'Token invalid or expired' });
  }

  if (!user.isActive) {
    return res.status(401).json({ success: false, message: 'Account is disabled' });
  }

  req.user = user;
  req.authToken = token;
  req.authPayload = decoded;
  return next();
});

const authorize = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) {
    return res.status(403).json({
      success: false,
      message: `Role '${req.user.role}' is not authorized for this action`
    });
  }
  return next();
};

const checkPermission = (permission) => (req, res, next) => {
  if (req.user.role === 'admin' || req.user.role === 'shopOwner') return next();

  const userPermissions = Array.isArray(req.user.permissions) ? req.user.permissions : [];
  if (req.user.role === 'staff' && permission === 'products') return next();

  if (!userPermissions.includes(permission)) {
    return res.status(403).json({
      success: false,
      message: `You don't have permission: ${permission}`
    });
  }
  return next();
};

export { protect, authorize, checkPermission };
