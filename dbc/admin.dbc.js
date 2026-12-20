import * as __cjsModule0 from '../utils/realtime.js';
import mongoose from 'mongoose';
import User from '../models/User.models.js';
import Shop from '../models/Shop.models.js';
import Appointment from '../models/Appointment.models.js';
import httpError from '../utils/httpError.js';

const { disconnectUser } = __cjsModule0;

const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 100;
const MAX_PAGE_NUMBER = 10000;

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const parsePositiveInt = (value, fallback, max = Number.MAX_SAFE_INTEGER) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed > 0 ? Math.min(parsed, max) : fallback;
};

const getStats = async () => {
  const recentSince = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const [
    totalShopOwners,
    activeShopOwners,
    blockedShopOwners,
    totalCustomers,
    totalShops,
    totalAppointments,
    recentRegistrations
  ] = await Promise.all([
    User.countDocuments({ role: 'shopOwner' }),
    User.countDocuments({ role: 'shopOwner', isActive: true }),
    User.countDocuments({ role: 'shopOwner', isActive: false }),
    User.countDocuments({ role: 'customer' }),
    Shop.countDocuments(),
    Appointment.countDocuments(),
    User.countDocuments({ role: 'shopOwner', createdAt: { $gte: recentSince } })
  ]);

  return {
    totalShopOwners,
    activeShopOwners,
    blockedShopOwners,
    totalCustomers,
    totalShops,
    totalAppointments,
    recentRegistrations
  };
};

const listBusinessOwners = async ({ status, search, page, limit }) => {
  const filter = { role: 'shopOwner' };
  if (status && !['active', 'blocked'].includes(status)) {
    throw httpError(400, 'Invalid business owner status filter');
  }
  if (status === 'active') filter.isActive = true;
  if (status === 'blocked') filter.isActive = false;

  const normalizedSearch = typeof search === 'string' ? search.trim().slice(0, 100) : '';
  if (normalizedSearch) {
    const expression = new RegExp(escapeRegex(normalizedSearch), 'i');
    filter.$or = [
      { name: expression },
      { phone: expression }
    ];
  }

  const currentPage = parsePositiveInt(page, 1, MAX_PAGE_NUMBER);
  const pageSize = parsePositiveInt(limit, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE);
  const [owners, total] = await Promise.all([
    User.find(filter)
      .select('name phone isActive lastLogin createdAt shop')
      .populate({
        path: 'shop',
        select: 'name address phone businessCategory services',
        populate: { path: 'businessCategory', select: 'name slug icon' }
      })
      .sort({ createdAt: -1, _id: -1 })
      .skip((currentPage - 1) * pageSize)
      .limit(pageSize)
      .lean(),
    User.countDocuments(filter)
  ]);

  return {
    owners,
    pagination: {
      page: currentPage,
      limit: pageSize,
      total,
      totalPages: Math.ceil(total / pageSize)
    }
  };
};

const getBusinessOwner = async (id) => {
  if (!mongoose.isValidObjectId(id)) {
    throw httpError(400, 'Invalid business owner id');
  }

  const owner = await User.findOne({ _id: id, role: 'shopOwner' })
    .select('name phone role isActive lastLogin createdAt shop')
    .populate({
      path: 'shop',
      select: 'name address phone businessCategory services',
      populate: { path: 'businessCategory', select: 'name slug icon' }
    })
    .lean();

  if (!owner) throw httpError(404, 'Business owner not found');

  const appointmentCount = owner.shop
    ? await Appointment.countDocuments({ shop: owner.shop._id })
    : 0;

  return { ...owner, appointmentCount };
};

const listUsers = async ({ status, search, page, limit }) => {
  const filter = { role: 'customer' };
  if (status && !['active', 'blocked'].includes(status)) {
    throw httpError(400, 'Invalid user status filter');
  }
  if (status === 'active') filter.isActive = true;
  if (status === 'blocked') filter.isActive = false;
  const normalizedSearch = typeof search === 'string' ? search.trim().slice(0, 100) : '';
  if (normalizedSearch) {
    const expression = new RegExp(escapeRegex(normalizedSearch), 'i');
    filter.$or = [{ name: expression }, { phone: expression }, { email: expression }];
  }

  const currentPage = parsePositiveInt(page, 1, MAX_PAGE_NUMBER);
  const pageSize = parsePositiveInt(limit, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE);
  const [users, total] = await Promise.all([
    User.find(filter)
      .select('name phone email role isActive lastLogin createdAt shop permissions')
      .populate('shop', 'name address phone')
      .sort({ createdAt: -1, _id: -1 })
      .skip((currentPage - 1) * pageSize)
      .limit(pageSize)
      .lean(),
    User.countDocuments(filter)
  ]);

  return {
    users,
    pagination: {
      page: currentPage,
      limit: pageSize,
      total,
      totalPages: Math.ceil(total / pageSize)
    }
  };
};

const getUserDetails = async (id) => {
  if (!mongoose.isValidObjectId(id)) throw httpError(400, 'Invalid user id');
  const user = await User.findOne({ _id: id, role: 'customer' })
    .select('name phone email role isActive lastLogin createdAt updatedAt shop permissions supplierProfile')
    .populate('shop', 'name address phone businessCategory')
    .populate('supplierProfile', 'name phone shop')
    .lean();
  if (!user) throw httpError(404, 'User not found');
  return user;
};

const setUserBlocked = async (id, blocked, actorId) => {
  if (!mongoose.isValidObjectId(id)) throw httpError(400, 'Invalid user id');
  if (id === actorId.toString()) throw httpError(400, 'You cannot block your own account');
  if (typeof blocked !== 'boolean') throw httpError(400, 'blocked must be a boolean');

  const user = await User.findById(id).select('+tokenVersion');
  if (!user) throw httpError(404, 'User not found');
  if (user.role !== 'customer') throw httpError(403, 'Only customer accounts can be managed here');

  if (blocked && user.isActive) {
    user.isActive = false;
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();
    disconnectUser(user._id);
  } else if (!blocked && !user.isActive) {
    user.isActive = true;
    await user.save();
  }

  return { _id: user._id, isActive: user.isActive };
};

const toggleBlockOwner = async (id) => {
  if (!mongoose.isValidObjectId(id)) {
    throw httpError(400, 'Invalid business owner id');
  }

  const owner = await User.findOne({ _id: id, role: 'shopOwner' }).select('+tokenVersion');
  if (!owner) throw httpError(404, 'Business owner not found');

  owner.isActive = !owner.isActive;
  if (!owner.isActive) {
    owner.tokenVersion = (owner.tokenVersion || 0) + 1;
  }
  await owner.save();
  if (!owner.isActive) disconnectUser(owner._id);
  return { isActive: owner.isActive };
};

const deleteBusinessOwner = async (id) => {
  if (!mongoose.isValidObjectId(id)) {
    throw httpError(400, 'Invalid business owner id');
  }

  const owner = await User.findOne({ _id: id, role: 'shopOwner' }).select('shop');
  if (!owner) throw httpError(404, 'Business owner not found');

  if (owner.shop) {
    await Appointment.deleteMany({ shop: owner.shop });
    await Shop.findByIdAndDelete(owner.shop);
  }
  await User.findByIdAndDelete(owner._id);
};

const getActivities = async () => {
  const [recentLogins, recentRegistrations, recentAppointments] = await Promise.all([
    User.find({ role: 'shopOwner', lastLogin: { $ne: null } })
      .select('name phone lastLogin shop')
      .populate('shop', 'name')
      .sort({ lastLogin: -1, _id: -1 })
      .limit(20)
      .lean(),
    User.find({ role: 'shopOwner' })
      .select('name phone createdAt shop')
      .populate('shop', 'name')
      .sort({ createdAt: -1, _id: -1 })
      .limit(20)
      .lean(),
    Appointment.find()
      .populate('shop', 'name')
      .populate('customer', 'name phone')
      .sort({ createdAt: -1, _id: -1 })
      .limit(20)
      .lean()
  ]);

  return { recentLogins, recentRegistrations, recentAppointments };
};

export { getStats, listBusinessOwners, getBusinessOwner, listUsers, getUserDetails, setUserBlocked, toggleBlockOwner, deleteBusinessOwner, getActivities };
