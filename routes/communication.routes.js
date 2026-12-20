import express from 'express';
import { protect, authorize } from '../middleware/auth.middleware.js';
import { getThreads, getMessages, sendMessage } from '../controllers/communication.controller.js';
import { sendMessageValidation } from '../validators/communication.validator.js';

const router = express.Router();

router.use(protect, authorize('customer', 'shopOwner'));
router.get('/threads', getThreads);
router.get('/threads/:requirementId/messages', getMessages);
router.post('/threads/:requirementId/messages', sendMessageValidation, sendMessage);

export default router;
