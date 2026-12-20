import express from 'express';
import { protect, authorize } from '../middleware/auth.middleware.js';
import {
  createRequirement,
  getMyRequirements,
  cancelRequirement,
  getShopRequirements,
  updateRequirementStatus,
  getShopCustomers,
  setShopCustomerBlocked
} from '../controllers/requirement.controller.js';
import { setShopCustomerBlockedValidation } from '../validators/requirement.validator.js';

const router = express.Router();

router.use(protect);

// Customer routes
router.post('/', authorize('customer'), createRequirement);
router.get('/my', authorize('customer'), getMyRequirements);
router.put('/:id/cancel', authorize('customer'), cancelRequirement);

// Shop Owner routes
router.get('/shop/users', authorize('shopOwner'), getShopCustomers);
router.patch('/shop/users/:userId/block', authorize('shopOwner'), setShopCustomerBlockedValidation, setShopCustomerBlocked);
router.get('/shop', authorize('shopOwner', 'admin'), getShopRequirements);
router.put('/:id/status', authorize('shopOwner', 'admin'), updateRequirementStatus);

export default router;
