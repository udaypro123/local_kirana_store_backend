import Category from '../models/Category.models.js';
import httpError from '../utils/httpError.js';

const DEFAULT_CATEGORIES = [
  ['Rice & Rice Products', 'चावल और चावल उत्पाद'],
  ['Wheat Flour & Grains', 'आटा और अनाज'],
  ['Pulses & Lentils', 'दालें'],
  ['Spices & Masalas', 'मसाले'],
  ['Cooking Oils', 'खाना पकाने का तेल'],
  ['Ghee & Butter', 'घी और मक्खन'],
  ['Sugar & Sweeteners', 'चीनी और मिठास'],
  ['Salt', 'नमक'],
  ['Tea & Coffee', 'चाय और कॉफी'],
  ['Milk & Dairy', 'दूध और डेयरी'],
  ['Bread & Bakery', 'ब्रेड और बेकरी'],
  ['Biscuits & Cookies', 'बिस्कुट और कुकीज़'],
  ['Namkeen & Snacks', 'नमकीन और स्नैक्स'],
  ['Chips & Savoury Snacks', 'चिप्स और नमकीन स्नैक्स'],
  ['Chocolates & Candies', 'चॉकलेट और टॉफी'],
  ['Noodles & Pasta', 'नूडल्स और पास्ता'],
  ['Breakfast & Cereals', 'नाश्ता और सीरियल'],
  ['Packaged & Instant Foods', 'पैक्ड और इंस्टेंट फूड'],
  ['Pickles & Chutneys', 'अचार और चटनी'],
  ['Sauces & Condiments', 'सॉस और मसालेदार सामग्री'],
  ['Soft Drinks & Juices', 'सॉफ्ट ड्रिंक और जूस'],
  ['Bottled Water', 'बोतलबंद पानी'],
  ['Dry Fruits & Nuts', 'सूखे मेवे और मेवे'],
  ['Fresh Fruits', 'ताज़े फल'],
  ['Fresh Vegetables', 'ताज़ी सब्ज़ियाँ'],
  ['Frozen Foods', 'फ्रोजन फूड'],
  ['Canned & Preserved Foods', 'डिब्बाबंद और संरक्षित खाद्य'],
  ['Cleaning Supplies', 'सफाई का सामान'],
  ['Laundry & Detergents', 'कपड़े धोने का सामान'],
  ['Dishwashing Supplies', 'बर्तन धोने का सामान'],
  ['Personal Care', 'पर्सनल केयर'],
  ['Hair Care', 'बालों की देखभाल'],
  ['Skin Care & Cosmetics', 'त्वचा की देखभाल और कॉस्मेटिक्स'],
  ['Oral Care', 'दाँतों की देखभाल'],
  ['Bath & Body', 'नहाने और शरीर की देखभाल'],
  ['Baby Care', 'शिशु देखभाल'],
  ['Health & Wellness', 'स्वास्थ्य और वेलनेस'],
  ['Medicines & First Aid', 'दवाइयाँ और प्राथमिक उपचार'],
  ['Pooja & Religious Items', 'पूजा का सामान'],
  ['Stationery & School Supplies', 'स्टेशनरी और स्कूल का सामान'],
  ['Kitchen Essentials', 'रसोई का सामान'],
  ['Household & Storage', 'घरेलू सामान और स्टोरेज'],
  ['Plasticware & Disposable Items', 'प्लास्टिक और डिस्पोज़ेबल सामान'],
  ['Home & Pest Control', 'घर और कीट नियंत्रण'],
  ['Pet Food & Supplies', 'पालतू जानवरों का सामान'],
  ['Ice Cream & Desserts', 'आइसक्रीम और मिठाई'],
  ['Ready-to-Eat Foods', 'रेडी-टू-ईट फूड'],
  ['Baking Supplies', 'बेकिंग का सामान'],
  ['Spreads & Jams', 'स्प्रेड और जैम'],
  ['Food Additives & Essences', 'खाद्य सामग्री और एसेंस'],
  ['Other Grocery', 'अन्य किराना सामान']
];

const ensureDefaultCategories = async (shopId) => {
  if (!shopId) throw httpError(400, 'A shop is required to manage product categories');

  const names = DEFAULT_CATEGORIES.map(([name]) => name);
  const existingNames = await Category.find({
    shop: shopId,
    name: { $in: names }
  }).distinct('name');
  const existing = new Set(existingNames);
  const missing = DEFAULT_CATEGORIES.filter(([name]) => !existing.has(name));

  if (missing.length) {
    await Category.bulkWrite(missing.map(([name, nameHi], sortOrder) => ({
      updateOne: {
        filter: { shop: shopId, name },
        update: {
          $setOnInsert: {
            shop: shopId,
            name,
            nameHi,
            parent: null,
            isActive: true,
            sortOrder
          }
        },
        upsert: true
      }
    })), { ordered: false });
  }

  const categories = await Category.find({
    shop: shopId,
    parent: null,
    isActive: true
  }).sort('sortOrder name');
  const subcategories = await Category.find({
    shop: shopId,
    parent: { $in: categories.map((category) => category._id) },
    isActive: true
  }).sort('sortOrder name');
  const subcategoriesByParent = new Map();

  for (const subcategory of subcategories) {
    const parentId = subcategory.parent.toString();
    const siblings = subcategoriesByParent.get(parentId) || [];
    siblings.push(subcategory);
    subcategoriesByParent.set(parentId, siblings);
  }

  return categories.map((category) => ({
    ...category.toObject(),
    subcategories: subcategoriesByParent.get(category._id.toString()) || []
  }));
};

export { ensureDefaultCategories };
