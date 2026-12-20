import * as __cjsModule0 from '../middleware/auth.middleware.js';
import * as __cjsModule1 from '../middleware/upload.middleware.js';
import * as __cjsModule2 from '../controllers/media.controller.js';
import express from 'express';

const router = express.Router();
const { protect } = __cjsModule0;
const { upload } = __cjsModule1;
const { uploadMedia, getMedia, deleteMedia } = __cjsModule2;

router.use(protect);

router.get('/', getMedia);
router.post('/upload', upload.single('file'), uploadMedia);
router.delete('/:id', deleteMedia);

export default router;
