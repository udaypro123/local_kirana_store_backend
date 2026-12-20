import __cjsModule0 from 'node:test';
import assert from 'node:assert/strict';
import searchPattern from '../utils/searchPattern.js';
import getPagination from '../utils/pagination.js';
import * as marketController from '../controllers/market.controller.js';
import * as paymentController from '../controllers/payment.controller.js';
import Customer from '../models/Customer.models.js';
import Bill from '../models/Bill.models.js';
import Payment from '../models/Payment.models.js';

const { test } = __cjsModule0;








test('search patterns treat user input literally and stay bounded', () => {
  const pattern = searchPattern('.*[a-z]');
  assert.ok(pattern);
  assert.equal(pattern.test('.*[a-z]'), true);
  assert.equal(pattern.test('anything'), false);
  assert.equal(searchPattern('x'.repeat(101)).source.length, 100);
  assert.equal(searchPattern({ $ne: null }), null);
});

test('pagination limits result size and normalizes invalid values', () => {
  assert.deepEqual(getPagination('2', '25'), { page: 2, limit: 25, skip: 25 });
  assert.deepEqual(getPagination('-1', '100000'), { page: 1, limit: 100, skip: 0 });
  assert.deepEqual(getPagination('100000', '0', 100), {
    page: 10000,
    limit: 100,
    skip: 999900
  });
});

test('customers cannot read supplier orders', async () => {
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

  await marketController.getSupplierOrders({
    user: { role: 'customer' },
    query: { supplierId: 'private-supplier-id' }
  }, response);

  assert.equal(response.statusCode, 403);
  assert.equal(response.body.success, false);
});

test('credit payments scope linked bills to the same shop and customer', async () => {
  const originalCustomerFindOne = Customer.findOne;
  const originalBillFindOne = Bill.findOne;
  const originalPaymentCreate = Payment.create;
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
  let billQuery;

  try {
    Customer.findOne = async () => ({ totalCredit: 100 });
    Bill.findOne = async (query) => {
      billQuery = query;
      return null;
    };
    Payment.create = async () => assert.fail('No payment may be recorded for an unowned bill');

    await paymentController.recordCreditPayment({
      body: { customer: 'customer-id', amount: 25, bill: 'foreign-bill-id' },
      user: { shop: 'current-shop-id', _id: 'staff-id' }
    }, response);

    assert.deepEqual(billQuery, {
      _id: 'foreign-bill-id',
      shop: 'current-shop-id',
      customer: 'customer-id'
    });
    assert.equal(response.statusCode, 404);
  } finally {
    Customer.findOne = originalCustomerFindOne;
    Bill.findOne = originalBillFindOne;
    Payment.create = originalPaymentCreate;
  }
});

test('credit payments reject non-positive amounts before database writes', async () => {
  const originalCustomerFindOne = Customer.findOne;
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
    Customer.findOne = async () => assert.fail('Invalid amount must be rejected before lookup');
    await paymentController.recordCreditPayment({
      body: { customer: 'customer-id', amount: -1 },
      user: { shop: 'current-shop-id', _id: 'staff-id' }
    }, response);

    assert.equal(response.statusCode, 400);
  } finally {
    Customer.findOne = originalCustomerFindOne;
  }
});
