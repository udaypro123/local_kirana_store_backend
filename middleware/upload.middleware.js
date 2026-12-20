import multer from 'multer';

const allowedMimeTypes = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'video/mp4',
  'video/quicktime',
  'video/x-msvideo',
  'video/webm'
]);

const fileFilter = (req, file, cb) => {
  if (allowedMimeTypes.has(file.mimetype)) {
    cb(null, true);
    return;
  }
  const error = new Error('Only JPEG, PNG, WebP, GIF, MP4, MOV, AVI and WebM files are allowed');
  error.statusCode = 400;
  cb(error);
};

const upload = multer({
  storage: multer.memoryStorage(),
  fileFilter,
  limits: {
    fileSize: Number.parseInt(process.env.MAX_FILE_SIZE, 10) || 5 * 1024 * 1024
  }
});

const getMediaFolder = (category) => {
  if (category === 'product') return 'products';
  if (['shop_banner', 'shop_logo', 'shop_video'].includes(category)) return 'shop';
  return 'general';
};

export { upload, getMediaFolder };
