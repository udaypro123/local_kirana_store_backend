import { createClient } from 'redis';

let client = null;
let connected = false;

export const connectRedis = async () => {
  if (client) return client;

  client = createClient({
    url: process.env.REDIS_URL || 'redis://127.0.0.1:6379',
    socket: {
      connectTimeout: 1500,
      reconnectStrategy: (retries) => retries > 3 ? false : Math.min(retries * 100, 500)
    }
  });

  client.on('error', (error) => {
    if (connected) {
      console.error('Redis connection error:', error.message);
    }
  });

  try {
    await client.connect();
    connected = true;
    console.log('Redis connected');
  } catch (error) {
    connected = false;
    console.warn(`Redis unavailable, using database fallback: ${error.message}`);
  }

  return client;
};

export const isRedisConnected = () => connected;

export const getRedisClient = () => (connected ? client : null);
