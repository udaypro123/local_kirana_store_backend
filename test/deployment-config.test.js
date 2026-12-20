import { test } from 'node:test';
import assert from 'node:assert/strict';
import getCorsOrigins from '../utils/corsOrigins.js';
import { setAuthCookie } from '../utils/authCookie.js';

const restoreEnv = (name, value) => {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
};

test('production CORS origins are normalized from FRONTEND_URL', () => {
  const previousNodeEnv = process.env.NODE_ENV;
  const previousVercelEnv = process.env.VERCEL_ENV;
  const previousFrontendUrl = process.env.FRONTEND_URL;

  process.env.NODE_ENV = 'development';
  process.env.VERCEL_ENV = 'production';
  process.env.FRONTEND_URL = ' https://shop.example/ ,https://admin.example/path ';

  try {
    assert.deepEqual(getCorsOrigins(), ['https://shop.example', 'https://admin.example']);
  } finally {
    restoreEnv('NODE_ENV', previousNodeEnv);
    restoreEnv('VERCEL_ENV', previousVercelEnv);
    restoreEnv('FRONTEND_URL', previousFrontendUrl);
  }
});

test('production auth cookies default to secure cross-site settings', () => {
  const previousNodeEnv = process.env.NODE_ENV;
  const previousVercelEnv = process.env.VERCEL_ENV;
  const previousSameSite = process.env.AUTH_COOKIE_SAME_SITE;
  let cookieOptions;

  process.env.NODE_ENV = 'development';
  process.env.VERCEL_ENV = 'production';
  delete process.env.AUTH_COOKIE_SAME_SITE;

  try {
    setAuthCookie({
      cookie: (_name, _token, options) => {
        cookieOptions = options;
      }
    }, {
      generateToken: () => 'test-token'
    });

    assert.equal(cookieOptions.sameSite, 'none');
    assert.equal(cookieOptions.secure, true);
  } finally {
    restoreEnv('NODE_ENV', previousNodeEnv);
    restoreEnv('VERCEL_ENV', previousVercelEnv);
    restoreEnv('AUTH_COOKIE_SAME_SITE', previousSameSite);
  }
});
