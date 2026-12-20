import * as __cjsModule0 from '../utils/unit.js';
import mongoose from 'mongoose';
import Bill from '../models/Bill.models.js';
import Product from '../models/Product.models.js';
import Customer from '../models/Customer.models.js';
import Payment from '../models/Payment.models.js';
import InventoryLog from '../models/InventoryLog.models.js';
import Requirement from '../models/Requirement.models.js';
import searchPattern from '../utils/searchPattern.js';
import getPagination from '../utils/pagination.js';

const { normalizeQuantity } = __cjsModule0;



// @desc    Get all bills
// @route   GET /api/bills
export const getBills = async (req, res) => {
  try {
    const { page = 1, limit = 50, status, isCredit, startDate, endDate, search } = req.query;
    const query = { shop: req.user.shop };
    const pagination = getPagination(page, limit);

    if (status) query.status = status;
    if (isCredit === 'true') query.isCredit = true;
    const pattern = searchPattern(search);
    if (pattern) {
      query.$or = [
        { billNumber: pattern },
        { customerName: pattern },
        { customerPhone: pattern }
      ];
    }
    if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) query.createdAt.$gte = new Date(startDate);
      if (endDate) query.createdAt.$lte = new Date(endDate + 'T23:59:59');
    }

    const total = await Bill.countDocuments(query);
    const bills = await Bill.find(query)
      .populate('customer', 'name phone')
      .sort({ createdAt: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit);

    res.json({
      success: true,
      data: bills,
      pagination: { total, page: pagination.page, pages: Math.ceil(total / pagination.limit) }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get single bill
// @route   GET /api/bills/:id
export const getBill = async (req, res) => {
  try {
    const bill = await Bill.findOne({ _id: req.params.id, shop: req.user.shop })
      .populate('customer', 'name phone address')
      .populate('createdBy', 'name');
    if (!bill) return res.status(404).json({ success: false, message: 'Bill not found' });
    res.json({ success: true, data: bill });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Create new bill
// @route   POST /api/bills
export const createBill = async (req, res) => {
  try {
    const {
      items, customer, customerName, customerPhone,
      discountPercent, discountAmount, paymentMethod,
      splitPayment, notes, isCredit, requirementId
    } = req.body;

    let requirement = null;
    if (requirementId !== undefined) {
      if (!mongoose.isValidObjectId(requirementId)) {
        return res.status(400).json({ success: false, message: 'Invalid requirement id' });
      }
      requirement = await Requirement.findOne({
        _id: requirementId,
        shop: req.user.shop
      }).select('_id status');
      if (!requirement) {
        return res.status(404).json({ success: false, message: 'Requirement not found for this shop' });
      }
      if (requirement.status !== 'completed') {
        return res.status(400).json({ success: false, message: 'Complete the requirement before generating a bill' });
      }

      const legacyNote = `Created from customer requirement ${requirement._id}`;
      const existingBill = await Bill.findOne({
        shop: req.user.shop,
        $or: [
          { requirement: requirement._id },
          { notes: legacyNote }
        ]
      }).select('billNumber');
      if (existingBill) {
        return res.status(409).json({
          success: false,
          message: `A bill has already been generated for this requirement (${existingBill.billNumber})`
        });
      }
    }

    if (!items || items.length === 0) {
      return res.status(400).json({ success: false, message: 'Bill must have at least one item' });
    }

    // Calculate amounts
    let subtotal = 0;
    let totalTax = 0;
    const processedItems = [];

    for (const item of items) {
      let product = null;
      let billingUnit = item.unit || 'piece';
      let quantity = null;
      if (item.product && !item.isCustomItem) {
        product = await Product.findOne({ _id: item.product, shop: req.user.shop });
        if (!product) {
          return res.status(400).json({ success: false, message: `Product not found: ${item.name}` });
        }
        billingUnit = item.unit || product.unit || 'piece';
        quantity = normalizeQuantity(item.quantity, billingUnit, { min: 0.001, allowZero: false });
        if (quantity === null) {
          return res.status(400).json({ success: false, message: `Invalid quantity for ${product.name}` });
        }
        if (product.stock < quantity) {
          return res.status(400).json({
            success: false,
            message: `Insufficient stock for ${product.name}. Available: ${product.stock}`
          });
        }
      } else {
        quantity = normalizeQuantity(item.quantity, billingUnit, { min: 0.001, allowZero: false });
        if (quantity === null) {
          return res.status(400).json({ success: false, message: `Invalid quantity for ${item.name || 'Custom Item'}` });
        }
      }

      const price = item.price || (product ? product.sellingPrice : 0);
      const itemDiscount = item.discount || 0;
      const itemTax = item.tax || (product ? product.tax : 0);
      const itemTotal = (price * quantity) * (1 - itemDiscount / 100);
      const taxAmount = itemTotal * (itemTax / 100);

      subtotal += itemTotal;
      totalTax += taxAmount;

      processedItems.push({
        product: item.product || null,
        name: item.name || (product ? product.name : 'Custom Item'),
        quantity,
        unit: billingUnit,
        price,
        mrp: item.mrp || (product ? product.mrp : price),
        discount: itemDiscount,
        tax: itemTax,
        total: itemTotal + taxAmount,
        isCustomItem: item.isCustomItem || false
      });
    }

    // Bill-level discount
    const billDiscountPercent = Number(discountPercent || 0);
    const billDiscountAmount = Number(discountAmount || (subtotal * billDiscountPercent / 100));
    const totalAmount = subtotal + totalTax - billDiscountAmount;

    // Normalize split payment values
    const normalizedSplitPayment = paymentMethod === 'split'
      ? {
        cash: Number(splitPayment?.cash || 0),
        upi: Number(splitPayment?.upi || 0),
        card: Number(splitPayment?.card || 0)
      }
      : null;

    if (paymentMethod === 'split') {
      const splitTotal =
        normalizedSplitPayment.cash +
        normalizedSplitPayment.upi +
        normalizedSplitPayment.card;

      if (splitTotal <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Enter at least one split payment amount'
        });
      }

      if (splitTotal > totalAmount) {
        return res.status(400).json({
          success: false,
          message: 'Split payment cannot exceed total bill amount'
        });
      }
    }

    // Payment calculation
    const isExplicitCredit = Boolean(isCredit || paymentMethod === 'credit');
    let paidAmount = 0;
    let dueAmount = totalAmount;

    if (paymentMethod === 'split' && normalizedSplitPayment) {
      paidAmount =
        normalizedSplitPayment.cash +
        normalizedSplitPayment.upi +
        normalizedSplitPayment.card;
      dueAmount = Math.max(0, totalAmount - paidAmount);
    } else if (!isExplicitCredit) {
      paidAmount = totalAmount;
      dueAmount = 0;
    }

    const shouldMarkCredit = isExplicitCredit || dueAmount > 0;
    if (shouldMarkCredit && !customer) {
      return res.status(400).json({
        success: false,
        message: 'Customer is required for credit bills'
      });
    }

    let customerDoc = null;
    if (customer) {
      customerDoc = await Customer.findOne({ _id: customer, shop: req.user.shop });
      if (!customerDoc) {
        return res.status(404).json({ success: false, message: 'Customer not found' });
      }

      if (dueAmount > 0) {
        const projectedCredit = customerDoc.totalCredit + dueAmount;
        if (projectedCredit > customerDoc.creditLimit) {
          return res.status(400).json({
            success: false,
            message: `Credit limit exceeded. Limit: ₹${customerDoc.creditLimit}, Current: ₹${customerDoc.totalCredit}`
          });
        }
      }
    }

    // Create bill
    const bill = await Bill.create({
      shop: req.user.shop,
      ...(requirement && { requirement: requirement._id }),
      items: processedItems,
      customer,
      customerName,
      customerPhone,
      subtotal,
      discountAmount: billDiscountAmount,
      discountPercent: billDiscountPercent,
      taxAmount: totalTax,
      totalAmount,
      paidAmount,
      dueAmount,
      paymentMethod: shouldMarkCredit && paymentMethod !== 'split' ? 'credit' : paymentMethod,
      splitPayment: paymentMethod === 'split' ? normalizedSplitPayment : undefined,
      isCredit: shouldMarkCredit,
      status: 'completed',
      notes,
      createdBy: req.user._id
    });

    // Reduce stock & update product totalSold
    for (const item of processedItems) {
      if (item.product && !item.isCustomItem) {
        const product = await Product.findOne({ _id: item.product, shop: req.user.shop });
        if (!product) continue;
        const prevStock = product.stock;

        product.stock -= item.quantity;
        product.totalSold += item.quantity;
        await product.save();

        // Log inventory
        await InventoryLog.create({
          shop: req.user.shop,
          product: item.product,
          type: 'sale',
          previousStock: prevStock,
          quantityChanged: -item.quantity,
          newStock: product.stock,
          bill: bill._id,
          createdBy: req.user._id
        });
      }
    }

    // Update customer purchases, loyalty and credit
    if (customerDoc) {
      customerDoc.totalPurchases += totalAmount;
      customerDoc.loyaltyPoints += Math.floor(totalAmount / 100);
      if (dueAmount > 0) {
        customerDoc.totalCredit += dueAmount;
      }
      await customerDoc.save();
    }

    // Create payment record(s)
    if (paymentMethod === 'split' && normalizedSplitPayment) {
      const splitRecords = Object.entries(normalizedSplitPayment)
        .filter(([, amount]) => amount > 0)
        .map(([method, amount]) => ({
          shop: req.user.shop,
          bill: bill._id,
          customer,
          type: 'received',
          amount,
          method,
          notes: `Split payment for bill ${bill.billNumber}`,
          createdBy: req.user._id
        }));

      if (splitRecords.length > 0) {
        await Payment.insertMany(splitRecords);
      }
    } else if (paidAmount > 0 && paymentMethod !== 'credit') {
      await Payment.create({
        shop: req.user.shop,
        bill: bill._id,
        customer,
        type: 'received',
        amount: paidAmount,
        method: paymentMethod,
        createdBy: req.user._id
      });
    }

    // Populate and return
    const populatedBill = await Bill.findById(bill._id)
      .populate('customer', 'name phone')
      .populate('createdBy', 'name');

    res.status(201).json({ success: true, message: 'Bill created', data: populatedBill });
  } catch (error) {
    if (error.code === 11000 && error.keyPattern?.requirement) {
      return res.status(409).json({
        success: false,
        message: 'A bill has already been generated for this requirement'
      });
    }
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Cancel bill
// @route   PUT /api/bills/:id/cancel
export const cancelBill = async (req, res) => {
  try {
    const bill = await Bill.findOneAndUpdate(
      { _id: req.params.id, shop: req.user.shop, status: 'completed' },
      { $set: { status: 'cancelled', refundReason: req.body.reason || 'Cancelled by admin' } },
      { new: true }
    );
    if (!bill) {
      const existingBill = await Bill.findOne({ _id: req.params.id, shop: req.user.shop }).select('status');
      if (!existingBill) return res.status(404).json({ success: false, message: 'Bill not found' });
      return res.status(400).json({ success: false, message: `Cannot cancel a ${existingBill.status} bill` });
    }

    // Restore stock
    for (const item of bill.items) {
      if (item.product && !item.isCustomItem) {
        const product = await Product.findOne({ _id: item.product, shop: req.user.shop });
        if (product) {
          const prevStock = product.stock;
          product.stock += item.quantity;
          product.totalSold = Math.max(0, (product.totalSold || 0) - item.quantity);
          await product.save();

          await InventoryLog.create({
            shop: req.user.shop,
            product: item.product,
            type: 'return',
            previousStock: prevStock,
            quantityChanged: item.quantity,
            newStock: product.stock,
            bill: bill._id,
            reason: 'Bill cancelled',
            createdBy: req.user._id
          });
        }
      }
    }

    // Restore customer credit/purchases/loyalty
    if (bill.customer) {
      const customer = await Customer.findById(bill.customer);
      if (customer) {
        customer.totalPurchases = Math.max(0, customer.totalPurchases - bill.totalAmount);
        customer.loyaltyPoints = Math.max(0, customer.loyaltyPoints - Math.floor(bill.totalAmount / 100));
        if (bill.dueAmount > 0) {
          customer.totalCredit = Math.max(0, customer.totalCredit - bill.dueAmount);
        }
        await customer.save();
      }
    }

    res.json({ success: true, message: 'Bill cancelled', data: bill });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Refund bill
// @route   PUT /api/bills/:id/refund
export const refundBill = async (req, res) => {
  try {
    const bill = await Bill.findOneAndUpdate(
      { _id: req.params.id, shop: req.user.shop, status: 'completed' },
      { $set: { status: 'refunded', refundReason: req.body.reason } },
      { new: true }
    );
    if (!bill) {
      const existingBill = await Bill.findOne({ _id: req.params.id, shop: req.user.shop }).select('status');
      if (!existingBill) return res.status(404).json({ success: false, message: 'Bill not found' });
      return res.status(400).json({ success: false, message: `Cannot refund a ${existingBill.status} bill` });
    }

    // Reverse inventory and sold quantities once for a completed bill refund.
    for (const item of bill.items) {
      if (item.product && !item.isCustomItem) {
        const product = await Product.findOne({ _id: item.product, shop: req.user.shop });
        if (!product) continue;
        const prevStock = product.stock;
        product.stock += item.quantity;
        product.totalSold = Math.max(0, (product.totalSold || 0) - item.quantity);
        await product.save();
        await InventoryLog.create({
          shop: req.user.shop,
          product: item.product,
          type: 'return',
          previousStock: prevStock,
          quantityChanged: item.quantity,
          newStock: product.stock,
          bill: bill._id,
          reason: 'Bill refunded',
          createdBy: req.user._id
        });
      }
    }

    if (bill.customer) {
      const customer = await Customer.findById(bill.customer);
      if (customer) {
        customer.totalPurchases = Math.max(0, customer.totalPurchases - bill.totalAmount);
        customer.loyaltyPoints = Math.max(0, customer.loyaltyPoints - Math.floor(bill.totalAmount / 100));
        if (bill.dueAmount > 0) {
          customer.totalCredit = Math.max(0, customer.totalCredit - bill.dueAmount);
        }
        await customer.save();
      }
    }

    // Create refund payment
    if (bill.paidAmount > 0) {
      if (bill.paymentMethod === 'split' && bill.splitPayment) {
        const splitRefunds = Object.entries(bill.splitPayment)
          .filter(([, amount]) => amount > 0)
          .map(([method, amount]) => ({
            shop: req.user.shop,
            bill: bill._id,
            customer: bill.customer,
            type: 'refund',
            amount,
            method,
            notes: `Refund for bill ${bill.billNumber}`,
            createdBy: req.user._id
          }));

        if (splitRefunds.length > 0) {
          await Payment.insertMany(splitRefunds);
        }
      } else {
        const allowedMethods = new Set(['cash', 'upi', 'card', 'bank_transfer', 'other']);
        await Payment.create({
          shop: req.user.shop,
          bill: bill._id,
          customer: bill.customer,
          type: 'refund',
          amount: bill.paidAmount,
          method: allowedMethods.has(bill.paymentMethod) ? bill.paymentMethod : 'cash',
          notes: `Refund for bill ${bill.billNumber}`,
          createdBy: req.user._id
        });
      }
    }

    res.json({ success: true, message: 'Bill refunded', data: bill });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
