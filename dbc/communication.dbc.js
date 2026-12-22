import * as __cjsModule0 from '../utils/realtime.js';
import mongoose from 'mongoose';
import Requirement from '../models/Requirement.models.js';
import CommunicationMessage from '../models/CommunicationMessage.models.js';
import Shop from '../models/Shop.models.js';
import User from '../models/User.models.js';
import httpError from '../utils/httpError.js';
import * as notificationDbc from './notification.dbc.js';

const { emitToUser } = __cjsModule0;

const getThreadFilter = (user) => {
  if (user.role === 'customer') return { user: user._id };
  if (user.role === 'shopOwner' && user.shop) return { shop: user.shop };
  throw httpError(403, 'Communication is only available to customers and shop owners');
};

const assertThreadAccess = async (user, requirementId) => {
  if (!mongoose.isValidObjectId(requirementId)) throw httpError(400, 'Invalid conversation');
  const requirement = await Requirement.findOne({
    _id: requirementId,
    ...getThreadFilter(user)
  }).populate('shop', 'name owner blockedUsers');
  if (!requirement) throw httpError(404, 'Conversation not found');
  const isCustomerBlocked = requirement.shop.blockedUsers?.some(
    (id) => id.toString() === requirement.user.toString()
  );
  if (isCustomerBlocked) throw httpError(403, 'This shop has blocked communication for this account');
  return requirement;
};

const listThreads = async (user) => {
  const requirements = await Requirement.find(getThreadFilter(user))
    .populate('shop', 'name')
    .populate('user', 'name phone')
    .sort({ updatedAt: -1, _id: -1 })
    .limit(100)
    .lean();

  if (!requirements.length) return [];
  const grouped = new Map();
  for (const requirement of requirements) {
    const shopId = requirement.shop?._id?.toString() || requirement.shop?.toString();
    const customerId = requirement.user?._id?.toString() || requirement.user?.toString();
    const key = `${shopId}:${customerId}`;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(requirement);
  }

  const groupedThreads = [...grouped.values()].map((items) => {
    const sorted = [...items].sort((a, b) =>
      new Date(b.updatedAt) - new Date(a.updatedAt) || b._id.toString().localeCompare(a._id.toString())
    );
    const latest = sorted[0];
    return {
      ...latest,
      requirementIds: sorted.map((item) => item._id),
      threadKey: `${latest.shop._id || latest.shop}:${latest.user._id || latest.user}`
    };
  });

  const requirementIds = groupedThreads.flatMap((thread) => thread.requirementIds);
  const latestMessages = await CommunicationMessage.aggregate([
    { $match: { requirement: { $in: requirementIds } } },
    { $sort: { createdAt: -1, _id: -1 } },
    { $group: { _id: '$requirement', message: { $first: '$$ROOT' } } }
  ]);
  const lastMessageByRequirement = new Map(
    latestMessages.map(({ _id, message }) => [_id.toString(), message])
  );

  return groupedThreads.map((thread) => {
    const threadMessages = thread.requirementIds
      .map((id) => lastMessageByRequirement.get(id.toString()))
      .filter(Boolean)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    return {
      ...thread,
      lastMessage: threadMessages[0] || null
    };
  }).sort((a, b) =>
    new Date(b.lastMessage?.createdAt || b.updatedAt) - new Date(a.lastMessage?.createdAt || a.updatedAt)
  );
};

const listMessages = async (user, requirementId) => {
  const anchor = await assertThreadAccess(user, requirementId);
  const relatedRequirements = await Requirement.find({
    shop: anchor.shop._id,
    user: anchor.user
  }).select('_id').lean();
  const relatedIds = relatedRequirements.map((item) => item._id);
  return CommunicationMessage.find({ requirement: { $in: relatedIds } })
    .sort({ createdAt: -1, _id: -1 })
    .limit(200)
    .lean()
    .then((messages) => messages.reverse());
};

const sendMessage = async (user, requirementId, input) => {
  const requirement = await assertThreadAccess(user, requirementId);
  const messageText = typeof input === 'string' ? input.trim() : '';
  if (!messageText || messageText.length > 2000) {
    throw httpError(400, 'Message must be between 1 and 2000 characters');
  }

  const isCustomer = user.role === 'customer';
  const shopOwnerId = requirement.shop.owner?._id || requirement.shop.owner;
  const recipientId = isCustomer ? shopOwnerId : requirement.user;
  const message = await CommunicationMessage.create({
    requirement: requirement._id,
    shop: requirement.shop._id,
    customer: requirement.user,
    sender: user._id,
    senderName: user.name,
    senderRole: user.role,
    message: messageText
  });
  const result = message.toObject();

  emitToUser(user._id, 'communication:message', result);
  emitToUser(recipientId, 'communication:message', result);
  await notificationDbc.createNotification({
    recipient: recipientId,
    actor: user._id,
    type: 'chat_message',
    title: `New message from ${user.name}`,
    body: messageText.slice(0, 300),
    link: `/communications?thread=${requirement._id}`,
    requirement: requirement._id
  });

  return result;
};

const notifyRequirementCreated = async (requirement) => {
  const shop = await Shop.findById(requirement.shop).select('owner name').lean();
  if (!shop?.owner) return null;
  const customer = await User.findById(requirement.user).select('name').lean();
  return notificationDbc.createNotification({
    recipient: shop.owner,
    actor: requirement.user,
    type: 'requirement_created',
    title: 'New customer request',
    body: `${customer?.name || 'A customer'} sent ${requirement.items.length} item(s) to ${shop.name}.`,
    link: '/requirements',
    requirement: requirement._id
  });
};

const notifyRequirementStatus = async (requirement, { notifyShop = false } = {}) => {
  const shop = await Shop.findById(requirement.shop).select('owner name').lean();
  return notificationDbc.createNotification({
    recipient: notifyShop ? shop?.owner : requirement.user,
    actor: notifyShop ? requirement.user : shop?.owner,
    type: 'status_updated',
    title: notifyShop ? 'Customer cancelled a request' : 'Request status updated',
    body: (notifyShop
      ? `A customer cancelled their request to ${shop?.name || 'your shop'}.`
      : `${shop?.name || 'The shop'} marked your request as ${requirement.status}.${requirement.shopNote ? ` ${requirement.shopNote}` : ''}`).slice(0, 500),
    link: notifyShop ? '/requirements' : '/my-requirements',
    requirement: requirement._id
  });
};

export { listMessages, listThreads, notifyRequirementCreated, notifyRequirementStatus, sendMessage };
