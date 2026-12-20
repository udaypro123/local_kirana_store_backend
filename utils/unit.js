const UNIT_PRECISION = {
  piece: 0,
  pack: 0,
  dozen: 0,
  box: 0,
  g: 0,
  ml: 0,
  kg: 3,
  litre: 3,
  meter: 2
};

const getPrecision = (unit) => UNIT_PRECISION[unit] ?? 3;

const roundByUnit = (value, unit) => {
  const precision = getPrecision(unit);
  const factor = 10 ** precision;
  return Math.round(value * factor) / factor;
};

const normalizeQuantity = (value, unit, { min = 0, allowZero = true } = {}) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  if (!allowZero && num <= 0) return null;
  if (num < min) return null;
  return roundByUnit(num, unit);
};

export { roundByUnit, normalizeQuantity };
