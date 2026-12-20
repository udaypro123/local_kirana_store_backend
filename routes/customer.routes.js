import * as __cjsModule0 from '../middleware/auth.middleware.js';
import * as __cjsModule1 from '../controllers/customer.controller.js';
import express from 'express';

const router = express.Router();
const { protect, checkPermission } = __cjsModule0;
const {
  getCustomers, getCustomer, createCustomer, updateCustomer,
  deleteCustomer, getPurchaseHistory, getCreditHistory
} = __cjsModule1;

router.use(protect);

router.get('/', checkPermission('customers'), getCustomers);
router.get('/:id', checkPermission('customers'), getCustomer);
router.post('/', checkPermission('customers'), createCustomer);
router.put('/:id', checkPermission('customers'), updateCustomer);
router.delete('/:id', checkPermission('customers'), deleteCustomer);
router.get('/:id/purchases', checkPermission('customers'), getPurchaseHistory);
router.get('/:id/credits', checkPermission('customers'), getCreditHistory);

export default router;
