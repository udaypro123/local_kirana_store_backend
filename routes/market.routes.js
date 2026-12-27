import express from 'express';
import { protect, authorize } from '../middleware/auth.middleware.js';
import {
  getSuppliersForCustomers,
  getProductsForCustomers,
  getAllShopsForCustomers,
  selectCustomerShop,
  getSelectedCustomerShop,
  placeOrder,
  getMyOrders,
  getSupplierOrders,
  updateOrderStatus
} from '../controllers/market.controller.js';
import { placeOrderValidation, updateOrderStatusValidation } from '../validators/market.validator.js';

const router = express.Router();

router.use(protect);

router.get('/suppliers', getSuppliersForCustomers);
router.get('/products', getProductsForCustomers);
router.get('/shops', authorize('customer'), getAllShopsForCustomers);
router.post('/shop/select', selectCustomerShop);
router.get('/shop/selected', getSelectedCustomerShop);
router.post('/orders', placeOrderValidation, placeOrder);
router.get('/orders/my', getMyOrders);
router.get('/orders/supplier', authorize('staff', 'admin'), getSupplierOrders);
router.patch('/orders/:id/status', updateOrderStatusValidation, updateOrderStatus);

export default router;
