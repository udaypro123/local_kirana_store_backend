const getCorsOrigins = () => {
  const isProduction = process.env.NODE_ENV === 'production'
    || process.env.VERCEL_ENV === 'production';
  if (!isProduction) {
    return ['http://localhost:5173', 'http://localhost:3000'];
  }

  return (process.env.FRONTEND_URL || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
    .map((origin) => new URL(origin).origin);
};

export default getCorsOrigins;
