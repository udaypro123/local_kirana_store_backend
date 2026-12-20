import * as __cjsModule0 from '../middleware/auth.middleware.js';
import * as __cjsModule1 from '../controllers/category.controller.js';
import express from 'express';

const router = express.Router();
const { protect, authorize } = __cjsModule0;
const {
  getCategories, createCategory, updateCategory, deleteCategory, ensureDefaultCategories
} = __cjsModule1;

router.use(protect);

router.get('/', getCategories);
router.post('/seed-defaults', authorize('shopOwner'), ensureDefaultCategories);
router.post('/', authorize('shopOwner'), createCategory);
router.put('/:id', authorize('shopOwner'), updateCategory);
router.delete('/:id', authorize('shopOwner'), deleteCategory);

export default router;
