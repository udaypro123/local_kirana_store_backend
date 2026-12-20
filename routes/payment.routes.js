import express from 'express';
import { protect, checkPermission } from '../middleware/auth.middleware.js';
import {
  getPayments,
  recordCreditPayment,
  getCreditOverview,
  recordSupplierPayment
} from '../controllers/payment.controller.js';
import {
  recordCreditPaymentValidation,
  recordSupplierPaymentValidation
} from '../validators/payment.validator.js';

const router = express.Router();

router.use(protect);

router.get('/', getPayments);
router.get('/credit-overview', getCreditOverview);
router.post('/credit', checkPermission('billing'), recordCreditPaymentValidation, recordCreditPayment);
router.post('/supplier', checkPermission('inventory'), recordSupplierPaymentValidation, recordSupplierPayment);

export default router;
