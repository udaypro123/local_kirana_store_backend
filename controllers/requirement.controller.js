import Requirement from '../models/Requirement.models.js';
import Bill from '../models/Bill.models.js';
import User from '../models/User.models.js';
import Shop from '../models/Shop.models.js';
import * as communicationDbc from '../dbc/communication.dbc.js';
import * as shopUserDbc from '../dbc/shop-user.dbc.js';

export const getShopCustomers = async (req, res, next) => {
  try {
    const result = await shopUserDbc.listCustomers(req.user, req.query);
    return res.json({ success: true, data: result.users, pagination: result.pagination });
  } catch (error) {
    return next(error);
  }
};

export const setShopCustomerBlocked = async (req, res, next) => {
  try {
    const result = await shopUserDbc.setCustomerBlocked(
      req.user,
      req.params.userId,
      req.body.blocked
    );
    return res.json({
      success: true,
      message: result.blockedForShop ? 'Customer blocked for this shop' : 'Customer unblocked for this shop',
      data: result
    });
  } catch (error) {
    return next(error);
  }
};

// ─── Customer endpoints ───

// @desc    Create a requirement for a shop
// @route   POST /api/requirements
export const createRequirement = async (req, res) => {
  try {
    const { shopId, items, userNote } = req.body;
    const shop = await Shop.findById(shopId);
    if (!shop || !shop.isActive) {
      return res.status(404).json({ success: false, message: 'Shop not found' });
    }
    if (shop.blockedUsers?.some((id) => id.toString() === req.user._id.toString())) {
      return res.status(403).json({ success: false, message: 'This shop is not accepting requests from your account' });
    }
    const requirement = await Requirement.create({
      user: req.user._id,
      shop: shopId,
      items,
      userNote
    });
    await communicationDbc.notifyRequirementCreated(requirement);
    res.status(201).json({ success: true, message: 'Requirement sent to shop', data: requirement });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get my requirements (customer)
// @route   GET /api/requirements/my
export const getMyRequirements = async (req, res) => {
  try {
    const { status } = req.query;
    const query = { user: req.user._id };
    if (status) query.status = status;

    const requirements = await Requirement.find(query)
      .populate('shop', 'name phone address logo')
      .sort({ createdAt: -1 });

    res.json({ success: true, data: requirements });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Cancel my requirement
// @route   PUT /api/requirements/:id/cancel
export const cancelRequirement = async (req, res) => {
  try {
    const requirement = await Requirement.findOne({
      _id: req.params.id,
      user: req.user._id
    });
    if (!requirement) {
      return res.status(404).json({ success: false, message: 'Requirement not found' });
    }
    if (['completed', 'cancelled'].includes(requirement.status)) {
      return res.status(400).json({ success: false, message: 'Cannot cancel this requirement' });
    }
    requirement.status = 'cancelled';
    await requirement.save();
    await communicationDbc.notifyRequirementStatus(requirement, { notifyShop: true });
    res.json({ success: true, message: 'Requirement cancelled', data: requirement });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─── Shop Owner endpoints ───

// @desc    Get requirements for my shop
// @route   GET /api/requirements/shop
export const getShopRequirements = async (req, res) => {
  try {
    const { status, search } = req.query;
    const query = { shop: req.user.shop };
    if (status && !['pending', 'processing', 'ready', 'completed', 'cancelled'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid requirement status' });
    }
    if (status) query.status = status;
    const normalizedSearch = typeof search === 'string' ? search.trim().slice(0, 100) : '';
    if (normalizedSearch) {
      const escapedSearch = normalizedSearch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const matchingUserIds = await User.distinct('_id', {
        role: 'customer',
        $or: [
          { name: new RegExp(escapedSearch, 'i') },
          { phone: new RegExp(escapedSearch, 'i') }
        ]
      });
      if (matchingUserIds.length === 0) {
        return res.json({ success: true, data: [] });
      }
      query.user = { $in: matchingUserIds };
    }

    const requirements = await Requirement.find(query)
      .populate('user', 'name phone')
      .sort({ createdAt: -1 });

    const requirementIds = requirements.map((requirement) => requirement._id);
    const legacyBillNotes = requirements.map(
      (requirement) => `Created from customer requirement ${requirement._id}`
    );
    const bills = requirementIds.length > 0
      ? await Bill.find({
        shop: req.user.shop,
        $or: [
          { requirement: { $in: requirementIds } },
          { notes: { $in: legacyBillNotes } }
        ]
      }).select('requirement billNumber createdAt notes').sort({ createdAt: -1 }).lean()
      : [];
    const billByRequirement = new Map();
    for (const bill of bills) {
      const requirementId = bill.requirement?.toString()
        || bill.notes?.match(/Created from customer requirement ([a-f\d]{24})/i)?.[1];
      if (requirementId && !billByRequirement.has(requirementId)) {
        billByRequirement.set(requirementId, {
          _id: bill._id,
          billNumber: bill.billNumber,
          createdAt: bill.createdAt
        });
      }
    }

    res.json({
      success: true,
      data: requirements.map((requirement) => ({
        ...requirement.toObject(),
        bill: billByRequirement.get(requirement._id.toString()) || null
      }))
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update requirement status (shop owner)
// @route   PUT /api/requirements/:id/status
export const updateRequirementStatus = async (req, res) => {
  try {
    const { status, shopNote } = req.body;
    const allowed = ['processing', 'ready', 'completed', 'cancelled'];
    if (!allowed.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status' });
    }

    const requirement = await Requirement.findOne({
      _id: req.params.id,
      shop: req.user.shop
    });
    if (!requirement) {
      return res.status(404).json({ success: false, message: 'Requirement not found' });
    }

    const previousStatus = requirement.status;
    requirement.status = status;
    if (shopNote !== undefined) requirement.shopNote = shopNote;
    await requirement.save();
    if (previousStatus !== status) {
      await communicationDbc.notifyRequirementStatus(requirement);
    }

    res.json({ success: true, message: `Requirement marked as ${status}`, data: requirement });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
