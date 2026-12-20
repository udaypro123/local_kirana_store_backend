import * as __cjsModule0 from '../utils/realtime.js';
import mongoose from 'mongoose';
import Notification from '../models/Notification.models.js';
import httpError from '../utils/httpError.js';

const { emitToUser } = __cjsModule0;

const createNotification = async ({ recipient, actor, ...data }) => {
  if (!recipient) return null;
  const notification = await Notification.create({
    recipient,
    actor,
    ...data
  });
  const result = notification.toObject();
  emitToUser(recipient, 'notification:new', result);
  return result;
};

const listNotifications = async (userId) => {
  const [notifications, unreadCount] = await Promise.all([
    Notification.find({ recipient: userId }).sort({ createdAt: -1 }).limit(50).lean(),
    Notification.countDocuments({ recipient: userId, readAt: null })
  ]);
  return { notifications, unreadCount };
};

const markRead = async (userId, id) => {
  if (!mongoose.isValidObjectId(id)) throw httpError(400, 'Invalid notification id');
  const notification = await Notification.findOneAndUpdate(
    { _id: id, recipient: userId, readAt: null },
    { $set: { readAt: new Date() } },
    { new: true }
  ).lean();
  return notification;
};

const markAllRead = async (userId) => {
  await Notification.updateMany(
    { recipient: userId, readAt: null },
    { $set: { readAt: new Date() } }
  );
};

export { createNotification, listNotifications, markAllRead, markRead };
