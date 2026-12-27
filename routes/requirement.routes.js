import express from 'express';
import { protect, authorize } from '../middleware/auth.middleware.js';
import {
  createRequirement,
  getMyRequirements,
  cancelRequirement,
  deleteCancelledRequirement,
  getShopRequirements,
  updateRequirementStatus,
  getShopCustomers,
  setShopCustomerBlocked
} from '../controllers/requirement.controller.js';
import { setShopCustomerBlockedValidation } from '../validators/requirement.validator.js';
import multer from 'multer';
import {
  uploadRequirement,
  createVoiceRequirement,
  answerRequirementQuestion
} from '../controllers/requirement.controller.js';

const router = express.Router();
const requirementUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: Number.parseInt(process.env.MAX_FILE_SIZE, 10) || 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = [
      'text/plain',
      'text/csv',
      'application/json',
      'image/jpeg',
      'image/png',
      'image/webp'
    ];
    cb(allowed.includes(file.mimetype) ? null : new Error('Upload TXT, CSV, JPG, PNG, or WebP'), allowed.includes(file.mimetype));
  }
});

router.use(protect);

// Customer routes
router.post('/', authorize('customer'), createRequirement);
router.post('/ai-query', authorize('customer'), answerRequirementQuestion);
router.post('/upload', authorize('customer'), requirementUpload.single('file'), uploadRequirement);
router.post('/voice', authorize('customer'), createVoiceRequirement);
router.get('/my', authorize('customer'), getMyRequirements);
router.put('/:id/cancel', authorize('customer'), cancelRequirement);
router.delete('/:id/cancelled', authorize('customer', 'shopOwner', 'admin'), deleteCancelledRequirement);

// Shop Owner routes
router.get('/shop/users', authorize('shopOwner'), getShopCustomers);
router.patch('/shop/users/:userId/block', authorize('shopOwner'), setShopCustomerBlockedValidation, setShopCustomerBlocked);
router.get('/shop', authorize('shopOwner', 'admin'), getShopRequirements);
router.put('/:id/status', authorize('shopOwner', 'admin'), updateRequirementStatus);

export default router;
