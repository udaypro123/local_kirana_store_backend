import { v2 as cloudinary } from 'cloudinary';
import * as __cjsModule1 from 'node:stream';

const { Readable } = __cjsModule1;

const ensureConfigured = () => {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();

  if (!cloudName || !apiKey || !apiSecret) {
    const error = new Error('Cloudinary upload is not configured');
    error.statusCode = 503;
    error.code = 'CLOUDINARY_NOT_CONFIGURED';
    throw error;
  }

  cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret, secure: true });
};

const uploadBuffer = (buffer, options = {}) => {
  ensureConfigured();
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream({
      folder: options.folder || 'storehub/general',
      public_id: options.publicId,
      resource_type: options.resourceType || 'auto',
      overwrite: options.overwrite ?? false,
      unique_filename: options.publicId ? false : true,
      use_filename: false
    }, (error, result) => {
      if (error) {
        reject(error);
        return;
      }
      if (!result?.secure_url || !result?.public_id) {
        reject(new Error('Cloudinary returned an incomplete upload response'));
        return;
      }
      resolve(result);
    });

    Readable.from([buffer]).pipe(stream);
  });
};

const deleteAsset = async (publicId, resourceType = 'image') => {
  ensureConfigured();
  const result = await cloudinary.uploader.destroy(publicId, { resource_type: resourceType });
  if (result.result !== 'ok' && result.result !== 'not found') {
    throw new Error('Cloudinary failed to delete the uploaded file');
  }
};

export { cloudinary, deleteAsset, ensureConfigured, uploadBuffer };
