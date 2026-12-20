const AUTH_COOKIE_NAME = 'storehub_session';

const getAuthCookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: process.env.AUTH_COOKIE_SAME_SITE || 'lax',
  path: '/'
});

const setAuthCookie = (res, user) => {
  const token = user.generateToken();
  res.cookie(AUTH_COOKIE_NAME, token, getAuthCookieOptions());
};

const clearAuthCookie = (res) => {
  res.clearCookie(AUTH_COOKIE_NAME, getAuthCookieOptions());
};

export { AUTH_COOKIE_NAME, setAuthCookie, clearAuthCookie };
