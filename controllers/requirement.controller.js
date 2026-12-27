import Requirement from '../models/Requirement.models.js';
import Bill from '../models/Bill.models.js';
import User from '../models/User.models.js';
import Shop from '../models/Shop.models.js';
import * as communicationDbc from '../dbc/communication.dbc.js';
import * as shopUserDbc from '../dbc/shop-user.dbc.js';
import { deleteCachedKeys, getCachedJson, setCachedJson } from '../services/cache.service.js';
import { customerRequirementsKey } from '../cache/cacheKeys.js';
import Product from '../models/Product.models.js';
import { extractRequirementText, parseRequirementItems } from '../services/requirementParser.service.js';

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
    await deleteCachedKeys(customerRequirementsKey(req.user._id.toString()));
    res.status(201).json({ success: true, message: 'Requirement sent to shop', data: requirement });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const uploadRequirement = async (req, res) => {
  try {
    const { shopId, userNote } = req.body;
    if (!shopId) {
      return res.status(400).json({ success: false, message: 'Select a shop before uploading' });
    }

    const shop = await Shop.findById(shopId);
    if (!shop || !shop.isActive) {
      return res.status(404).json({ success: false, message: 'Shop not found' });
    }
    if (shop.blockedUsers?.some((id) => id.toString() === req.user._id.toString())) {
      return res.status(403).json({ success: false, message: 'This shop is not accepting requests from your account' });
    }

    const text = await extractRequirementText(req.file);
    const items = await parseRequirementItems(text, shopId);
    if (!items.length) {
      return res.status(422).json({
        success: false,
        message: 'No requirement items could be read from the uploaded file'
      });
    }

    const requirement = await Requirement.create({
      user: req.user._id,
      shop: shopId,
      items,
      userNote: userNote?.trim() || 'Uploaded with AI requirement reader'
    });
    await communicationDbc.notifyRequirementCreated(requirement);
    await deleteCachedKeys(customerRequirementsKey(req.user._id.toString()));

    return res.status(201).json({
      success: true,
      message: 'Requirement list uploaded and sent to the selected shop',
      data: requirement,
      parsedItems: items,
      sourceText: text
    });
  } catch (error) {
    const status = error.statusCode || 400;
    return res.status(status).json({ success: false, message: error.message });
  }
};

export const createVoiceRequirement = async (req, res) => {
  try {
    const { shopId, text, userNote } = req.body;
    if (!shopId) {
      return res.status(400).json({ success: false, message: 'Select a shop before placing a voice order' });
    }
    if (!text?.trim()) {
      return res.status(400).json({ success: false, message: 'Say or type your requirement list first' });
    }

    const shop = await Shop.findById(shopId);
    if (!shop || !shop.isActive) {
      return res.status(404).json({ success: false, message: 'Shop not found' });
    }
    if (shop.blockedUsers?.some((id) => id.toString() === req.user._id.toString())) {
      return res.status(403).json({ success: false, message: 'This shop is not accepting requests from your account' });
    }

    const voiceText = text
      .replace(/[।]/g, '\n')
      .replace(/\s+(?:and|then|also|एंड|और|फिर)\s+/gi, '\n')
      .replace(/,/g, '\n');
    const items = await parseRequirementItems(voiceText, shopId);
    if (!items.length) {
      return res.status(422).json({
        success: false,
        message: 'No requirement items could be understood from your voice order'
      });
    }

    const requirement = await Requirement.create({
      user: req.user._id,
      shop: shopId,
      items,
      userNote: userNote?.trim() || 'Created from voice order'
    });
    await communicationDbc.notifyRequirementCreated(requirement);
    await deleteCachedKeys(customerRequirementsKey(req.user._id.toString()));

    return res.status(201).json({
      success: true,
      message: 'Voice order sent to the selected shop',
      data: requirement,
      parsedItems: items,
      sourceText: text
    });
  } catch (error) {
    const status = error.statusCode || 400;
    return res.status(status).json({ success: false, message: error.message });
  }
};

export const answerRequirementQuestion = async (req, res) => {
  try {
    const { shopId, question } = req.body;
    if (!shopId || !question?.trim()) {
      return res.status(400).json({ success: false, message: 'Select a shop and enter your question' });
    }

    const shop = await Shop.findOne({
      _id: shopId,
      isActive: true
    })
      .select('name phone address timing businessCategory')
      .populate('businessCategory', 'name nameHi');
    if (!shop) {
      return res.status(404).json({ success: false, message: 'Shop not found' });
    }

    const products = await Product.find({
      shop: shopId,
      isActive: true
    }).select('name nameHi subProductNames sellingPrice mrp stock unit').sort({ name: 1 }).limit(100);

    const normalizedQuestion = question.toLowerCase();
    let answer;
    if (/all\s*(the\s*)?(item|product|product(s)?|item(s)?)|सारे?\s*(सभी)?\s*(item|items|प्रोडक्ट|सामान)/.test(normalizedQuestion)) {
      const available = products.filter((product) => product.stock > 0);
      answer = available.length
        ? `${shop.name} currently has these products: ${available.slice(0, 20).map((product) =>
            `${product.name} (${product.stock} ${product.unit || 'piece'})`
          ).join(', ')}.`
        : `${shop.name} currently has no in-stock products.`;
    } else if (/stock|available|availability|उपलब|स्टॉक/.test(normalizedQuestion)) {
      const available = products.filter((product) => product.stock > 0);
      answer = available.length
        ? `${shop.name} currently has ${available.length} active products in stock. Examples: ${available.slice(0, 5).map((product) => `${product.name} (${product.stock} ${product.unit || 'piece'})`).join(', ')}.`
        : `${shop.name} currently has no in-stock products.`;
    } else if (/price|cost|rate|कीमत|दाम/.test(normalizedQuestion)) {
      const mentioned = products.find((product) => [
        product.name,
        product.nameHi,
        ...(product.subProductNames || [])
      ].some((alias) => normalizedQuestion.includes(String(alias || '').toLowerCase())));
      answer = mentioned
        ? `${mentioned.name} is ₹${mentioned.sellingPrice}/${mentioned.unit || 'piece'}${mentioned.stock > 0 ? ` and ${mentioned.stock} ${mentioned.unit || 'piece'} is available` : ' and is currently out of stock'} at ${shop.name}.`
        : `I can check a product price only if you include the product name. ${shop.name} currently lists ${products.length} products.`;
    } else if (/time|open|timing|hours|खुल|समय/.test(normalizedQuestion)) {
      answer = shop.timing?.openTime && shop.timing?.closeTime
        ? `${shop.name} is open from ${shop.timing.openTime} to ${shop.timing.closeTime}.`
        : `${shop.name} has not added its opening and closing time.`;
    } else if (/address|location|where|पता|कहां|कहाँ/.test(normalizedQuestion)) {
      const address = [shop.address?.street, shop.address?.city, shop.address?.state, shop.address?.pincode].filter(Boolean).join(', ');
      answer = address ? `${shop.name} is at ${address}.` : `${shop.name} has not added its address.`;
    } else if (/phone|number|contact|फोन|नंबर/.test(normalizedQuestion)) {
      answer = shop.phone ? `The contact number for ${shop.name} is ${shop.phone}.` : `${shop.name} has not added a phone number.`;
    } else {
      answer = `${shop.name} has ${products.length} listed products. Ask about a product price, stock availability, opening time, address, or phone number.`;
    }

    return res.json({
      success: true,
      data: {
        answer,
        shop: { _id: shop._id, name: shop.name },
        context: {
          productCount: products.length,
          inStockCount: products.filter((product) => product.stock > 0).length
        }
      }
    });
  } catch (error) {
    if (error.name === 'CastError') {
      return res.status(404).json({ success: false, message: 'Shop not found' });
    }
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get my requirements (customer)
// @route   GET /api/requirements/my
export const getMyRequirements = async (req, res) => {
  try {
    const { status } = req.query;
    if (!status) {
      const cacheKey = customerRequirementsKey(req.user._id.toString());
      const cachedRequirements = await getCachedJson(cacheKey);
      if (cachedRequirements) {
        return res.json({ success: true, data: cachedRequirements, cached: true });
      }
    }

    const query = { user: req.user._id };
    if (status) query.status = status;

    const requirements = await Requirement.find(query)
      .populate('shop', 'name phone address logo')
      .sort({ createdAt: -1 });

    if (!status) {
      await setCachedJson(customerRequirementsKey(req.user._id.toString()), requirements, 120);
    }
    res.json({ success: true, data: requirements, cached: false });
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
    await deleteCachedKeys(customerRequirementsKey(req.user._id.toString()));
    res.json({ success: true, message: 'Requirement cancelled', data: requirement });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const deleteCancelledRequirement = async (req, res) => {
  try {
    const query = { _id: req.params.id, status: 'cancelled' };

    if (req.user.role === 'customer') {
      query.user = req.user._id;
    } else if (req.user.role === 'shopOwner') {
      if (!req.user.shop) {
        return res.status(400).json({ success: false, message: 'Shop is not linked to this account' });
      }
      query.shop = req.user.shop;
    }

    const requirement = await Requirement.findOne(query);
    if (!requirement) {
      return res.status(404).json({
        success: false,
        message: 'Only a cancelled request can be deleted'
      });
    }

    await Requirement.deleteOne({ _id: requirement._id });
    await deleteCachedKeys(customerRequirementsKey(requirement.user.toString()));

    return res.json({
      success: true,
      message: 'Cancelled request deleted',
      data: { _id: requirement._id }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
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
    await deleteCachedKeys(customerRequirementsKey(requirement.user.toString()));

    res.json({ success: true, message: `Requirement marked as ${status}`, data: requirement });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
