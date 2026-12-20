import asyncHandler from '../utils/asyncHandler.js';
import * as communicationDbc from '../dbc/communication.dbc.js';

export const getThreads = asyncHandler(async (req, res) => {
  const data = await communicationDbc.listThreads(req.user);
  return res.json({ success: true, data });
});

export const getMessages = asyncHandler(async (req, res) => {
  const data = await communicationDbc.listMessages(req.user, req.params.requirementId);
  return res.json({ success: true, data });
});

export const sendMessage = asyncHandler(async (req, res) => {
  const data = await communicationDbc.sendMessage(
    req.user,
    req.params.requirementId,
    req.body.message
  );
  return res.status(201).json({ success: true, data });
});
