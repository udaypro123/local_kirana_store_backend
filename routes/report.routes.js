import * as __cjsModule0 from '../middleware/auth.middleware.js';
import * as __cjsModule1 from '../controllers/report.controller.js';
import express from 'express';

const router = express.Router();
const { protect, checkPermission } = __cjsModule0;
const {
  getDashboard, getSalesReport, getCategorySales, getPaymentReport
} = __cjsModule1;

router.use(protect);

router.get('/dashboard', getDashboard);
router.get('/sales', checkPermission('reports'), getSalesReport);
router.get('/category-sales', checkPermission('reports'), getCategorySales);
router.get('/payments', checkPermission('reports'), getPaymentReport);

export default router;
