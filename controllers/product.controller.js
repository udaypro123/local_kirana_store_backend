import * as __cjsModule0 from '../utils/unit.js';
import Product from '../models/Product.models.js';
import InventoryLog from '../models/InventoryLog.models.js';
import Supplier from '../models/Supplier.models.js';
import searchPattern from '../utils/searchPattern.js';
import getPagination from '../utils/pagination.js';

const { normalizeQuantity } = __cjsModule0;


const NO_SUPPLIER_SCOPE = '__NO_SUPPLIER__';

const resolveSupplierScope = async (user) => {
  if (user.role !== 'staff') return null;
  if (user.supplierProfile) return user.supplierProfile;

  const supplier = await Supplier.findOne({
    shop: user.shop,
    phone: user.phone,
    isActive: true
  }).select('_id');

  return supplier?._id || NO_SUPPLIER_SCOPE;
};

// @desc    Get all products
// @route   GET /api/products
export const getProducts = async (req, res) => {
  try {
    const { page = 1, limit = 50, search, category, sort, lowStock, outOfStock, expiringSoon } = req.query;
    const query = { shop: req.user.shop };
    const supplierScope = await resolveSupplierScope(req.user);
    const pagination = getPagination(page, limit);

    if (supplierScope === NO_SUPPLIER_SCOPE) {
      return res.json({
        success: true,
        data: [],
        pagination: {
          total: 0,
          page: pagination.page,
          pages: 0,
          limit: pagination.limit
        }
      });
    }

    if (supplierScope) {
      query.supplier = supplierScope;
    }

    // Search
    const pattern = searchPattern(search);
    if (pattern) {
      query.$or = [
        { name: pattern },
        { nameHi: pattern },
        { subProductNames: pattern },
        ...(typeof search === 'string' ? [{ barcode: search.trim().slice(0, 100) }] : []),
        { sku: pattern }
      ];
    }

    // Category filter
    if (category) query.category = category;

    // Low stock filter
    if (lowStock === 'true') {
      query.$expr = { $lte: ['$stock', '$minStockAlert'] };
    }

    // Out of stock
    if (outOfStock === 'true') {
      query.stock = 0;
    }

    // Expiring soon (within 30 days)
    if (expiringSoon === 'true') {
      const thirtyDaysFromNow = new Date();
      thirtyDaysFromNow.setDate(thirtyDaysFromNow.getDate() + 30);
      query.expiryDate = { $lte: thirtyDaysFromNow, $gte: new Date() };
    }

    // Sort
    let sortObj = { createdAt: -1 };
    if (sort === 'name') sortObj = { name: 1 };
    if (sort === 'price_low') sortObj = { sellingPrice: 1 };
    if (sort === 'price_high') sortObj = { sellingPrice: -1 };
    if (sort === 'stock_low') sortObj = { stock: 1 };
    if (sort === 'bestselling') sortObj = { totalSold: -1 };

    const [total, products] = await Promise.all([
      Product.countDocuments(query),
      Product.find(query)
        .populate('category', 'name nameHi')
        .populate('supplier', 'name')
        .sort(sortObj)
        .skip(pagination.skip)
        .limit(pagination.limit)
    ]);

    res.json({
      success: true,
      data: products,
      pagination: {
        total,
        page: pagination.page,
        pages: Math.ceil(total / pagination.limit),
        limit: pagination.limit
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get single product
// @route   GET /api/products/:id
export const getProduct = async (req, res) => {
  try {
    const query = { _id: req.params.id, shop: req.user.shop };
    const supplierScope = await resolveSupplierScope(req.user);
    if (supplierScope === NO_SUPPLIER_SCOPE) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }
    if (supplierScope) query.supplier = supplierScope;

    const product = await Product.findOne(query)
      .populate('category', 'name nameHi')
      .populate('subcategory', 'name nameHi')
      .populate('supplier', 'name phone');

    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }
    res.json({ success: true, data: product });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Create product
// @route   POST /api/products
export const createProduct = async (req, res) => {
  try {
    if (req.body.images !== undefined &&
      (!Array.isArray(req.body.images) || req.body.images.length > 3)) {
      return res.status(400).json({ success: false, message: 'A product can have up to 3 images' });
    }

    req.body.shop = req.user.shop;
    const supplierScope = await resolveSupplierScope(req.user);
    if (supplierScope) {
      if (supplierScope === NO_SUPPLIER_SCOPE) {
        return res.status(403).json({ success: false, message: 'No supplier profile linked to this account' });
      }
      req.body.supplier = supplierScope;
    }

    const unit = req.body.unit || 'piece';
    if (req.body.stock !== undefined) {
      const normalizedStock = normalizeQuantity(req.body.stock, unit, { min: 0, allowZero: true });
      if (normalizedStock === null) {
        return res.status(400).json({ success: false, message: `Invalid stock for unit ${unit}` });
      }
      req.body.stock = normalizedStock;
    }
    if (req.body.minStockAlert !== undefined) {
      const normalizedMinStock = normalizeQuantity(req.body.minStockAlert, unit, { min: 0, allowZero: true });
      if (normalizedMinStock === null) {
        return res.status(400).json({ success: false, message: `Invalid minimum stock for unit ${unit}` });
      }
      req.body.minStockAlert = normalizedMinStock;
    }

    const product = await Product.create(req.body);

    // Log inventory
    await InventoryLog.create({
      shop: req.user.shop,
      product: product._id,
      type: 'purchase',
      previousStock: 0,
      quantityChanged: product.stock,
      newStock: product.stock,
      reason: 'Initial stock on product creation',
      createdBy: req.user._id
    });

    res.status(201).json({ success: true, message: 'Product created', data: product });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update product
// @route   PUT /api/products/:id
export const updateProduct = async (req, res) => {
  try {
    if (req.body.images !== undefined &&
      (!Array.isArray(req.body.images) || req.body.images.length > 3)) {
      return res.status(400).json({ success: false, message: 'A product can have up to 3 images' });
    }

    delete req.body.shop; // prevent shop change
    const query = { _id: req.params.id, shop: req.user.shop };
    const supplierScope = await resolveSupplierScope(req.user);
    if (supplierScope) {
      if (supplierScope === NO_SUPPLIER_SCOPE) {
        return res.status(404).json({ success: false, message: 'Product not found' });
      }
      query.supplier = supplierScope;
      // Supplier account cannot reassign supplier for product.
      delete req.body.supplier;
    }

    const existingProduct = await Product.findOne(query).select('unit');
    if (!existingProduct) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    const unit = req.body.unit || existingProduct.unit || 'piece';
    if (req.body.stock !== undefined) {
      const normalizedStock = normalizeQuantity(req.body.stock, unit, { min: 0, allowZero: true });
      if (normalizedStock === null) {
        return res.status(400).json({ success: false, message: `Invalid stock for unit ${unit}` });
      }
      req.body.stock = normalizedStock;
    }
    if (req.body.minStockAlert !== undefined) {
      const normalizedMinStock = normalizeQuantity(req.body.minStockAlert, unit, { min: 0, allowZero: true });
      if (normalizedMinStock === null) {
        return res.status(400).json({ success: false, message: `Invalid minimum stock for unit ${unit}` });
      }
      req.body.minStockAlert = normalizedMinStock;
    }

    const product = await Product.findOneAndUpdate(
      query,
      req.body,
      { new: true, runValidators: true }
    );

    res.json({ success: true, message: 'Product updated', data: product });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Delete product
// @route   DELETE /api/products/:id
export const deleteProduct = async (req, res) => {
  try {
    const query = { _id: req.params.id, shop: req.user.shop };
    const supplierScope = await resolveSupplierScope(req.user);
    if (supplierScope === NO_SUPPLIER_SCOPE) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }
    if (supplierScope) query.supplier = supplierScope;

    const product = await Product.findOneAndDelete(query);
    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }
    res.json({ success: true, message: 'Product deleted' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Bulk upload products via CSV data
// @route   POST /api/products/bulk
export const bulkUpload = async (req, res) => {
  try {
    const { products } = req.body;
    if (!products || !Array.isArray(products) || products.length === 0) {
      return res.status(400).json({ success: false, message: 'No products data provided' });
    }

    const supplierScope = await resolveSupplierScope(req.user);
    if (supplierScope === NO_SUPPLIER_SCOPE) {
      return res.status(403).json({ success: false, message: 'No supplier profile linked to this account' });
    }

    const productsWithShop = products.map(p => ({
      ...p,
      shop: req.user.shop,
      ...(supplierScope ? { supplier: supplierScope } : {})
    }));
    const created = await Product.insertMany(productsWithShop, { ordered: false });

    res.status(201).json({
      success: true,
      message: `${created.length} products uploaded`,
      data: { count: created.length }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Bulk price update
// @route   PUT /api/products/bulk-price
export const bulkPriceUpdate = async (req, res) => {
  try {
    const { updates } = req.body; // [{ id, sellingPrice, mrp, discount }]
    if (!updates || !Array.isArray(updates)) {
      return res.status(400).json({ success: false, message: 'No updates provided' });
    }

    const supplierScope = await resolveSupplierScope(req.user);
    if (supplierScope === NO_SUPPLIER_SCOPE) {
      return res.status(403).json({ success: false, message: 'No supplier profile linked to this account' });
    }

    const bulkOps = updates.map(u => ({
      updateOne: {
        filter: {
          _id: u.id,
          shop: req.user.shop,
          ...(supplierScope ? { supplier: supplierScope } : {})
        },
        update: {
          $set: {
            ...(u.sellingPrice !== undefined && { sellingPrice: u.sellingPrice }),
            ...(u.mrp !== undefined && { mrp: u.mrp }),
            ...(u.discount !== undefined && { discount: u.discount })
          }
        }
      }
    }));

    const result = await Product.bulkWrite(bulkOps);
    res.json({
      success: true,
      message: `${result.modifiedCount} products updated`,
      data: { modified: result.modifiedCount }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Search products by barcode
// @route   GET /api/products/barcode/:code
export const getByBarcode = async (req, res) => {
  try {
    const supplierScope = await resolveSupplierScope(req.user);
    if (supplierScope === NO_SUPPLIER_SCOPE) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }
    const product = await Product.findOne({
      shop: req.user.shop,
      barcode: req.params.code,
      isActive: true,
      ...(supplierScope ? { supplier: supplierScope } : {})
    });

    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }
    res.json({ success: true, data: product });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
