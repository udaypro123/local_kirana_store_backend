import 'dotenv/config';
import mongoose from 'mongoose';
import connectDB from '../config/db.js';
import User from '../models/User.models.js';
import Shop from '../models/Shop.models.js';
import BusinessCategory from '../models/BusinessCategory.models.js';
import Category from '../models/Category.models.js';
import Product from '../models/Product.models.js';
import Customer from '../models/Customer.models.js';
import Supplier from '../models/Supplier.models.js';
import Bill from '../models/Bill.models.js';
import InventoryLog from '../models/InventoryLog.models.js';
import Requirement from '../models/Requirement.models.js';
import Payment from '../models/Payment.models.js';

const DEMO_PHONES = [
  '9876500001',
  '9876500002',
  '9876500003',
  '9876500004',
  '9876500005'
];

await connectDB();

try {
  const demoUsers = await User.find({ phone: { $in: DEMO_PHONES } }).select('_id shop phone');
  const demoShopIds = new Set(demoUsers.map((user) => user.shop?.toString()).filter(Boolean));

  const demoOwner = demoUsers.find((user) => user.phone === '9876500002');
  if (demoOwner?._id) {
    const ownedShops = await Shop.find({ owner: demoOwner._id }).select('_id');
    ownedShops.forEach((shop) => demoShopIds.add(shop._id.toString()));
  }

  const phoneOwnedShops = await Shop.find({ phone: { $in: ['9876500012'] } }).select('_id');
  phoneOwnedShops.forEach((shop) => demoShopIds.add(shop._id.toString()));

  const nameOwnedShops = await Shop.find({ name: 'Sharma Kirana & General Store' }).select('_id');
  nameOwnedShops.forEach((shop) => demoShopIds.add(shop._id.toString()));

  const shopIds = [...demoShopIds].map((id) => new mongoose.Types.ObjectId(id));

  if (shopIds.length) {
    await Promise.all([
      Bill.deleteMany({ shop: { $in: shopIds } }),
      InventoryLog.deleteMany({ shop: { $in: shopIds } }),
      Requirement.deleteMany({ shop: { $in: shopIds } }),
      Payment.deleteMany({ shop: { $in: shopIds } }),
      Product.deleteMany({ shop: { $in: shopIds } }),
      Category.deleteMany({ shop: { $in: shopIds } }),
      Customer.deleteMany({ shop: { $in: shopIds } }),
      Supplier.deleteMany({ shop: { $in: shopIds } }),
      Shop.deleteMany({ _id: { $in: shopIds } })
    ]);
  }

  await User.deleteMany({ phone: { $in: DEMO_PHONES } });
  await BusinessCategory.deleteOne({
    slug: 'kirana-grocery',
    description: 'Daily grocery and household essentials'
  });

  console.log('Seed/demo accounts and seed data removed.');
} finally {
  await mongoose.disconnect();
}
