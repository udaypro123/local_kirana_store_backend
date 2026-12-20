import * as __cjsModule0 from '../middleware/auth.middleware.js';
import * as __cjsModule1 from '../controllers/businessCategory.controller.js';
import express from 'express';

const router = express.Router();
const { protect, authorize } = __cjsModule0;
const {
  getCategories,
  getAllCategories,
  createCategory,
  updateCategory,
  deleteCategory,
  seedCategories
} = __cjsModule1;

// Public
router.get('/', getCategories);
router.post('/seed', seedCategories);

// Admin only
router.get('/all', protect, authorize('admin'), getAllCategories);
router.post('/', protect, authorize('admin'), createCategory);
router.put('/:id', protect, authorize('admin'), updateCategory);
router.delete('/:id', protect, authorize('admin'), deleteCategory);

export default router;
