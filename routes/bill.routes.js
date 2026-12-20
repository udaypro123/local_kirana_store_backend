import * as __cjsModule0 from '../middleware/auth.middleware.js';
import * as __cjsModule1 from '../controllers/bill.controller.js';
import express from 'express';

const router = express.Router();
const { protect, checkPermission } = __cjsModule0;
const {
  getBills, getBill, createBill, cancelBill, refundBill
} = __cjsModule1;

router.use(protect);

router.get('/', checkPermission('billing'), getBills);
router.get('/:id', checkPermission('billing'), getBill);
router.post('/', checkPermission('billing'), createBill);
router.put('/:id/cancel', checkPermission('billing'), cancelBill);
router.put('/:id/refund', checkPermission('billing'), refundBill);

export default router;
