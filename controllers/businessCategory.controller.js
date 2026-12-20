import BusinessCategory from '../models/BusinessCategory.models.js';

// @desc    Get all active business categories
// @route   GET /api/business-categories
export const getCategories = async (req, res) => {
  try {
    const categories = await BusinessCategory.find({ isActive: true })
      .sort({ sortOrder: 1, name: 1 });
    res.json({ success: true, data: categories });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get all categories (admin)
// @route   GET /api/business-categories/all
export const getAllCategories = async (req, res) => {
  try {
    const categories = await BusinessCategory.find()
      .sort({ sortOrder: 1, name: 1 });
    res.json({ success: true, data: categories });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Create business category (admin)
// @route   POST /api/business-categories
export const createCategory = async (req, res) => {
  try {
    const { name, nameHi, icon, description, descriptionHi, hasAppointment, sortOrder } = req.body;

    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

    const existing = await BusinessCategory.findOne({ slug });
    if (existing) {
      return res.status(400).json({ success: false, message: 'Category with this name already exists' });
    }

    const category = await BusinessCategory.create({
      name,
      nameHi,
      slug,
      icon,
      description,
      descriptionHi,
      hasAppointment,
      sortOrder: sortOrder || 0,
      createdBy: req.user._id
    });

    res.status(201).json({ success: true, data: category, message: 'Category created successfully' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update business category (admin)
// @route   PUT /api/business-categories/:id
export const updateCategory = async (req, res) => {
  try {
    const { name, nameHi, icon, description, descriptionHi, hasAppointment, isActive, sortOrder } = req.body;

    const category = await BusinessCategory.findById(req.params.id);
    if (!category) {
      return res.status(404).json({ success: false, message: 'Category not found' });
    }

    if (name) {
      category.name = name;
      category.slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    }
    if (nameHi !== undefined) category.nameHi = nameHi;
    if (icon) category.icon = icon;
    if (description !== undefined) category.description = description;
    if (descriptionHi !== undefined) category.descriptionHi = descriptionHi;
    if (hasAppointment !== undefined) category.hasAppointment = hasAppointment;
    if (isActive !== undefined) category.isActive = isActive;
    if (sortOrder !== undefined) category.sortOrder = sortOrder;

    await category.save();
    res.json({ success: true, data: category, message: 'Category updated successfully' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Delete business category (admin)
// @route   DELETE /api/business-categories/:id
export const deleteCategory = async (req, res) => {
  try {
    const category = await BusinessCategory.findById(req.params.id);
    if (!category) {
      return res.status(404).json({ success: false, message: 'Category not found' });
    }

    await category.deleteOne();
    res.json({ success: true, message: 'Category deleted successfully' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Seed default categories
// @route   POST /api/business-categories/seed
export const seedCategories = async (req, res) => {
  try {
    const count = await BusinessCategory.countDocuments();
    if (count > 0) {
      return res.json({ success: true, message: 'Categories already exist', data: await BusinessCategory.find() });
    }

    const defaults = [
      { name: 'Kirana Store', nameHi: 'किराना स्टोर', slug: 'kirana-store', icon: 'ShoppingCart', description: 'Grocery & daily essentials store', descriptionHi: 'किराना और रोज़मर्रा की ज़रूरतों की दुकान', sortOrder: 1 },
      { name: 'Barber Shop', nameHi: 'नाई की दुकान', slug: 'barber-shop', icon: 'Scissors', description: 'Hair cutting & grooming salon', descriptionHi: 'बाल काटने और सजने की दुकान', hasAppointment: true, sortOrder: 2 },
      { name: 'Medical Store', nameHi: 'मेडिकल स्टोर', slug: 'medical-store', icon: 'Heart', description: 'Pharmacy & medical supplies', descriptionHi: 'दवाई और चिकित्सा सामग्री की दुकान', sortOrder: 3 },
      { name: 'Electronics', nameHi: 'इलेक्ट्रॉनिक्स', slug: 'electronics', icon: 'Smartphone', description: 'Mobile, electronics & repair shop', descriptionHi: 'मोबाइल, इलेक्ट्रॉनिक्स और रिपेयर की दुकान', sortOrder: 4 },
      { name: 'Clothing Store', nameHi: 'कपड़े की दुकान', slug: 'clothing-store', icon: 'Shirt', description: 'Garments & fashion wear', descriptionHi: 'कपड़े और फैशन की दुकान', sortOrder: 5 },
      { name: 'Restaurant', nameHi: 'रेस्तरां', slug: 'restaurant', icon: 'UtensilsCrossed', description: 'Food & restaurant', descriptionHi: 'खाने-पीने का रेस्तरां', sortOrder: 6 },
      { name: 'Other', nameHi: 'अन्य', slug: 'other', icon: 'Store', description: 'Other type of business', descriptionHi: 'अन्य प्रकार का व्यवसाय', sortOrder: 99 }
    ];

    const categories = await BusinessCategory.insertMany(defaults);
    res.status(201).json({ success: true, data: categories, message: 'Default categories seeded' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
