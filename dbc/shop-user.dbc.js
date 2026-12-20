import mongoose from 'mongoose';
import User from '../models/User.models.js';
import Shop from '../models/Shop.models.js';
import Requirement from '../models/Requirement.models.js';
import httpError from '../utils/httpError.js';

const getShopForOwner = async (user) => {
  if (!user.shop) throw httpError(404, 'Shop not found');
  const shop = await Shop.findOne({ _id: user.shop, owner: user._id });
  if (!shop) throw httpError(404, 'Shop not found');
  return shop;
};

const listCustomers = async (user, { search, status, page = 1, limit = 50 }) => {
  if (status && !['all', 'active', 'blocked'].includes(status)) {
    throw httpError(400, 'Invalid user status filter');
  }
  const shop = await getShopForOwner(user);
  const customerIds = await Requirement.distinct('user', { shop: shop._id });
  const query = { _id: { $in: customerIds }, role: 'customer' };
  if (status === 'blocked') {
    const blockedIds = new Set(shop.blockedUsers.map((id) => id.toString()));
    query._id.$in = customerIds.filter((id) => blockedIds.has(id.toString()));
  }
  if (status === 'active') query._id.$nin = shop.blockedUsers;

  const normalizedSearch = typeof search === 'string' ? search.trim().slice(0, 100) : '';
  if (normalizedSearch) {
    const escaped = normalizedSearch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const expression = new RegExp(escaped, 'i');
    query.$or = [{ name: expression }, { phone: expression }, { email: expression }];
  }

  const currentPage = Math.max(1, Math.min(Number.parseInt(page, 10) || 1, 10000));
  const pageSize = Math.max(1, Math.min(Number.parseInt(limit, 10) || 50, 100));
  const [users, total] = await Promise.all([
    User.find(query)
      .select('name phone email role isActive lastLogin createdAt')
      .sort({ name: 1, _id: 1 })
      .skip((currentPage - 1) * pageSize)
      .limit(pageSize)
      .lean(),
    User.countDocuments(query)
  ]);
  const blockedIds = new Set(shop.blockedUsers.map((id) => id.toString()));

  return {
    users: users.map((customer) => ({
      ...customer,
      blockedForShop: blockedIds.has(customer._id.toString())
    })),
    pagination: {
      page: currentPage,
      limit: pageSize,
      total,
      totalPages: Math.ceil(total / pageSize)
    }
  };
};

const setCustomerBlocked = async (user, customerId, blocked) => {
  if (!mongoose.isValidObjectId(customerId)) throw httpError(400, 'Invalid user id');
  if (typeof blocked !== 'boolean') throw httpError(400, 'blocked must be a boolean');
  const shop = await getShopForOwner(user);
  const customerExists = await Requirement.exists({
    shop: shop._id,
    user: customerId
  });
  if (!customerExists) throw httpError(404, 'Customer not found for this shop');
  const customer = await User.findOne({ _id: customerId, role: 'customer' })
    .select('_id name phone');
  if (!customer) throw httpError(404, 'Customer not found');

  if (blocked) {
    await Shop.updateOne({ _id: shop._id }, { $addToSet: { blockedUsers: customer._id } });
  } else {
    await Shop.updateOne({ _id: shop._id }, { $pull: { blockedUsers: customer._id } });
  }
  return { userId: customer._id, blockedForShop: blocked };
};

export { listCustomers, setCustomerBlocked };
