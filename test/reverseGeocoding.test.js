import __cjsModule0 from 'node:test';
import * as __cjsModule1 from '../services/reverseGeocoding.service.js';
import assert from 'node:assert/strict';
import Shop from '../models/Shop.models.js';
import User from '../models/User.models.js';
import * as shopController from '../controllers/shop.controller.js';
import * as authController from '../controllers/auth.controller.js';

const { test } = __cjsModule0;




const {
  normalizeAddress,
  ReverseGeocodingError,
  forwardGeocode
} = __cjsModule1;

test('normalizes a geocoder result into shop address fields', () => {
  assert.deepEqual(normalizeAddress({
    road: 'Main Road',
    house_number: '12',
    town: 'Jaipur',
    state: 'Rajasthan',
    postcode: '302001'
  }), {
    street: '12 Main Road',
    city: 'Jaipur',
    state: 'Rajasthan',
    pincode: '302001'
  });
});

test('uses village when the geocoder has no city or town', () => {
  assert.deepEqual(normalizeAddress({
    village: 'Rampur',
    state: 'Uttar Pradesh',
    postcode: 'not available'
  }), {
    street: '',
    city: 'Rampur',
    state: 'Uttar Pradesh',
    pincode: ''
  });
});

test('rejects geocoder results without usable address fields', () => {
  assert.throws(
    () => normalizeAddress({ country: 'India' }),
    ReverseGeocodingError
  );
});

test('retries manual address lookup with a broader query', async () => {
  const originalFetch = global.fetch;
  const originalGeocodingUrl = process.env.GEOCODING_SEARCH_URL;
  const originalUserAgent = process.env.REVERSE_GEOCODING_USER_AGENT;
  const requestUrls = [];

  try {
    process.env.GEOCODING_SEARCH_URL = 'https://geocoder.example/search';
    process.env.REVERSE_GEOCODING_USER_AGENT = 'KiranaGo test';
    global.fetch = async (url) => {
      const requestUrl = new URL(url);
      requestUrls.push(requestUrl);
      return {
        ok: true,
        json: async () => requestUrls.length === 1
          ? []
          : [{ lat: '26.9124', lon: '75.7873' }]
      };
    };

    assert.deepEqual(await forwardGeocode([
      '12 Market Road, Jaipur, Rajasthan, 302001, India',
      '12 Market Road, Jaipur, Rajasthan, India'
    ]), {
      coordinates: [75.7873, 26.9124],
      approximate: true
    });
    assert.equal(requestUrls[0].hostname, 'geocoder.example');
    assert.equal(requestUrls[0].searchParams.get('q'), '12 Market Road, Jaipur, Rajasthan, 302001, India');
    assert.equal(requestUrls[1].searchParams.get('q'), '12 Market Road, Jaipur, Rajasthan, India');
    assert.equal(requestUrls[0].searchParams.get('countrycodes'), 'in');
  } finally {
    global.fetch = originalFetch;
    if (originalGeocodingUrl === undefined) delete process.env.GEOCODING_SEARCH_URL;
    else process.env.GEOCODING_SEARCH_URL = originalGeocodingUrl;
    if (originalUserAgent === undefined) delete process.env.REVERSE_GEOCODING_USER_AGENT;
    else process.env.REVERSE_GEOCODING_USER_AGENT = originalUserAgent;
  }
});

test('saves manually geocoded customer location and address together', async () => {
  const originalFetch = global.fetch;
  const originalFindByIdAndUpdate = User.findByIdAndUpdate;
  const originalGeocodingUrl = process.env.GEOCODING_SEARCH_URL;
  let updates;
  const response = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    }
  };

  try {
    process.env.GEOCODING_SEARCH_URL = 'https://geocoder.example/search';
    global.fetch = async () => ({
      ok: true,
      json: async () => [{ lat: '26.9124', lon: '75.7873' }]
    });
    User.findByIdAndUpdate = (_id, update) => {
      updates = update.$set;
      return {
        select: async () => ({ location: updates.location, address: updates.address })
      };
    };

    await authController.updateLocationFromAddress({
      body: { street: '12 Market Road', city: 'Jaipur', state: 'Rajasthan', pincode: '302001' },
      user: { _id: 'customer-id' }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.deepEqual(updates.location, {
      type: 'Point',
      coordinates: [75.7873, 26.9124]
    });
    assert.deepEqual(updates.address, {
      street: '12 Market Road',
      city: 'Jaipur',
      state: 'Rajasthan',
      pincode: '302001'
    });
  } finally {
    global.fetch = originalFetch;
    User.findByIdAndUpdate = originalFindByIdAndUpdate;
    if (originalGeocodingUrl === undefined) delete process.env.GEOCODING_SEARCH_URL;
    else process.env.GEOCODING_SEARCH_URL = originalGeocodingUrl;
  }
});

test('does not save a manual address when geocoding finds no match', async () => {
  const originalFetch = global.fetch;
  const originalFindByIdAndUpdate = User.findByIdAndUpdate;
  const originalGeocodingUrl = process.env.GEOCODING_SEARCH_URL;
  const response = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    }
  };

  try {
    process.env.GEOCODING_SEARCH_URL = 'https://geocoder.example/search';
    global.fetch = async () => ({ ok: true, json: async () => [] });
    User.findByIdAndUpdate = () => {
      throw new Error('A location must not be saved without resolved coordinates');
    };

    await authController.updateLocationFromAddress({
      body: { city: 'No Match City' },
      user: { _id: 'customer-id' }
    }, response);

    assert.equal(response.statusCode, 422);
    assert.equal(response.body.code, 'LOCATION_ADDRESS_NOT_FOUND');
  } finally {
    global.fetch = originalFetch;
    User.findByIdAndUpdate = originalFindByIdAndUpdate;
    if (originalGeocodingUrl === undefined) delete process.env.GEOCODING_SEARCH_URL;
    else process.env.GEOCODING_SEARCH_URL = originalGeocodingUrl;
  }
});

test('updates customer GPS location and replaces the previous address', async () => {
  const originalFetch = global.fetch;
  const originalFindByIdAndUpdate = User.findByIdAndUpdate;
  const originalGeocodingUrl = process.env.REVERSE_GEOCODING_URL;
  let updates;
  let requestUrl;
  const response = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    }
  };

  try {
    process.env.REVERSE_GEOCODING_URL = 'https://geocoder.example/reverse';
    global.fetch = async (url) => {
      requestUrl = new URL(url);
      return {
        ok: true,
        json: async () => ({
          address: {
            road: 'New Road',
            city: 'Jaipur',
            state: 'Rajasthan',
            postcode: '302001'
          }
        })
      };
    };
    User.findByIdAndUpdate = (_id, update) => {
      updates = update;
      return {
        select: async () => ({ location: update.$set.location, address: update.$set.address })
      };
    };

    await authController.updateLocation({
      body: { latitude: 26.9131, longitude: 75.7889 },
      user: { _id: 'customer-id' }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(requestUrl.searchParams.get('lat'), '26.9131');
    assert.deepEqual(updates.$set.location, {
      type: 'Point',
      coordinates: [75.7889, 26.9131]
    });
    assert.deepEqual(updates.$set.address, {
      street: 'New Road',
      city: 'Jaipur',
      state: 'Rajasthan',
      pincode: '302001'
    });
    assert.equal(response.body.addressLookupFailed, false);
  } finally {
    global.fetch = originalFetch;
    User.findByIdAndUpdate = originalFindByIdAndUpdate;
    if (originalGeocodingUrl === undefined) delete process.env.REVERSE_GEOCODING_URL;
    else process.env.REVERSE_GEOCODING_URL = originalGeocodingUrl;
  }
});

test('clears a stale customer address when GPS reverse geocoding fails', async () => {
  const originalFetch = global.fetch;
  const originalFindByIdAndUpdate = User.findByIdAndUpdate;
  const originalGeocodingUrl = process.env.REVERSE_GEOCODING_URL;
  let updates;
  const response = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    }
  };

  try {
    process.env.REVERSE_GEOCODING_URL = 'https://geocoder.example/reverse';
    global.fetch = async () => ({ ok: false, status: 503 });
    User.findByIdAndUpdate = (_id, update) => {
      updates = update;
      return {
        select: async () => ({ location: update.$set.location })
      };
    };

    await authController.updateLocation({
      body: { latitude: 27.1, longitude: 75.1 },
      user: { _id: 'customer-id' }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.addressLookupFailed, true);
    assert.deepEqual(updates.$set.location.coordinates, [75.1, 27.1]);
    assert.deepEqual(updates.$unset, { address: 1 });
  } finally {
    global.fetch = originalFetch;
    User.findByIdAndUpdate = originalFindByIdAndUpdate;
    if (originalGeocodingUrl === undefined) delete process.env.REVERSE_GEOCODING_URL;
    else process.env.REVERSE_GEOCODING_URL = originalGeocodingUrl;
  }
});

test('saves GPS coordinates and the reverse-geocoded shop address together', async () => {
  const originalFetch = global.fetch;
  const originalFindOneAndUpdate = Shop.findOneAndUpdate;
  const originalGeocodingUrl = process.env.REVERSE_GEOCODING_URL;
  const originalUserAgent = process.env.REVERSE_GEOCODING_USER_AGENT;
  const response = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    }
  };
  let updateQuery;
  let updates;
  let requestUrl;

  try {
    process.env.REVERSE_GEOCODING_URL = 'https://geocoder.example/reverse';
    process.env.REVERSE_GEOCODING_USER_AGENT = 'KiranaGo test';
    global.fetch = async (url) => {
      requestUrl = new URL(url);
      return {
        ok: true,
        json: async () => ({
          address: {
            road: 'Market Road',
            city: 'Jaipur',
            state: 'Rajasthan',
            postcode: '302001'
          }
        })
      };
    };
    Shop.findOneAndUpdate = async (query, update) => {
      updateQuery = query;
      updates = update.$set;
      return { location: updates.location, address: updates.address };
    };

    await shopController.updateShopLocation({
      body: { latitude: 26.9124, longitude: 75.7873 },
      user: { shop: 'shop-id', _id: 'owner-id' }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(requestUrl.hostname, 'geocoder.example');
    assert.equal(requestUrl.searchParams.get('lat'), '26.9124');
    assert.deepEqual(updateQuery, { _id: 'shop-id', owner: 'owner-id' });
    assert.deepEqual(updates.location, {
      type: 'Point',
      coordinates: [75.7873, 26.9124]
    });
    assert.deepEqual(updates['address.street'], 'Market Road');
    assert.deepEqual(updates['address.city'], 'Jaipur');
    assert.deepEqual(updates['address.state'], 'Rajasthan');
    assert.deepEqual(updates['address.pincode'], '302001');
  } finally {
    global.fetch = originalFetch;
    Shop.findOneAndUpdate = originalFindOneAndUpdate;
    if (originalGeocodingUrl === undefined) delete process.env.REVERSE_GEOCODING_URL;
    else process.env.REVERSE_GEOCODING_URL = originalGeocodingUrl;
    if (originalUserAgent === undefined) delete process.env.REVERSE_GEOCODING_USER_AGENT;
    else process.env.REVERSE_GEOCODING_USER_AGENT = originalUserAgent;
  }
});

test('still saves GPS coordinates when reverse geocoding is unavailable', async () => {
  const originalFetch = global.fetch;
  const originalFindOneAndUpdate = Shop.findOneAndUpdate;
  const originalGeocodingUrl = process.env.REVERSE_GEOCODING_URL;
  let updates;
  const response = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    }
  };

  try {
    process.env.REVERSE_GEOCODING_URL = 'https://geocoder.example/reverse';
    global.fetch = async () => ({ ok: false, status: 503 });
    Shop.findOneAndUpdate = async (_query, update) => {
      updates = update.$set;
      return { location: updates.location, address: { city: 'Existing city' } };
    };

    await shopController.updateShopLocation({
      body: { latitude: 27.1, longitude: 75.1 },
      user: { shop: 'shop-id', _id: 'owner-id' }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.addressLookupFailed, true);
    assert.deepEqual(updates.location.coordinates, [75.1, 27.1]);
    assert.equal(Object.keys(updates).some(key => key.startsWith('address.')), false);
  } finally {
    global.fetch = originalFetch;
    Shop.findOneAndUpdate = originalFindOneAndUpdate;
    if (originalGeocodingUrl === undefined) delete process.env.REVERSE_GEOCODING_URL;
    else process.env.REVERSE_GEOCODING_URL = originalGeocodingUrl;
  }
});
