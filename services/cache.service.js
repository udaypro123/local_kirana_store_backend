import { getRedisClient } from '../config/redis.js';
import { customerShopsKey } from '../cache/cacheKeys.js';

const memoryCache = new Map();

export const getCachedJson = async (key) => {
  const redis = getRedisClient();
  if (redis) {
    try {
      const value = await redis.get(key);
      return value ? JSON.parse(value) : null;
    } catch {
      return null;
    }
  }

  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt && entry.expiresAt <= Date.now()) {
    memoryCache.delete(key);
    return null;
  }
  return entry.value;
};

export const setCachedJson = async (key, value, ttlSeconds = 300) => {
  const redis = getRedisClient();
  if (redis) {
    try {
      await redis.set(key, JSON.stringify(value), { EX: ttlSeconds });
    } catch {
      memoryCache.set(key, {
        value,
        expiresAt: Date.now() + (ttlSeconds * 1000)
      });
    }
  } else {
    memoryCache.set(key, {
      value,
      expiresAt: Date.now() + (ttlSeconds * 1000)
    });
  }
};

export const deleteCachedKeys = async (...keys) => {
  const redis = getRedisClient();
  if (redis && keys.length) {
    try {
      await redis.del(keys);
    } catch {
      // Memory fallback cleanup happens below.
    }
  }
  keys.forEach((key) => memoryCache.delete(key));
};

export const addShopToCustomerCache = async (customerId, shopId) => {
  const redis = getRedisClient();
  const key = customerShopsKey(customerId);
  if (redis) {
    try {
      await redis.sAdd(key, shopId);
    } catch {
      const shops = memoryCache.get(key)?.value || [];
      memoryCache.set(key, {
        value: [...new Set([...shops, shopId])]
      });
    }
  } else {
    const shops = memoryCache.get(key)?.value || [];
    memoryCache.set(key, {
      value: [...new Set([...shops, shopId])]
    });
  }
};
