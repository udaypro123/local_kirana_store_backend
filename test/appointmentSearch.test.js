import { test } from 'node:test';
import assert from 'node:assert/strict';
import Shop from '../models/Shop.models.js';
import Product from '../models/Product.models.js';
import { validationResult } from 'express-validator';
import { listActiveShops } from '../dbc/appointment.dbc.js';
import { getAllShops } from '../controllers/appointment.controller.js';
import { nearbyDistanceValidation } from '../validators/appointment.validator.js';

test('all is accepted as an Explore distance option', async () => {
  const request = { query: { distanceKm: 'all' } };
  const response = {
    status() { return this; },
    json() {}
  };

  for (const middleware of nearbyDistanceValidation) {
    await middleware(request, response, () => {});
  }

  assert.equal(validationResult(request).isEmpty(), true);
});

test('all shop search does not require customer coordinates or apply a radius', async () => {
  const originalFind = Shop.find;
  const originalAggregate = Product.aggregate;
  let filter;
  let sort;
  const shops = [{ _id: 'shop-id', owner: { name: 'Shop owner' } }];

  try {
    Shop.find = (query) => {
      filter = query;
      return {
        sort(value) {
          sort = value;
          return this;
        },
        select() { return this; },
        populate() { return this; },
        lean: async () => shops
      };
    };
    Product.aggregate = async () => [{ _id: 'shop-id', count: 2 }];

    const responsePromise = new Promise((resolve, reject) => {
      getAllShops(
        { query: { distanceKm: 'all' }, user: {} },
        { json: resolve },
        reject
      );
    });
    const response = await responsePromise;

    assert.deepEqual(filter, { isActive: true });
    assert.deepEqual(sort, { name: 1 });
    assert.equal(response.data[0].productCount, 2);
  } finally {
    Shop.find = originalFind;
    Product.aggregate = originalAggregate;
  }
});

test('distance-limited shop search still applies the existing radius', async () => {
  const originalFind = Shop.find;
  const originalAggregate = Product.aggregate;
  let filter;

  try {
    Shop.find = (query) => {
      filter = query;
      return {
        select() { return this; },
        populate() { return this; },
        lean: async () => []
      };
    };
    Product.aggregate = async () => [];

    await listActiveShops([77.2, 28.6], undefined, 5);

    assert.deepEqual(filter.location.$nearSphere, {
      $geometry: { type: 'Point', coordinates: [77.2, 28.6] },
      $maxDistance: 5000
    });
  } finally {
    Shop.find = originalFind;
    Product.aggregate = originalAggregate;
  }
});
