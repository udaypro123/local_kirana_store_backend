import asyncHandler from '../utils/asyncHandler.js';
import * as adminDbc from '../dbc/admin.dbc.js';

export const getAdminStats = asyncHandler(async (req, res) => {
  const data = await adminDbc.getStats();
  return res.json({ success: true, data });
});

export const listBusinessOwners = asyncHandler(async (req, res) => {
  const result = await adminDbc.listBusinessOwners(req.query);
  return res.json({
    success: true,
    data: result.owners,
    pagination: result.pagination
  });
});

export const getBusinessOwner = asyncHandler(async (req, res) => {
  const data = await adminDbc.getBusinessOwner(req.params.id);
  return res.json({ success: true, data });
});

export const listUsers = asyncHandler(async (req, res) => {
  const result = await adminDbc.listUsers(req.query);
  return res.json({ success: true, data: result.users, pagination: result.pagination });
});

export const getUserDetails = asyncHandler(async (req, res) => {
  const data = await adminDbc.getUserDetails(req.params.id);
  return res.json({ success: true, data });
});

export const setUserBlocked = asyncHandler(async (req, res) => {
  const data = await adminDbc.setUserBlocked(req.params.id, req.body.blocked, req.user._id);
  return res.json({
    success: true,
    message: data.isActive ? 'User unblocked' : 'User blocked',
    data
  });
});

export const toggleBlockOwner = asyncHandler(async (req, res) => {
  const data = await adminDbc.toggleBlockOwner(req.params.id);
  return res.json({
    success: true,
    message: data.isActive ? 'Business owner unblocked' : 'Business owner blocked',
    data
  });
});

export const deleteBusinessOwner = asyncHandler(async (req, res) => {
  await adminDbc.deleteBusinessOwner(req.params.id);
  return res.json({
    success: true,
    message: 'Business owner and associated data deleted'
  });
});

export const getActivities = asyncHandler(async (req, res) => {
  const data = await adminDbc.getActivities();
  return res.json({ success: true, data });
});
