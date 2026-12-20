import Payment from '../models/Payment.models.js';
import Customer from '../models/Customer.models.js';
import Bill from '../models/Bill.models.js';
import getPagination from '../utils/pagination.js';
import Supplier from '../models/Supplier.models.js';

// @desc    Get all payments
// @route   GET /api/payments
export const getPayments = async (req, res) => {
  try {
    const { type, method, startDate, endDate, page = 1, limit = 50 } = req.query;
    const query = { shop: req.user.shop };
    const pagination = getPagination(page, limit);

    if (type) query.type = type;
    if (method) query.method = method;
    if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) query.createdAt.$gte = new Date(startDate);
      if (endDate) query.createdAt.$lte = new Date(endDate + 'T23:59:59');
    }

    const total = await Payment.countDocuments(query);
    const payments = await Payment.find(query)
      .populate('customer', 'name phone')
      .populate('bill', 'billNumber')
      .sort({ createdAt: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit);

    res.json({
      success: true,
      data: payments,
      pagination: { total, page: pagination.page, pages: Math.ceil(total / pagination.limit) }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Record credit payment (udhaar wapsi)
// @route   POST /api/payments/credit
export const recordCreditPayment = async (req, res) => {
  try {
    const { customer: customerId, amount, method, reference, notes, bill: billId } = req.body;
    const paymentAmount = Number(amount);

    if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
      return res.status(400).json({ success: false, message: 'Amount must be greater than zero' });
    }

    const customer = await Customer.findOne({ _id: customerId, shop: req.user.shop });
    if (!customer) {
      return res.status(404).json({ success: false, message: 'Customer not found' });
    }

    if (paymentAmount > customer.totalCredit) {
      return res.status(400).json({
        success: false,
        message: `Payment amount (₹${paymentAmount}) exceeds outstanding credit (₹${customer.totalCredit})`
      });
    }

    let bill = null;
    if (billId) {
      bill = await Bill.findOne({
        _id: billId,
        shop: req.user.shop,
        customer: customerId
      });
      if (!bill) {
        return res.status(404).json({ success: false, message: 'Credit bill not found for this customer' });
      }
      if (paymentAmount > bill.dueAmount) {
        return res.status(400).json({
          success: false,
          message: `Payment amount exceeds the bill balance (₹${bill.dueAmount})`
        });
      }
    }

    // Create payment
    const payment = await Payment.create({
      shop: req.user.shop,
      customer: customerId,
      bill: billId || null,
      type: 'received',
      amount: paymentAmount,
      method: method || 'cash',
      reference,
      notes,
      isPartial: paymentAmount < customer.totalCredit,
      createdBy: req.user._id
    });

    // Update customer credit
    customer.totalCredit -= paymentAmount;
    await customer.save();

    // Update bill due amount if linked
    if (bill) {
      bill.paidAmount += paymentAmount;
      bill.dueAmount = Math.max(0, bill.totalAmount - bill.paidAmount);
      if (bill.dueAmount === 0) {
        bill.isCredit = false;
      }
      await bill.save();
    }

    res.status(201).json({
      success: true,
      message: `₹${paymentAmount} payment recorded. Remaining credit: ₹${customer.totalCredit}`,
      data: payment
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get credit overview (udhaar dashboard)
// @route   GET /api/payments/credit-overview
export const getCreditOverview = async (req, res) => {
  try {
    const customers = await Customer.find({
      shop: req.user.shop,
      totalCredit: { $gt: 0 }
    }).sort({ totalCredit: -1 });

    const totalOutstanding = customers.reduce((sum, c) => sum + c.totalCredit, 0);

    // Overdue bills (credit bills older than 30 days)
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const overdueBills = await Bill.find({
      shop: req.user.shop,
      isCredit: true,
      dueAmount: { $gt: 0 },
      createdAt: { $lte: thirtyDaysAgo }
    }).populate('customer', 'name phone');

    res.json({
      success: true,
      data: {
        totalOutstanding,
        totalCustomersWithCredit: customers.length,
        customers,
        overdueBills
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Record supplier payment
// @route   POST /api/payments/supplier
export const recordSupplierPayment = async (req, res) => {
  try {
    const { supplier: supplierId, amount, method, reference, notes } = req.body;

    
    const supplier = await Supplier.findOne({ _id: supplierId, shop: req.user.shop });
    if (!supplier) {
      return res.status(404).json({ success: false, message: 'Supplier not found' });
    }

    const payment = await Payment.create({
      shop: req.user.shop,
      supplier: supplierId,
      type: 'paid',
      amount,
      method: method || 'cash',
      reference,
      notes,
      createdBy: req.user._id
    });

    supplier.totalOutstanding = Math.max(0, supplier.totalOutstanding - amount);
    await supplier.save();

    res.status(201).json({ success: true, message: 'Supplier payment recorded', data: payment });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
