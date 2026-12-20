import * as __cjsModule0 from '../middleware/auth.middleware.js';
import * as __cjsModule1 from '../controllers/inventory.controller.js';
import express from 'express';

const router = express.Router();
const { protect, checkPermission } = __cjsModule0;
const {
  getInventoryOverview, addStock, reduceStock, adjustStock, getInventoryHistory
} = __cjsModule1;

router.use(protect);

router.get('/', checkPermission('inventory'), getInventoryOverview);
router.get('/history', checkPermission('inventory'), getInventoryHistory);
router.post('/add', checkPermission('inventory'), addStock);
router.post('/reduce', checkPermission('inventory'), reduceStock);
router.post('/adjust', checkPermission('inventory'), adjustStock);

export default router;
