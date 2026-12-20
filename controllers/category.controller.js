import Category from '../models/Category.models.js';
import asyncHandler from '../utils/asyncHandler.js';
import * as categoryDbc from '../dbc/category.dbc.js';

export const ensureDefaultCategories = asyncHandler(async (req, res) => {
  const data = await categoryDbc.ensureDefaultCategories(req.user.shop);
  return res.json({ success: true, data });
});

// @desc    Get all categories
// @route   GET /api/categories
export const getCategories = async (req, res) => {
  try {
    const categories = await Category.find({ shop: req.user.shop, parent: null, isActive: true })
      .sort('sortOrder name');
    const subcategories = await Category.find({
      shop: req.user.shop,
      parent: { $in: categories.map((category) => category._id) },
      isActive: true
    }).sort('sortOrder name');
    const subcategoriesByParent = new Map();
    for (const subcategory of subcategories) {
      const parentId = subcategory.parent.toString();
      const children = subcategoriesByParent.get(parentId) || [];
      children.push(subcategory);
      subcategoriesByParent.set(parentId, children);
    }
    const categoriesWithSubs = categories.map((category) => ({
      ...category.toObject(),
      subcategories: subcategoriesByParent.get(category._id.toString()) || []
    }));

    res.json({ success: true, data: categoriesWithSubs });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Create category
// @route   POST /api/categories
export const createCategory = async (req, res) => {
  try {
    req.body.shop = req.user.shop;
    const category = await Category.create(req.body);
    res.status(201).json({ success: true, message: 'Category created', data: category });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update category
// @route   PUT /api/categories/:id
export const updateCategory = async (req, res) => {
  try {
    const category = await Category.findOneAndUpdate(
      { _id: req.params.id, shop: req.user.shop },
      req.body,
      { new: true, runValidators: true }
    );
    if (!category) {
      return res.status(404).json({ success: false, message: 'Category not found' });
    }
    res.json({ success: true, message: 'Category updated', data: category });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Delete category
// @route   DELETE /api/categories/:id
export const deleteCategory = async (req, res) => {
  try {
    await Category.findOneAndDelete({ _id: req.params.id, shop: req.user.shop });
    // Also delete subcategories
    await Category.deleteMany({ parent: req.params.id, shop: req.user.shop });
    res.json({ success: true, message: 'Category deleted' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
