import * as __cjsModule0 from '../middleware/auth.middleware.js';
import * as __cjsModule1 from '../controllers/supplier.controller.js';
import express from 'express';

const router = express.Router();
const { protect, checkPermission } = __cjsModule0;
const {
  getSuppliers, createSupplier, updateSupplier, deleteSupplier, getSupplierPayments
} = __cjsModule1;

router.use(protect);

router.get('/', checkPermission('inventory'), getSuppliers);
router.post('/', checkPermission('inventory'), createSupplier);
router.put('/:id', checkPermission('inventory'), updateSupplier);
router.delete('/:id', checkPermission('inventory'), deleteSupplier);
router.get('/:id/payments', checkPermission('inventory'), getSupplierPayments);

export default router;
