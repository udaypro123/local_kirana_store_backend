export const customerOrdersKey = (customerId) => `customer:${customerId}:orders`;
export const customerSelectedShopKey = (customerId) => `customer:${customerId}:selected-shop`;
export const customerShopsKey = (customerId) => `customer:${customerId}:shops`;
export const userProfileKey = (userId) => `user:${userId}:profile`;
export const customerNearbyShopsKey = (customerId, distance) => `customer:${customerId}:shops:nearby:${distance}`;
export const customerRequirementsKey = (customerId) => `customer:${customerId}:requirements`;
