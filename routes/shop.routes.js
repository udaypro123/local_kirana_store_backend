import express from 'express';
import { protect, authorize } from '../middleware/auth.middleware.js';
import { getShop, updateShop, updateShopLocation, updateSettings } from '../controllers/shop.controller.js';
import { updateShopLocationValidation } from '../validators/shop.validator.js';

const router = express.Router();

router.use(protect);

router.get('/', getShop);
router.post('/location', authorize('shopOwner'), updateShopLocationValidation, updateShopLocation);
router.put('/', authorize('admin', 'shopOwner'), updateShop);
router.put('/settings', authorize('admin', 'shopOwner'), updateSettings);

export default router;
