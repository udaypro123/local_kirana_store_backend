import Product from '../models/Product.models.js';
import Supplier from '../models/Supplier.models.js';
import Order from '../models/Order.models.js';
import User from '../models/User.models.js';
import Shop from '../models/Shop.models.js';
import * as notificationDbc from '../dbc/notification.dbc.js';
import searchPattern from '../utils/searchPattern.js';
import getPagination from '../utils/pagination.js';
import { addShopToCustomerCache, deleteCachedKeys, getCachedJson, setCachedJson } from '../services/cache.service.js';
import {
  customerOrdersKey,
  customerSelectedShopKey
} from '../cache/cacheKeys.js';

const getSupplierProfileForUser = async (user) => {
  if (user.supplierProfile) return user.supplierProfile;
  const supplier = await Supplier.findOne({
    shop: user.shop,
    phone: user.phone,
    isActive: true
  }).select('_id');
  return supplier?._id || null;
};

const generateOrderNumber = async (supplierId) => {
  const count = await Order.countDocuments({ supplier: supplierId });
  return `ORD-${String(count + 1).padStart(6, '0')}`;
};

// @desc    List every active shop for customer assistants
// @route   GET /api/market/shops
export const getAllShopsForCustomers = async (req, res) => {
  try {
    if (req.user.role !== 'customer') {
      return res.status(403).json({ success: false, message: 'Only customers can list shops' });
    }

    const shops = await Shop.find({ isActive: true })
      .select('name logo address phone timing businessCategory owner')
      .populate({
        path: 'owner',
        match: { role: 'shopOwner', isActive: true },
        select: 'name'
      })
      .populate('businessCategory', 'name nameHi slug')
      .sort({ name: 1 })
      .lean();

    const activeShops = shops.filter((shop) => shop.owner);
    const shopIds = activeShops.map((shop) => shop._id);
    const counts = shopIds.length
      ? await Product.aggregate([
          { $match: { shop: { $in: shopIds }, isActive: true, stock: { $gt: 0 } } },
          { $group: { _id: '$shop', count: { $sum: 1 } } }
        ])
      : [];
    const countMap = new Map(counts.map(({ _id, count }) => [_id.toString(), count]));

    res.json({
      success: true,
      data: activeShops.map((shop) => ({
        ...shop,
        productCount: countMap.get(shop._id.toString()) || 0
      }))
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Remember the shop selected by a customer
// @route   POST /api/market/shop/select
export const selectCustomerShop = async (req, res) => {
  try {
    if (req.user.role !== 'customer') {
      return res.status(403).json({ success: false, message: 'Only customers can select shops' });
    }

    const shopId = req.body?.shopId?.toString();
    if (!shopId) {
      return res.status(400).json({ success: false, message: 'shopId is required' });
    }

    const shop = await Shop.findById(shopId).select('_id name');
    if (!shop) {
      return res.status(404).json({ success: false, message: 'Shop not found' });
    }

    const customerId = req.user._id.toString();
    await setCachedJson(customerSelectedShopKey(customerId), {
      _id: shop._id,
      name: shop.name
    }, 1800);
    await addShopToCustomerCache(customerId, shop._id.toString());

    res.json({
      success: true,
      data: { _id: shop._id, name: shop.name },
      message: 'Selected shop saved'
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get customer's recently selected shop
// @route   GET /api/market/shop/selected
export const getSelectedCustomerShop = async (req, res) => {
  try {
    if (req.user.role !== 'customer') {
      return res.status(403).json({ success: false, message: 'Only customers can view their selected shop' });
    }
    const data = await getCachedJson(customerSelectedShopKey(req.user._id.toString()));
    res.json({ success: true, data: data || null });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    List all active suppliers for customers
// @route   GET /api/market/suppliers
export const getSuppliersForCustomers = async (req, res) => {
  try {
    const { search } = req.query;
    const query = { isActive: true };
    const pattern = searchPattern(search);

    if (pattern) {
      query.$or = [
        { name: pattern },
        { phone: pattern }
      ];
    }

    const suppliers = await Supplier.find(query)
      .select('name phone address shop')
      .populate('shop', 'name')
      .sort({ name: 1 })
      .limit(200);

    res.json({ success: true, data: suppliers });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    List products for selected suppliers (customer side)
// @route   GET /api/market/products
export const getProductsForCustomers = async (req, res) => {
  try {
    const { suppliers, search, page = 1, limit = 100 } = req.query;
    const query = { isActive: true, stock: { $gt: 0 } };
    const pagination = getPagination(page, limit, 100);

    if (suppliers) {
      const supplierIds = suppliers.split(',').map((s) => s.trim()).filter(Boolean);
      if (supplierIds.length > 0) {
        query.supplier = { $in: supplierIds };
      }
    }

    const pattern = searchPattern(search);
    if (pattern) {
      query.$or = [
        { name: pattern },
        { nameHi: pattern },
        { subProductNames: pattern },
        ...(typeof search === 'string' ? [{ barcode: search.trim().slice(0, 100) }] : [])
      ];
    }

    const total = await Product.countDocuments(query);
    const products = await Product.find(query)
      .select('name nameHi subProductNames sellingPrice mrp discount stock unit supplier images description category subcategory expiryDate')
      .populate('category', 'name nameHi')
      .populate('subcategory', 'name nameHi')
      .populate('supplier', 'name phone')
      .sort({ name: 1 })
      .skip(pagination.skip)
      .limit(pagination.limit);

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

// @desc    Customer places orders (auto-split by supplier)
// @route   POST /api/market/orders
export const placeOrder = async (req, res) => {
  try {
    const { items, notes } = req.body;

    if (req.user.role !== 'customer') {
      return res.status(403).json({ success: false, message: 'Only customers can place orders' });
    }

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: 'Order must have at least one item' });
    }

    const customerUser = await User.findById(req.user._id).select('name phone');
    if (!customerUser) {
      return res.status(404).json({ success: false, message: 'Customer user not found' });
    }

    const groupedBySupplier = new Map();

    for (const item of items) {
      const qty = Number(item.quantity || 0);
      if (!item.product || qty <= 0) {
        return res.status(400).json({ success: false, message: 'Each item needs valid product and quantity' });
      }

      const product = await Product.findOne({ _id: item.product, isActive: true }).populate('supplier', 'name shop');
      if (!product) {
        return res.status(404).json({ success: false, message: 'Product not found' });
      }

      if (!product.supplier?._id) {
        return res.status(400).json({ success: false, message: `Product ${product.name} has no supplier assigned` });
      }

      if (product.stock < qty) {
        return res.status(400).json({
          success: false,
          message: `Insufficient stock for ${product.name}. Available: ${product.stock}`
        });
      }

      const supplierId = product.supplier._id.toString();
      if (!groupedBySupplier.has(supplierId)) {
        groupedBySupplier.set(supplierId, {
          supplier: product.supplier._id,
          shop: product.shop,
          items: [],
          subtotal: 0
        });
      }

      const group = groupedBySupplier.get(supplierId);
      const lineTotal = qty * product.sellingPrice;
      group.items.push({
        product: product._id,
        name: product.name,
        quantity: qty,
        price: product.sellingPrice,
        total: lineTotal
      });
      group.subtotal += lineTotal;
    }

    const createdOrders = [];
    for (const group of groupedBySupplier.values()) {
      const orderNumber = await generateOrderNumber(group.supplier);
      const order = await Order.create({
        orderNumber,
        shop: group.shop,
        supplier: group.supplier,
        customerUser: req.user._id,
        customerName: customerUser.name,
        customerPhone: customerUser.phone,
        items: group.items,
        subtotal: group.subtotal,
        totalAmount: group.subtotal,
        notes
      });
      createdOrders.push(order);
      await addShopToCustomerCache(req.user._id.toString(), group.shop.toString());
    }

    await deleteCachedKeys(customerOrdersKey(req.user._id.toString()));

    res.status(201).json({
      success: true,
      message: `${createdOrders.length} order(s) placed successfully`,
      data: createdOrders
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Customer's own orders
// @route   GET /api/market/orders/my
export const getMyOrders = async (req, res) => {
  try {
    if (req.user.role !== 'customer') {
      return res.status(403).json({ success: false, message: 'Only customers can view this' });
    }

    const cacheKey = customerOrdersKey(req.user._id.toString());
    const cachedOrders = await getCachedJson(cacheKey);
    if (cachedOrders) {
      return res.json({ success: true, data: cachedOrders, cached: true });
    }

    const orders = await Order.find({ customerUser: req.user._id })
      .populate('supplier', 'name phone')
      .sort({ createdAt: -1 })
      .limit(200);

    await setCachedJson(cacheKey, orders, 300);
    res.json({ success: true, data: orders, cached: false });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Supplier orders
// @route   GET /api/market/orders/supplier
export const getSupplierOrders = async (req, res) => {
  try {
    if (!['staff', 'admin'].includes(req.user.role)) {
      return res.status(403).json({ success: false, message: 'Not allowed to view supplier orders' });
    }

    let supplierId = req.query.supplierId;

    if (req.user.role === 'staff') {
      supplierId = await getSupplierProfileForUser(req.user);
      if (!supplierId) {
        return res.json({ success: true, data: [] });
      }
    }

    if (!supplierId) {
      return res.status(400).json({ success: false, message: 'supplierId is required' });
    }

    const query = { supplier: supplierId };
    if (req.user.role === 'admin' && req.user.shop) query.shop = req.user.shop;

    const orders = await Order.find(query)
      .populate('customerUser', 'name phone')
      .sort({ createdAt: -1 })
      .limit(300);

    res.json({ success: true, data: orders });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update order status
// @route   PATCH /api/market/orders/:id/status
export const updateOrderStatus = async (req, res) => {
  try {
    const { status } = req.body;
    if (!['pending', 'confirmed', 'completed', 'cancelled'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status' });
    }

    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });

    if (req.user.role === 'staff') {
      const supplierId = await getSupplierProfileForUser(req.user);
      if (!supplierId || order.supplier.toString() !== supplierId.toString()) {
        return res.status(403).json({ success: false, message: 'Not allowed to update this order' });
      }
    } else if (req.user.role === 'admin') {
      if (req.user.shop && order.shop.toString() !== req.user.shop.toString()) {
        return res.status(403).json({ success: false, message: 'Not allowed to update this order' });
      }
    } else {
      return res.status(403).json({ success: false, message: 'Not allowed' });
    }

    const previousStatus = order.status;
    order.status = status;
    await order.save();

    await deleteCachedKeys(customerOrdersKey(order.customerUser.toString()));

    if (previousStatus !== status) {
      await notificationDbc.createNotification({
        recipient: order.customerUser,
        actor: req.user._id,
        type: 'status_updated',
        title: 'Order status updated',
        body: `Order ${order.orderNumber} was marked as ${status}.`,
        link: '/my-orders'
      });
    }
    res.json({ success: true, message: 'Order status updated', data: order });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
