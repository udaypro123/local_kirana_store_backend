const AUTH_COOKIE_NAME = 'storehub_session';

const getAuthCookieOptions = () => {
  const isProduction = process.env.NODE_ENV === 'production'
    || process.env.VERCEL_ENV === 'production';

  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: process.env.AUTH_COOKIE_SAME_SITE || (isProduction ? 'none' : 'lax'),
    path: '/'
  };
};

const setAuthCookie = (res, user) => {
  const token = user.generateToken();
  res.cookie(AUTH_COOKIE_NAME, token, getAuthCookieOptions());
};

const clearAuthCookie = (res) => {
  res.clearCookie(AUTH_COOKIE_NAME, getAuthCookieOptions());
};

export { AUTH_COOKIE_NAME, setAuthCookie, clearAuthCookie };
