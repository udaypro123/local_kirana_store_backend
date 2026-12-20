import express from 'express';
import { protect, authorize } from '../middleware/auth.middleware.js';
import {
  getAllShops,
  getShopsByCategory,
  getShopDetails,
  getShopProducts
} from '../controllers/appointment.controller.js';
import { nearbyDistanceValidation } from '../validators/appointment.validator.js';

const router = express.Router();

// Customer routes
router.get('/shops', protect, authorize('customer', 'shopOwner'), nearbyDistanceValidation, getAllShops);
router.get('/shops/:categorySlug', protect, authorize('customer', 'shopOwner'), nearbyDistanceValidation, getShopsByCategory);
router.get('/shop/:shopId', getShopDetails);
router.get('/shop/:shopId/products', getShopProducts);

export default router;
