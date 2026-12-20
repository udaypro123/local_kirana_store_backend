import * as __cjsModule0 from '../utils/unit.js';
import Product from '../models/Product.models.js';
import InventoryLog from '../models/InventoryLog.models.js';
import mongoose from 'mongoose';

const { normalizeQuantity } = __cjsModule0;

// @desc    Get inventory overview
// @route   GET /api/inventory
export const getInventoryOverview = async (req, res) => {
  try {
    const shopId = req.user.shop;

    const [totalProducts, lowStock, outOfStock, expiringSoon] = await Promise.all([
      Product.countDocuments({ shop: shopId, isActive: true }),
      Product.find({ shop: shopId, isActive: true, $expr: { $lte: ['$stock', '$minStockAlert'] }, stock: { $gt: 0 } })
        .select('name stock minStockAlert unit')
        .sort({ stock: 1 })
        .limit(50),
      Product.find({ shop: shopId, isActive: true, stock: 0 })
        .select('name unit')
        .sort({ updatedAt: -1 }),
      Product.find({
        shop: shopId,
        isActive: true,
        expiryDate: {
          $gte: new Date(),
          $lte: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
        }
      })
        .select('name expiryDate stock unit')
        .sort({ expiryDate: 1 })
    ]);

    const totalStockValue = await Product.aggregate([
      { $match: { shop: mongoose.Types.ObjectId.createFromHexString(shopId.toString()), isActive: true } },
      { $group: { _id: null, total: { $sum: { $multiply: ['$stock', '$purchasePrice'] } } } }
    ]);

    res.json({
      success: true,
      data: {
        totalProducts,
        lowStockCount: lowStock.length,
        outOfStockCount: outOfStock.length,
        expiringSoonCount: expiringSoon.length,
        totalStockValue: totalStockValue[0]?.total || 0,
        lowStock,
        outOfStock,
        expiringSoon
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Add stock
// @route   POST /api/inventory/add
export const addStock = async (req, res) => {
  try {
    const { productId, quantity, reason, purchasePrice, supplier } = req.body;

    const product = await Product.findOne({ _id: productId, shop: req.user.shop });
    if (!product) return res.status(404).json({ success: false, message: 'Product not found' });
    const normalizedQty = normalizeQuantity(quantity, product.unit, { min: 0.001, allowZero: false });
    if (normalizedQty === null) {
      return res.status(400).json({ success: false, message: `Invalid quantity for unit ${product.unit}` });
    }

    const prevStock = product.stock;
    product.stock += normalizedQty;
    if (purchasePrice) product.purchasePrice = purchasePrice;
    await product.save();

    await InventoryLog.create({
      shop: req.user.shop,
      product: productId,
      type: 'manual_add',
      previousStock: prevStock,
      quantityChanged: normalizedQty,
      newStock: product.stock,
      reason: reason || 'Stock added manually',
      supplier,
      purchasePrice,
      createdBy: req.user._id
    });

    res.json({ success: true, message: `${normalizedQty} ${product.unit} added. New stock: ${product.stock}`, data: product });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Reduce stock
// @route   POST /api/inventory/reduce
export const reduceStock = async (req, res) => {
  try {
    const { productId, quantity, reason } = req.body;

    const product = await Product.findOne({ _id: productId, shop: req.user.shop });
    if (!product) return res.status(404).json({ success: false, message: 'Product not found' });
    const normalizedQty = normalizeQuantity(quantity, product.unit, { min: 0.001, allowZero: false });
    if (normalizedQty === null) {
      return res.status(400).json({ success: false, message: `Invalid quantity for unit ${product.unit}` });
    }

    if (product.stock < normalizedQty) {
      return res.status(400).json({ success: false, message: 'Not enough stock' });
    }

    const prevStock = product.stock;
    product.stock -= normalizedQty;
    await product.save();

    await InventoryLog.create({
      shop: req.user.shop,
      product: productId,
      type: 'manual_reduce',
      previousStock: prevStock,
      quantityChanged: -normalizedQty,
      newStock: product.stock,
      reason: reason || 'Stock reduced manually',
      createdBy: req.user._id
    });

    res.json({ success: true, message: `${normalizedQty} ${product.unit} removed. New stock: ${product.stock}`, data: product });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Stock adjustment
// @route   POST /api/inventory/adjust
export const adjustStock = async (req, res) => {
  try {
    const { productId, newQuantity, reason } = req.body;

    const product = await Product.findOne({ _id: productId, shop: req.user.shop });
    if (!product) return res.status(404).json({ success: false, message: 'Product not found' });
    const normalizedNewQty = normalizeQuantity(newQuantity, product.unit, { min: 0, allowZero: true });
    if (normalizedNewQty === null) {
      return res.status(400).json({ success: false, message: `Invalid quantity for unit ${product.unit}` });
    }

    const prevStock = product.stock;
    const diff = normalizedNewQty - prevStock;
    product.stock = normalizedNewQty;
    await product.save();

    await InventoryLog.create({
      shop: req.user.shop,
      product: productId,
      type: 'adjustment',
      previousStock: prevStock,
      quantityChanged: diff,
      newStock: normalizedNewQty,
      reason: reason || 'Stock adjustment / audit',
      createdBy: req.user._id
    });

    res.json({ success: true, message: `Stock adjusted to ${normalizedNewQty} ${product.unit}`, data: product });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get inventory movement history
// @route   GET /api/inventory/history
export const getInventoryHistory = async (req, res) => {
  try {
    const { product, type, startDate, endDate, page = 1, limit = 50 } = req.query;
    const query = { shop: req.user.shop };

    if (product) query.product = product;
    if (type) query.type = type;
    if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) query.createdAt.$gte = new Date(startDate);
      if (endDate) query.createdAt.$lte = new Date(endDate + 'T23:59:59');
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const total = await InventoryLog.countDocuments(query);
    const logs = await InventoryLog.find(query)
      .populate('product', 'name sku')
      .populate('createdBy', 'name')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    res.json({
      success: true,
      data: logs,
      pagination: { total, page: parseInt(page), pages: Math.ceil(total / parseInt(limit)) }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
