const DEFAULT_MAX_PAGE = 10000;
const DEFAULT_MAX_LIMIT = 100;

const parseBoundedInteger = (value, fallback, maximum) => {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isInteger(parsed) || parsed < 1) return fallback;
  return Math.min(parsed, maximum);
};

const getPagination = (pageValue, limitValue, defaultLimit = 50) => {
  const page = parseBoundedInteger(pageValue, 1, DEFAULT_MAX_PAGE);
  const limit = parseBoundedInteger(limitValue, defaultLimit, DEFAULT_MAX_LIMIT);

  return { page, limit, skip: (page - 1) * limit };
};

export default getPagination;
