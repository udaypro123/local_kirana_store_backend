import * as __cjsModule0 from '../utils/cloudinary.js';
import * as __cjsModule1 from '../middleware/upload.middleware.js';
import path from 'node:path';
import sharp from 'sharp';
import Media from '../models/Media.models.js';
import httpError from '../utils/httpError.js';

const { deleteAsset, uploadBuffer } = __cjsModule0;
const { getMediaFolder } = __cjsModule1;

const VALID_CATEGORIES = new Set(['product', 'shop_banner', 'shop_logo', 'shop_video', 'general']);

const getMediaScope = (user) => {
  if (user.role === 'admin') return {};
  if (user.shop) return { shop: user.shop };
  return { uploadedBy: user._id };
};

const uploadMedia = async (user, file, requestedCategory) => {
  if (!file) throw httpError(400, 'No file uploaded');

  const category = requestedCategory || 'general';
  if (!VALID_CATEGORIES.has(category)) throw httpError(400, 'Invalid media category');

  const isVideo = file.mimetype.startsWith('video/');
  let buffer = file.buffer;
  let mimeType = file.mimetype;

  if (!isVideo) {
    const image = sharp(file.buffer, { failOn: 'error' });
    try {
      await image.metadata();
      buffer = await image
        .rotate()
        .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 82, mozjpeg: true })
        .toBuffer();
    } catch (error) {
      error.statusCode = 400;
      error.message = 'Uploaded image is invalid or unsupported';
      throw error;
    }
    mimeType = 'image/jpeg';
  }

  const uploaded = await uploadBuffer(buffer, {
    folder: `storehub/${getMediaFolder(category)}`,
    resourceType: isVideo ? 'video' : 'image'
  });

  try {
    return await Media.create({
      shop: user.shop || null,
      type: isVideo ? 'video' : 'image',
      category,
      url: uploaded.secure_url,
      cloudinaryPublicId: uploaded.public_id,
      cloudinaryResourceType: uploaded.resource_type,
      filename: path.basename(uploaded.public_id),
      originalName: file.originalname.slice(0, 255),
      size: file.size,
      mimeType,
      uploadedBy: user._id
    });
  } catch (error) {
    try {
      await deleteAsset(uploaded.public_id, uploaded.resource_type);
    } catch (cleanupError) {
      console.error('Failed to clean up Cloudinary upload after database error:', cleanupError);
    }
    throw error;
  }
};

const listMedia = async (user, filters) => {
  const query = getMediaScope(user);
  if (filters.category) query.category = filters.category;
  if (filters.type) query.type = filters.type;
  return Media.find(query).sort({ createdAt: -1 }).limit(200);
};

const deleteMedia = async (user, mediaId) => {
  const media = await Media.findOne({
    _id: mediaId,
    ...getMediaScope(user)
  });
  if (!media) throw httpError(404, 'Media not found');

  if (media.cloudinaryPublicId) {
    await deleteAsset(media.cloudinaryPublicId, media.cloudinaryResourceType);
  }

  await media.deleteOne();
};

export { deleteMedia, listMedia, uploadMedia };
