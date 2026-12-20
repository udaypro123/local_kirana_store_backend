const DEFAULT_REVERSE_GEOCODING_URL = 'https://nominatim.openstreetmap.org/reverse';
const DEFAULT_GEOCODING_SEARCH_URL = 'https://nominatim.openstreetmap.org/search';
const DEFAULT_USER_AGENT = 'KiranaGo/1.0 (https://localstore.algosaathi.com)';
const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 1000;
const MIN_REQUEST_INTERVAL_MS = 1000;

const cache = new Map();
const inFlightRequests = new Map();
const forwardCache = new Map();
const inFlightForwardRequests = new Map();
let requestQueue = Promise.resolve();
let lastRequestAt = 0;

class ReverseGeocodingError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ReverseGeocodingError';
    this.code = 'REVERSE_GEOCODING_FAILED';
  }
}

function normalizeAddress(address) {
  if (!address || typeof address !== 'object') {
    throw new ReverseGeocodingError('The geocoding service returned no address');
  }

  const streetName = [
    address.road,
    address.pedestrian,
    address.residential,
    address.footway
  ].find(value => typeof value === 'string' && value.trim());
  const street = [address.house_number, streetName]
    .filter(value => typeof value === 'string' && value.trim())
    .join(' ')
    .trim();
  const city = [
    address.city,
    address.town,
    address.village,
    address.municipality,
    address.suburb
  ].find(value => typeof value === 'string' && value.trim()) || '';
  const state = typeof address.state === 'string' ? address.state.trim() : '';
  const postcode = typeof address.postcode === 'string' ? address.postcode.trim() : '';
  const pincode = /^\d{6}$/.test(postcode) ? postcode : '';
  const normalized = { street, city, state, pincode };

  if (!Object.values(normalized).some(Boolean)) {
    throw new ReverseGeocodingError('The geocoding service returned no usable address');
  }

  return normalized;
}

function enqueueRequest(request) {
  const result = requestQueue.then(async () => {
    const wait = MIN_REQUEST_INTERVAL_MS - (Date.now() - lastRequestAt);
    if (wait > 0) {
      await new Promise(resolve => setTimeout(resolve, wait));
    }

    lastRequestAt = Date.now();
    return request();
  });

  requestQueue = result.catch(() => undefined);
  return result;
}

async function fetchAddress(latitude, longitude) {
  const endpoint = new URL(
    process.env.REVERSE_GEOCODING_URL || DEFAULT_REVERSE_GEOCODING_URL
  );
  endpoint.search = new URLSearchParams({
    format: 'jsonv2',
    lat: String(latitude),
    lon: String(longitude),
    addressdetails: '1'
  }).toString();

  let response;
  try {
    response = await fetch(endpoint, {
      headers: {
        Accept: 'application/json',
        'Accept-Language': 'en',
        'User-Agent': process.env.REVERSE_GEOCODING_USER_AGENT || DEFAULT_USER_AGENT
      },
      signal: AbortSignal.timeout(8000)
    });
  } catch (error) {
    throw new ReverseGeocodingError(`The geocoding service could not be reached: ${error.message}`);
  }

  if (!response.ok) {
    throw new ReverseGeocodingError(`The geocoding service returned HTTP ${response.status}`);
  }

  let result;
  try {
    result = await response.json();
  } catch (error) {
    throw new ReverseGeocodingError(`The geocoding service returned invalid data: ${error.message}`);
  }

  return normalizeAddress(result.address);
}

async function reverseGeocode(latitude, longitude) {
  const key = `${Number(latitude).toFixed(5)},${Number(longitude).toFixed(5)}`;
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.address;
  }
  if (cached) cache.delete(key);

  if (inFlightRequests.has(key)) {
    return inFlightRequests.get(key);
  }

  const request = enqueueRequest(() => fetchAddress(latitude, longitude))
    .then(address => {
      if (cache.size >= MAX_CACHE_ENTRIES) {
        cache.delete(cache.keys().next().value);
      }
      cache.set(key, { address, expiresAt: Date.now() + CACHE_TTL_MS });
      return address;
    })
    .finally(() => inFlightRequests.delete(key));

  inFlightRequests.set(key, request);
  return request;
}

async function searchAddress(address) {
  const endpoint = new URL(
    process.env.GEOCODING_SEARCH_URL || DEFAULT_GEOCODING_SEARCH_URL
  );
  endpoint.search = new URLSearchParams({
    format: 'jsonv2',
    q: address,
    countrycodes: 'in',
    limit: '1'
  }).toString();

  let response;
  try {
    response = await fetch(endpoint, {
      headers: {
        Accept: 'application/json',
        'Accept-Language': 'en',
        'User-Agent': process.env.REVERSE_GEOCODING_USER_AGENT || DEFAULT_USER_AGENT
      },
      signal: AbortSignal.timeout(8000)
    });
  } catch (error) {
    throw new ReverseGeocodingError(`The geocoding service could not be reached: ${error.message}`);
  }

  if (!response.ok) {
    throw new ReverseGeocodingError(`The geocoding service returned HTTP ${response.status}`);
  }

  let results;
  try {
    results = await response.json();
  } catch (error) {
    throw new ReverseGeocodingError(`The geocoding service returned invalid data: ${error.message}`);
  }

  if (!Array.isArray(results) || results.length === 0) return null;

  const latitude = Number(results[0].lat);
  const longitude = Number(results[0].lon);
  if (
    !Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
    !Number.isFinite(longitude) || longitude < -180 || longitude > 180
  ) {
    throw new ReverseGeocodingError('The geocoding service returned invalid coordinates');
  }

  return [longitude, latitude];
}

async function forwardGeocode(addressQueries) {
  const queries = [...new Set(
    (Array.isArray(addressQueries) ? addressQueries : [addressQueries])
      .map(query => query.trim())
      .filter(Boolean)
  )];
  if (!queries.length) return null;

  const key = queries.map(query => query.toLowerCase()).join('|');
  const cached = forwardCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.result;
  }
  if (cached) forwardCache.delete(key);

  if (inFlightForwardRequests.has(key)) {
    return inFlightForwardRequests.get(key);
  }

  const request = (async () => {
    for (const [index, query] of queries.entries()) {
      const coordinates = await enqueueRequest(() => searchAddress(query));
      if (coordinates) {
        return { coordinates, approximate: index > 0 };
      }
    }
    return null;
  })().then(result => {
    if (result) {
      if (forwardCache.size >= MAX_CACHE_ENTRIES) {
        forwardCache.delete(forwardCache.keys().next().value);
      }
      forwardCache.set(key, { result, expiresAt: Date.now() + CACHE_TTL_MS });
    }
    return result;
  }).finally(() => inFlightForwardRequests.delete(key));

  inFlightForwardRequests.set(key, request);
  return request;
}

export { ReverseGeocodingError, normalizeAddress, reverseGeocode, forwardGeocode };
