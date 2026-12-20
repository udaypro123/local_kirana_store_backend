import crypto from 'node:crypto';
import BlacklistedToken from '../models/BlacklistedToken.models.js';

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

const isTokenBlacklisted = async (token) => {
  const tokenHash = hashToken(token);
  const entry = await BlacklistedToken.exists({ tokenHash });
  return Boolean(entry);
};

const blacklistToken = async (token, expiresAt) => {
  if (!token || !Number.isFinite(expiresAt)) {
    throw new Error('Cannot blacklist an invalid token');
  }

  await BlacklistedToken.updateOne(
    { tokenHash: hashToken(token) },
    { $setOnInsert: { expiresAt: new Date(expiresAt * 1000) } },
    { upsert: true }
  );
};

export { isTokenBlacklisted, blacklistToken };
