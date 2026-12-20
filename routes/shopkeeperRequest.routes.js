import express from 'express';
import { protect, authorize } from '../middleware/auth.middleware.js';
import {
  createRequest,
  listRequests,
  updateStatus
} from '../controllers/shopkeeperRequest.controller.js';
import {
  createRequestValidation,
  updateRequestStatusValidation
} from '../validators/shopkeeperRequest.validator.js';

const router = express.Router();

router.post('/', createRequestValidation, createRequest);

router.get('/', protect, authorize('admin'), listRequests);

router.patch('/:id/status', protect, authorize('admin'), updateRequestStatusValidation, updateStatus);

export default router;
