import * as __cjsModule0 from '../middleware/auth.middleware.js';
import * as __cjsModule1 from '../controllers/product.controller.js';
import express from 'express';

const router = express.Router();
const { protect, checkPermission } = __cjsModule0;
const {
  getProducts, getProduct, createProduct, updateProduct,
  deleteProduct, bulkUpload, bulkPriceUpdate, getByBarcode
} = __cjsModule1;

router.use(protect);

router.get('/', checkPermission('products'), getProducts);
router.get('/barcode/:code', checkPermission('products'), getByBarcode);
router.get('/:id', checkPermission('products'), getProduct);
router.post('/', checkPermission('products'), createProduct);
router.post('/bulk', checkPermission('products'), bulkUpload);
router.put('/bulk-price', checkPermission('products'), bulkPriceUpdate);
router.put('/:id', checkPermission('products'), updateProduct);
router.delete('/:id', checkPermission('products'), deleteProduct);

export default router;
