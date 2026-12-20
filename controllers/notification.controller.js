import asyncHandler from '../utils/asyncHandler.js';
import * as notificationDbc from '../dbc/notification.dbc.js';

export const getNotifications = asyncHandler(async (req, res) => {
  const data = await notificationDbc.listNotifications(req.user._id);
  return res.json({ success: true, data });
});

export const markAllNotificationsRead = asyncHandler(async (req, res) => {
  await notificationDbc.markAllRead(req.user._id);
  return res.json({ success: true, message: 'Notifications marked as read' });
});

export const markNotificationRead = asyncHandler(async (req, res) => {
  await notificationDbc.markRead(req.user._id, req.params.id);
  return res.json({ success: true, message: 'Notification marked as read' });
});
