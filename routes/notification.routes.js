import * as __cjsModule0 from '../middleware/auth.middleware.js';
import * as __cjsModule1 from '../controllers/notification.controller.js';
import express from 'express';

const router = express.Router();
const { protect } = __cjsModule0;
const {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead
} = __cjsModule1;

router.use(protect);
router.get('/', getNotifications);
router.patch('/read-all', markAllNotificationsRead);
router.patch('/:id/read', markNotificationRead);

export default router;
