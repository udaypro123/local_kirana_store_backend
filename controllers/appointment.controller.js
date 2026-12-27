import Appointment from '../models/Appointment.models.js';
import Shop from '../models/Shop.models.js';
import Product from '../models/Product.models.js';
import asyncHandler from '../utils/asyncHandler.js';
import httpError from '../utils/httpError.js';
import * as appointmentDbc from '../dbc/appointment.dbc.js';
import * as notificationDbc from '../dbc/notification.dbc.js';
import searchPattern from '../utils/searchPattern.js';
import BusinessCategory from '../models/BusinessCategory.models.js';
import { getCachedJson, setCachedJson } from '../services/cache.service.js';
import { customerNearbyShopsKey } from '../cache/cacheKeys.js';

const NEARBY_SHOP_DISTANCE_OPTIONS_KM = [1, 2, 3, 4, 5, 10];
const getNearbyShopDistanceKm = (value) => {
  if (value === 'all') return null;
  if (value === undefined) return 5;
  const distanceKm = Number(value);
  if (!NEARBY_SHOP_DISTANCE_OPTIONS_KM.includes(distanceKm)) {
    throw httpError(400, 'Distance must be one of 1, 2, 3, 4, 5, or 10 km');
  }
  return distanceKm;
};

// @desc    Get all active shops with active shop owners
// @route   GET /api/appointments/shops
export const getAllShops = asyncHandler(async (req, res) => {
  const distanceKm = getNearbyShopDistanceKm(req.query.distanceKm);
  const coordinates = req.user.location?.coordinates;
  if (distanceKm !== null && (!coordinates || coordinates.length !== 2)) {
    return res.json({ success: true, data: [] });
  }

  const customerId = req.user?._id?.toString();
  const cacheKey = customerId
    ? customerNearbyShopsKey(customerId, distanceKm === null ? 'all' : String(distanceKm))
    : null;
  if (cacheKey) {
    const cachedShops = await getCachedJson(cacheKey);
    if (cachedShops) {
      return res.json({ success: true, data: cachedShops, cached: true });
    }
  }

  let shops;
  if (distanceKm === null) {
    shops = await Shop.find({ isActive: true })
      .select('name logo address phone timing businessCategory owner')
      .populate({
        path: 'owner',
        match: { role: 'shopOwner', isActive: true },
        select: 'name'
      })
      .populate('businessCategory', 'name nameHi slug')
      .sort({ name: 1 })
      .lean();
    shops = shops
      .filter((shop) => shop.owner)
      .map((shop) => ({ ...shop, productCount: 0 }));

    const shopIds = shops.map((shop) => shop._id);
    if (shopIds.length) {
      const counts = await Product.aggregate([
        { $match: { shop: { $in: shopIds }, isActive: true } },
        { $group: { _id: '$shop', count: { $sum: 1 } } }
      ]);
      const countMap = new Map(counts.map(({ _id, count }) => [_id.toString(), count]));
      shops = shops.map((shop) => ({
        ...shop,
        productCount: countMap.get(shop._id.toString()) || 0
      }));
    }
  } else {
    shops = await appointmentDbc.listActiveShops(
      coordinates,
      undefined,
      distanceKm
    );
  }
  if (cacheKey) await setCachedJson(cacheKey, shops, 120);
  return res.json({ success: true, data: shops, cached: false });
});

// @desc    Get nearby shops by business category (customer)
// @route   GET /api/appointments/shops/:categorySlug
export const getShopsByCategory = asyncHandler(async (req, res) => {
  const distanceKm = getNearbyShopDistanceKm(req.query.distanceKm);
  const coordinates = req.user.location?.coordinates;

  
  const category = await BusinessCategory.findOne({ slug: req.params.categorySlug, isActive: true });
  if (!category) {
    return res.status(404).json({ success: false, message: 'Category not found' });
  }

  const shops = coordinates?.length === 2
    ? await appointmentDbc.listActiveShops(coordinates, category._id, distanceKm)
    : [];
  return res.json({ success: true, data: { category, shops } });
});

// @desc    Get shop details
// @route   GET /api/appointments/shop/:shopId
export const getShopDetails = async (req, res) => {
  try {
    const shop = await Shop.findById(req.params.shopId)
      .select('name logo address phone timing businessCategory')
      .populate('businessCategory', 'name nameHi');

    if (!shop) {
      return res.status(404).json({ success: false, message: 'Shop not found' });
    }
    res.json({ success: true, data: shop });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get products of a shop (public/customer facing)
// @route   GET /api/appointments/shop/:shopId/products
export const getShopProducts = async (req, res) => {
  try {
    const { search, category } = req.query;
    const query = { shop: req.params.shopId, isActive: true, stock: { $gt: 0 } };
    const pattern = searchPattern(search);
    if (pattern) {
      query.$or = [
        { name: pattern },
        { nameHi: pattern },
        { subProductNames: pattern }
      ];
    }
    if (category) query.category = category;

    const products = await Product.find(query)
      .select('name nameHi subProductNames sellingPrice mrp discount unit stock images description category subcategory expiryDate')
      .populate('category', 'name nameHi')
      .populate('subcategory', 'name nameHi')
      .sort({ totalSold: -1, name: 1 })
      .limit(200);

    res.json({ success: true, data: products });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
// @route   POST /api/appointments
export const bookAppointment = async (req, res) => {
  try {
    const { shopId, service, date, timeSlot, notes } = req.body;

    const shop = await Shop.findById(shopId);
    if (!shop) {
      return res.status(404).json({ success: false, message: 'Shop not found' });
    }
    if (shop.blockedUsers?.some((id) => id.toString() === req.user._id.toString())) {
      return res.status(403).json({ success: false, message: 'This shop is not accepting appointments from your account' });
    }

    // Find service details from shop
    const serviceDetails = shop.services?.find(s => s.name === service && s.isActive);
    
    // Check for conflicting appointments
    const startOfDay = new Date(date);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(date);
    endOfDay.setHours(23, 59, 59, 999);

    const existing = await Appointment.findOne({
      shop: shopId,
      date: { $gte: startOfDay, $lte: endOfDay },
      timeSlot,
      status: { $in: ['pending', 'confirmed'] }
    });

    if (existing) {
      return res.status(400).json({ success: false, message: 'This time slot is already booked' });
    }

    const appointment = await Appointment.create({
      shop: shopId,
      customer: req.user._id,
      customerName: req.user.name,
      customerPhone: req.user.phone,
      service,
      date: new Date(date),
      timeSlot,
      duration: serviceDetails?.duration || 30,
      price: serviceDetails?.price || 0,
      notes
    });

    await notificationDbc.createNotification({
      recipient: shop.owner,
      actor: req.user._id,
      type: 'status_updated',
      title: 'New appointment request',
      body: `${req.user.name} requested ${service} for ${new Date(date).toLocaleDateString('en-IN')}.`,
      link: '/appointments'
    });
    res.status(201).json({ success: true, data: appointment, message: 'Appointment booked successfully' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get my appointments (customer)
// @route   GET /api/appointments/my
export const getMyAppointments = async (req, res) => {
  try {
    const appointments = await Appointment.find({ customer: req.user._id })
      .populate('shop', 'name address phone')
      .sort({ date: -1 });

    res.json({ success: true, data: appointments });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get shop appointments (shop admin)
// @route   GET /api/appointments/shop-admin
export const getShopAppointments = async (req, res) => {
  try {
    const shop = await Shop.findOne({ owner: req.user._id });
    if (!shop) {
      return res.status(404).json({ success: false, message: 'Shop not found' });
    }

    const { date, status } = req.query;
    const filter = { shop: shop._id };

    if (date) {
      const startOfDay = new Date(date);
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date(date);
      endOfDay.setHours(23, 59, 59, 999);
      filter.date = { $gte: startOfDay, $lte: endOfDay };
    }
    if (status) filter.status = status;

    const appointments = await Appointment.find(filter)
      .sort({ date: 1, timeSlot: 1 });

    res.json({ success: true, data: appointments });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update appointment status (shop admin)
// @route   PUT /api/appointments/:id/status
export const updateAppointmentStatus = async (req, res) => {
  try {
    const { status } = req.body;
    const appointment = await Appointment.findById(req.params.id);

    if (!appointment) {
      return res.status(404).json({ success: false, message: 'Appointment not found' });
    }

    // Verify shop ownership
    const shop = await Shop.findOne({ _id: appointment.shop, owner: req.user._id });
    if (!shop) {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    const previousStatus = appointment.status;
    appointment.status = status;
    await appointment.save();

    if (previousStatus !== status) {
      await notificationDbc.createNotification({
        recipient: appointment.customer,
        actor: req.user._id,
        type: 'status_updated',
        title: 'Appointment status updated',
        body: `Your appointment for ${appointment.service} was marked as ${status}.`,
        link: '/my-appointments'
      });
    }
    res.json({ success: true, data: appointment, message: `Appointment ${status}` });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Cancel appointment (customer)
// @route   PUT /api/appointments/:id/cancel
export const cancelAppointment = async (req, res) => {
  try {
    const appointment = await Appointment.findOne({
      _id: req.params.id,
      customer: req.user._id
    });

    if (!appointment) {
      return res.status(404).json({ success: false, message: 'Appointment not found' });
    }

    if (appointment.status === 'completed') {
      return res.status(400).json({ success: false, message: 'Cannot cancel a completed appointment' });
    }

    appointment.status = 'cancelled';
    await appointment.save();

    const shop = await Shop.findById(appointment.shop).select('owner name').lean();
    await notificationDbc.createNotification({
      recipient: shop?.owner,
      actor: req.user._id,
      type: 'status_updated',
      title: 'Appointment cancelled',
      body: `${req.user.name} cancelled their appointment for ${appointment.service}.`,
      link: '/appointments'
    });
    res.json({ success: true, data: appointment, message: 'Appointment cancelled' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get available time slots for a shop on a date
// @route   GET /api/appointments/slots/:shopId/:date
export const getAvailableSlots = async (req, res) => {
  try {
    const shop = await Shop.findById(req.params.shopId);
    if (!shop) {
      return res.status(404).json({ success: false, message: 'Shop not found' });
    }

    const openTime = shop.timing?.openTime || '09:00';
    const closeTime = shop.timing?.closeTime || '21:00';

    // Generate 30-min slots
    const slots = [];
    const [openH, openM] = openTime.split(':').map(Number);
    const [closeH, closeM] = closeTime.split(':').map(Number);
    let h = openH, m = openM;
    while (h < closeH || (h === closeH && m < closeM)) {
      slots.push(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
      m += 30;
      if (m >= 60) { h++; m = 0; }
    }

    // Find booked slots
    const startOfDay = new Date(req.params.date);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(req.params.date);
    endOfDay.setHours(23, 59, 59, 999);

    const booked = await Appointment.find({
      shop: req.params.shopId,
      date: { $gte: startOfDay, $lte: endOfDay },
      status: { $in: ['pending', 'confirmed'] }
    }).select('timeSlot');

    const bookedSlots = new Set(booked.map(a => a.timeSlot));
    const available = slots.map(slot => ({
      time: slot,
      available: !bookedSlots.has(slot)
    }));

    res.json({ success: true, data: available });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
