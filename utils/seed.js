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

const PASSWORD = 'demo123456';
const DEMO_PHONES = [
  '9876500001',
  '9876500002',
  '9876500003',
  '9876500004',
  '9876500005'
];

await connectDB();

try {
  const oldDemoUsers = await User.find({ phone: { $in: DEMO_PHONES } }).select('_id shop');
  const demoShopIds = [...new Set(oldDemoUsers.map((user) => user.shop?.toString()).filter(Boolean))]
    .map((id) => new mongoose.Types.ObjectId(id));

  if (demoShopIds.length) {
    await Promise.all([
      Bill.deleteMany({ shop: { $in: demoShopIds } }),
      InventoryLog.deleteMany({ shop: { $in: demoShopIds } }),
      Requirement.deleteMany({ shop: { $in: demoShopIds } }),
      Payment.deleteMany({ shop: { $in: demoShopIds } }),
      Product.deleteMany({ shop: { $in: demoShopIds } }),
      Category.deleteMany({ shop: { $in: demoShopIds } }),
      Customer.deleteMany({ shop: { $in: demoShopIds } }),
      Supplier.deleteMany({ shop: { $in: demoShopIds } }),
      Shop.deleteMany({ _id: { $in: demoShopIds } })
    ]);
  }
  await User.deleteMany({ phone: { $in: DEMO_PHONES } });

  const admin = await User.create({
    name: 'KiranaGo Admin',
    phone: '9876500001',
    password: PASSWORD,
    role: 'admin',
    location: { type: 'Point', coordinates: [77.2090, 28.6139] },
    address: { street: 'Demo HQ', city: 'New Delhi', state: 'Delhi', pincode: '110001' }
  });

  const groceryCategory = await BusinessCategory.findOneAndUpdate(
    { slug: 'kirana-grocery' },
    {
      name: 'Kirana Grocery',
      nameHi: 'किराना और ग्रोसरी',
      slug: 'kirana-grocery',
      icon: 'ShoppingBasket',
      description: 'Daily grocery and household essentials',
      descriptionHi: 'दैनिक किराना और घरेलू सामान',
      isActive: true,
      sortOrder: 1,
      createdBy: admin._id
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  const owner = await User.create({
    name: 'Ramesh Sharma',
    phone: '9876500002',
    password: PASSWORD,
    role: 'shopOwner',
    location: { type: 'Point', coordinates: [77.2197, 28.6304] },
    address: { street: '12 Chandni Chowk Road', city: 'New Delhi', state: 'Delhi', pincode: '110006' }
  });

  const shop = await Shop.create({
    owner: owner._id,
    businessCategory: groceryCategory._id,
    name: 'Sharma Kirana & General Store',
    phone: '9876500012',
    address: { street: '12 Chandni Chowk Road', city: 'New Delhi', state: 'Delhi', pincode: '110006' },
    location: { type: 'Point', coordinates: [77.2197, 28.6304] },
    gstNumber: '07ABCDE1234F1Z5',
    panNumber: 'ABCDE1234F',
    upiId: 'sharmakirana@upi',
    timing: { openTime: '08:00', closeTime: '21:30', offDays: [] },
    deliveryRadius: 5,
    settings: { defaultTax: 5, currency: 'INR', language: 'hi', invoicePrefix: 'SK', lowStockThreshold: 10 },
    subscription: { plan: 'pro', expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000), isActive: true },
    isActive: true
  });
  owner.shop = shop._id;
  await owner.save();

  const staff = await User.create({
    name: 'Priya Verma',
    phone: '9876500003',
    password: PASSWORD,
    role: 'staff',
    permissions: ['billing', 'inventory', 'customers', 'products'],
    shop: shop._id
  });

  const supplier = await Supplier.create({
    shop: shop._id,
    name: 'FreshMart Distributors',
    phone: '9876500090',
    email: 'supply@example.com',
    address: 'Azadpur Mandi, New Delhi',
    gstNumber: '07FGHIJ5678K1Z2',
    totalOutstanding: 3200,
    isActive: true
  });
  const supplierUser = await User.create({
    name: 'Amit Supplier',
    phone: '9876500004',
    password: PASSWORD,
    role: 'staff',
    permissions: ['inventory', 'products'],
    shop: shop._id,
    supplierProfile: supplier._id
  });

  const customerUser = await User.create({
    name: 'Sunita Gupta',
    phone: '9876500005',
    password: PASSWORD,
    role: 'customer',
    location: { type: 'Point', coordinates: [77.2185, 28.6310] },
    address: { street: '18 Bazaar Lane', city: 'New Delhi', state: 'Delhi', pincode: '110006' }
  });

  const stapleCategory = await Category.create({ shop: shop._id, name: 'Staples', nameHi: 'अनाज और दालें', sortOrder: 1 });
  const dairyCategory = await Category.create({ shop: shop._id, name: 'Dairy', nameHi: 'डेयरी', sortOrder: 2 });
  const snacksCategory = await Category.create({ shop: shop._id, name: 'Snacks', nameHi: 'नाश्ता', sortOrder: 3 });

  const products = await Product.insertMany([
    { shop: shop._id, name: 'Aashirvaad Atta', nameHi: 'आशीर्वाद आटा', subProductNames: ['Wheat Flour', 'गेहूं का आटा'], category: stapleCategory._id, barcode: '890123456701', sku: 'ATTA-5KG', purchasePrice: 210, sellingPrice: 245, mrp: 260, stock: 34, minStockAlert: 8, unit: 'pack', supplier: supplier._id, tax: 0 },
    { shop: shop._id, name: 'Tata Salt', nameHi: 'टाटा नमक', subProductNames: ['Iodised Salt', 'आयोडाइज़्ड नमक'], category: stapleCategory._id, barcode: '890123456702', sku: 'SALT-1KG', purchasePrice: 20, sellingPrice: 28, mrp: 30, stock: 56, minStockAlert: 12, unit: 'pack', supplier: supplier._id, tax: 0 },
    { shop: shop._id, name: 'Amul Gold Milk', nameHi: 'अमूल गोल्ड दूध', subProductNames: ['Full Cream Milk', 'फुल क्रीम दूध'], category: dairyCategory._id, barcode: '890123456703', sku: 'MILK-1L', purchasePrice: 58, sellingPrice: 66, mrp: 66, stock: 18, minStockAlert: 10, unit: 'pack', supplier: supplier._id, tax: 0, expiryDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000) },
    { shop: shop._id, name: 'Amul Butter', nameHi: 'अमूल मक्खन', subProductNames: ['Salted Butter', 'नमकीन मक्खन'], category: dairyCategory._id, barcode: '890123456704', sku: 'BUTTER-500', purchasePrice: 235, sellingPrice: 285, mrp: 300, stock: 9, minStockAlert: 10, unit: 'pack', supplier: supplier._id, tax: 5 },
    { shop: shop._id, name: 'Parle-G Biscuits', nameHi: 'पारले-जी बिस्किट', subProductNames: ['Glucose Biscuits', 'ग्लूकोज़ बिस्किट'], category: snacksCategory._id, barcode: '890123456705', sku: 'PARLE-100', purchasePrice: 9, sellingPrice: 12, mrp: 12, stock: 120, minStockAlert: 20, unit: 'pack', supplier: supplier._id, tax: 5 },
    { shop: shop._id, name: 'Maggi 2-Minute Noodles', nameHi: 'मैगी 2-मिनट नूडल्स', subProductNames: ['Instant Noodles', 'इंस्टेंट नूडल्स'], category: snacksCategory._id, barcode: '890123456706', sku: 'MAGGI-70', purchasePrice: 12, sellingPrice: 16, mrp: 16, stock: 72, minStockAlert: 15, unit: 'pack', supplier: supplier._id, tax: 5 }
  ]);

  const customerOne = await Customer.create({ shop: shop._id, name: 'Sunita Gupta', phone: '9876500005', address: '18 Bazaar Lane, New Delhi', creditLimit: 5000, totalCredit: 420, loyaltyPoints: 240, totalPurchases: 2480 });
  const customerTwo = await Customer.create({ shop: shop._id, name: 'Mohammad Irfan', phone: '9876500018', address: '22 Jama Masjid Road', creditLimit: 3000, totalCredit: 0, loyaltyPoints: 90, totalPurchases: 1250 });
  const customerThree = await Customer.create({ shop: shop._id, name: 'Anita Yadav', phone: '9876500021', address: '5 Lajpat Nagar', creditLimit: 4000, totalCredit: 780, loyaltyPoints: 310, totalPurchases: 3650 });

  await Bill.create(
    { shop: shop._id, customer: customerOne._id, customerName: customerOne.name, customerPhone: customerOne.phone, items: [{ product: products[0]._id, name: 'Aashirvaad Atta', quantity: 1, unit: 'pack', price: 245, mrp: 260, discount: 0, tax: 0, total: 245 }, { product: products[2]._id, name: 'Amul Gold Milk', quantity: 2, unit: 'pack', price: 66, mrp: 66, discount: 0, tax: 0, total: 132 }], subtotal: 377, taxAmount: 0, totalAmount: 377, paidAmount: 377, dueAmount: 0, paymentMethod: 'upi', status: 'completed', createdBy: staff._id }
  );
  await Bill.create(
    { shop: shop._id, customer: customerOne._id, customerName: customerOne.name, customerPhone: customerOne.phone, items: [{ product: products[3]._id, name: 'Amul Butter', quantity: 1, unit: 'pack', price: 285, mrp: 300, discount: 0, tax: 5, total: 299.25 }], subtotal: 285, taxAmount: 14.25, totalAmount: 299.25, paidAmount: 0, dueAmount: 299.25, paymentMethod: 'credit', status: 'completed', isCredit: true, createdBy: owner._id }
  );
  await Bill.create(
    { shop: shop._id, customer: customerThree._id, customerName: customerThree.name, customerPhone: customerThree.phone, items: [{ product: products[4]._id, name: 'Parle-G Biscuits', quantity: 10, unit: 'pack', price: 12, mrp: 12, discount: 0, tax: 5, total: 126 }, { product: products[5]._id, name: 'Maggi 2-Minute Noodles', quantity: 5, unit: 'pack', price: 16, mrp: 16, discount: 0, tax: 5, total: 84 }], subtotal: 200, taxAmount: 10, totalAmount: 210, paidAmount: 210, dueAmount: 0, paymentMethod: 'cash', status: 'completed', createdBy: staff._id }
  );

  await Requirement.create([
    { user: customerUser._id, shop: shop._id, items: [{ name: 'Aashirvaad Atta', quantity: '1 pack', notes: '5 kg pack' }, { name: 'Amul Gold Milk', quantity: '2 packs', notes: 'Fresh delivery preferred' }], status: 'pending', userNote: 'Please confirm availability' },
    { user: customerUser._id, shop: shop._id, items: [{ name: 'Tata Salt', quantity: '2 kg' }], status: 'completed', userNote: 'Already collected', shopNote: 'Ready and collected' }
  ]);

  await InventoryLog.insertMany(products.map((product) => ({
    shop: shop._id,
    product: product._id,
    type: 'purchase',
    previousStock: 0,
    quantityChanged: product.stock,
    newStock: product.stock,
    reason: 'Opening demo stock',
    supplier: supplier._id,
    purchasePrice: product.purchasePrice,
    createdBy: supplierUser._id
  })));

  await Payment.create({
    shop: shop._id,
    customer: customerThree._id,
    type: 'received',
    amount: 500,
    method: 'upi',
    reference: 'DEMO-UPI-1001',
    isPartial: true,
    notes: 'Demo credit payment',
    createdBy: owner._id
  });

  console.log('\nDemo accounts created (password: demo123456)');
  console.log('Admin:        9876500001');
  console.log('Shop owner:   9876500002');
  console.log('Staff:        9876500003');
  console.log('Supplier:     9876500004');
  console.log('Customer:     9876500005');
  console.log('Shop: Sharma Kirana & General Store');
} finally {
  await mongoose.disconnect();
}
