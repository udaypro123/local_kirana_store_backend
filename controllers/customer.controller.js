import Customer from '../models/Customer.models.js';
import Bill from '../models/Bill.models.js';
import Payment from '../models/Payment.models.js';
import searchPattern from '../utils/searchPattern.js';
import getPagination from '../utils/pagination.js';

// @desc    Get all customers
// @route   GET /api/customers
export const getCustomers = async (req, res) => {
  try {
    const { search, page = 1, limit = 50, hasCredit } = req.query;
    const query = { shop: req.user.shop };
    const pagination = getPagination(page, limit);

    const pattern = searchPattern(search);
    if (pattern) {
      query.$or = [
        { name: pattern },
        { phone: pattern }
      ];
    }

    if (hasCredit === 'true') {
      query.totalCredit = { $gt: 0 };
    }

    const total = await Customer.countDocuments(query);
    const customers = await Customer.find(query)
      .sort({ name: 1 })
      .skip(pagination.skip)
      .limit(pagination.limit);

    res.json({
      success: true,
      data: customers,
      pagination: { total, page: pagination.page, pages: Math.ceil(total / pagination.limit) }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get single customer
// @route   GET /api/customers/:id
export const getCustomer = async (req, res) => {
  try {
    const customer = await Customer.findOne({ _id: req.params.id, shop: req.user.shop });
    if (!customer) {
      return res.status(404).json({ success: false, message: 'Customer not found' });
    }
    res.json({ success: true, data: customer });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Create customer
// @route   POST /api/customers
export const createCustomer = async (req, res) => {
  try {
    req.body.shop = req.user.shop;
    const customer = await Customer.create(req.body);
    res.status(201).json({ success: true, message: 'Customer added', data: customer });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update customer
// @route   PUT /api/customers/:id
export const updateCustomer = async (req, res) => {
  try {
    delete req.body.shop;
    const customer = await Customer.findOneAndUpdate(
      { _id: req.params.id, shop: req.user.shop },
      req.body,
      { new: true, runValidators: true }
    );
    if (!customer) {
      return res.status(404).json({ success: false, message: 'Customer not found' });
    }
    res.json({ success: true, message: 'Customer updated', data: customer });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Delete customer
// @route   DELETE /api/customers/:id
export const deleteCustomer = async (req, res) => {
  try {
    await Customer.findOneAndDelete({ _id: req.params.id, shop: req.user.shop });
    res.json({ success: true, message: 'Customer deleted' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get customer purchase history
// @route   GET /api/customers/:id/purchases
export const getPurchaseHistory = async (req, res) => {
  try {
    const bills = await Bill.find({
      shop: req.user.shop,
      customer: req.params.id
    }).sort({ createdAt: -1 }).limit(100);

    res.json({ success: true, data: bills });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get customer credit/payment history
// @route   GET /api/customers/:id/credits
export const getCreditHistory = async (req, res) => {
  try {
    const payments = await Payment.find({
      shop: req.user.shop,
      customer: req.params.id
    }).sort({ createdAt: -1 });

    const creditBills = await Bill.find({
      shop: req.user.shop,
      customer: req.params.id,
      isCredit: true
    }).sort({ createdAt: -1 });

    res.json({ success: true, data: { payments, creditBills } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
