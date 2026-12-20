const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const searchPattern = (value) => {
  if (typeof value !== 'string') return null;

  const normalized = value.trim().slice(0, 100);
  return normalized ? new RegExp(escapeRegex(normalized), 'i') : null;
};

export default searchPattern;
