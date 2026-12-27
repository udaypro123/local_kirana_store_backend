import Shop from '../models/Shop.models.js';
import Product from '../models/Product.models.js';

const DEFAULT_NEARBY_SHOP_DISTANCE_KM = 5;

const listActiveShops = async (
  coordinates,
  businessCategoryId,
  distanceKm = DEFAULT_NEARBY_SHOP_DISTANCE_KM
) => {
  const filter = { isActive: true };
  if (distanceKm !== null) {
    filter.location = {
      $nearSphere: {
        $geometry: { type: 'Point', coordinates },
        $maxDistance: distanceKm * 1000
      }
    }
  }
  if (businessCategoryId) filter.businessCategory = businessCategoryId;

  const shopQuery = Shop.find(filter);
  if (distanceKm === null) shopQuery.sort({ name: 1 });

  const shops = await shopQuery
    .select('name logo address phone timing businessCategory owner gstNumber upiId services')
    .populate({
      path: 'owner',
      match: { role: 'shopOwner', isActive: true },
      select: 'name'
    })
    .populate('businessCategory', 'name nameHi slug')
    .lean();

  const activeOwnerShops = shops.filter((shop) => shop.owner);
  if (activeOwnerShops.length === 0) return [];

  const shopIds = activeOwnerShops.map((shop) => shop._id);
  const productCounts = await Product.aggregate([
    { $match: { shop: { $in: shopIds }, isActive: true } },
    { $group: { _id: '$shop', count: { $sum: 1 } } }
  ]);
  const countByShopId = new Map(
    productCounts.map(({ _id, count }) => [_id.toString(), count])
  );

  return activeOwnerShops.map((shop) => ({
    ...shop,
    productCount: countByShopId.get(shop._id.toString()) || 0
  }));
};

export { listActiveShops };
