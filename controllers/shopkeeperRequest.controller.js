import mongoose from 'mongoose';
import asyncHandler from '../utils/asyncHandler.js';
import ShopkeeperRequest from '../models/ShopkeeperRequest.models.js';

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const createRequest = asyncHandler(async (req, res) => {
  const { name, phone, shopName, city, businessCategory, message } = req.body;
  const existing = await ShopkeeperRequest.findOne({ phone, status: 'pending' }).select('_id');
  if (existing) {
    return res.status(409).json({
      success: false,
      message: 'A request for this phone number is already under review'
    });
  }

  const request = await ShopkeeperRequest.create({
    name,
    phone,
    shopName,
    city,
    businessCategory,
    message
  });

  return res.status(201).json({
    success: true,
    message: 'Shopkeeper access request received',
    data: { id: request._id, status: request.status }
  });
});

export const listRequests = asyncHandler(async (req, res) => {
  const { status = 'pending', search = '' } = req.query;
  if (!['all', 'pending', 'approved', 'rejected'].includes(status)) {
    return res.status(400).json({ success: false, message: 'Invalid request status filter' });
  }

  const filter = status === 'all' ? {} : { status };
  const normalizedSearch = typeof search === 'string' ? search.trim().slice(0, 100) : '';
  if (normalizedSearch) {
    const expression = new RegExp(escapeRegex(normalizedSearch), 'i');
    filter.$or = [
      { name: expression },
      { phone: expression },
      { shopName: expression },
      { city: expression }
    ];
  }

  const requests = await ShopkeeperRequest.find(filter)
    .populate('reviewedBy', 'name')
    .sort({ createdAt: -1, _id: -1 })
    .limit(100)
    .lean();

  return res.json({ success: true, data: requests });
});

export const updateStatus = asyncHandler(async (req, res) => {
  const { status, reviewNote = '' } = req.body;
  if (!['approved', 'rejected', 'pending'].includes(status)) {
    return res.status(400).json({ success: false, message: 'Invalid request status' });
  }
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ success: false, message: 'Invalid request id' });
  }

  const request = await ShopkeeperRequest.findByIdAndUpdate(
    req.params.id,
    {
      status,
      reviewNote: String(reviewNote).trim().slice(0, 500),
      reviewedBy: req.user._id,
      reviewedAt: new Date()
    },
    { new: true, runValidators: true }
  ).lean();

  if (!request) return res.status(404).json({ success: false, message: 'Shopkeeper request not found' });
  return res.json({ success: true, message: `Request ${status}`, data: request });
});
