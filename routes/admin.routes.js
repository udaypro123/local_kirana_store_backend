import express from 'express';
import { protect, authorize } from '../middleware/auth.middleware.js';
import {
  getAdminStats,
  listBusinessOwners,
  getBusinessOwner,
  listUsers,
  getUserDetails,
  setUserBlocked,
  toggleBlockOwner,
  deleteBusinessOwner,
  getActivities
} from '../controllers/admin.controller.js';
import { setUserBlockedValidation } from '../validators/admin.validator.js';

const router = express.Router();

router.use(protect, authorize('admin'));

router.get('/stats', getAdminStats);
router.get('/users', listUsers);
router.get('/users/:id', getUserDetails);
router.patch('/users/:id/block', setUserBlockedValidation, setUserBlocked);
router.get('/business-owners', listBusinessOwners);
router.get('/business-owners/:id', getBusinessOwner);
router.put('/business-owners/:id/block', toggleBlockOwner);
router.delete('/business-owners/:id', deleteBusinessOwner);
router.get('/activities', getActivities);

export default router;
