import 'dotenv/config';
import * as __cjsModule0 from './cloudinary.js';
import * as __cjsModule1 from './uploadPath.js';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import mongoose from 'mongoose';
import Product from '../models/Product.models.js';
import Shop from '../models/Shop.models.js';
import Media from '../models/Media.models.js';

const { ensureConfigured, uploadBuffer } = __cjsModule0;
const { getUploadRoot } = __cjsModule1;

const LEGACY_URL_PATTERN = /(?:^|\/)uploads\/(.+)$/i;

const listFiles = async (directory) => {
  let entries;
  try {
    entries = await fs.readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }

  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...await listFiles(fullPath));
    } else if (entry.isFile()) {
      files.push(fullPath);
    }
  }
  return files;
};

const normalizeRelativePath = (value) => value.split(path.sep).join('/');

const getResourceType = (filePath) => {
  const extension = path.extname(filePath).toLowerCase();
  if (['.mp4', '.mov', '.avi', '.webm'].includes(extension)) return 'video';
  if (['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif', '.heic'].includes(extension)) return 'image';
  return 'raw';
};

const replaceLegacyUrl = (url, urlMap) => {
  if (typeof url !== 'string') return url;
  const match = url.match(LEGACY_URL_PATTERN);
  if (!match) return url;

  const relativePath = decodeURIComponent(match[1].replace(/\\/g, '/'));
  const replacement = urlMap.get(relativePath);
  if (!replacement) {
    throw new Error(`No migrated Cloudinary URL found for ${url}`);
  }
  return replacement.url;
};

const migrateDocuments = async (urlMap) => {
  const productDocs = await Product.find({
    images: { $elemMatch: { $regex: LEGACY_URL_PATTERN } }
  }).select('_id images').lean();
  for (const product of productDocs) {
    const images = product.images.map((url) => replaceLegacyUrl(url, urlMap));
    await Product.updateOne({ _id: product._id }, { $set: { images } });
  }

  const shopDocs = await Shop.find({
    $or: [
      { logo: { $regex: LEGACY_URL_PATTERN } },
      { bannerImage: { $regex: LEGACY_URL_PATTERN } },
      { introVideo: { $regex: LEGACY_URL_PATTERN } }
    ]
  }).select('_id logo bannerImage introVideo').lean();
  for (const shop of shopDocs) {
    const updates = {};
    for (const field of ['logo', 'bannerImage', 'introVideo']) {
      if (shop[field]) updates[field] = replaceLegacyUrl(shop[field], urlMap);
    }
    await Shop.updateOne({ _id: shop._id }, { $set: updates });
  }

  const mediaDocs = await Media.find({ url: { $regex: LEGACY_URL_PATTERN } })
    .select('_id url type')
    .lean();
  for (const media of mediaDocs) {
    const match = media.url.match(LEGACY_URL_PATTERN);
    const relativePath = decodeURIComponent(match[1].replace(/\\/g, '/'));
    const migrated = urlMap.get(relativePath);
    if (!migrated) throw new Error(`No migrated Cloudinary URL found for ${media.url}`);
    await Media.updateOne(
      { _id: media._id },
      {
        $set: {
          url: migrated.url,
          cloudinaryPublicId: migrated.publicId,
          cloudinaryResourceType: migrated.resourceType
        }
      }
    );
  }

  return {
    products: productDocs.length,
    shops: shopDocs.length,
    media: mediaDocs.length
  };
};

const assertNoLegacyReferences = async () => {
  const [product, shop, media] = await Promise.all([
    Product.exists({ images: { $elemMatch: { $regex: LEGACY_URL_PATTERN } } }),
    Shop.exists({
      $or: [
        { logo: { $regex: LEGACY_URL_PATTERN } },
        { bannerImage: { $regex: LEGACY_URL_PATTERN } },
        { introVideo: { $regex: LEGACY_URL_PATTERN } }
      ]
    }),
    Media.exists({ url: { $regex: LEGACY_URL_PATTERN } })
  ]);

  if (product || shop || media) {
    throw new Error('Legacy upload URLs remain in MongoDB; local files were kept intact');
  }
};

const migrate = async () => {
  ensureConfigured();
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is required');
  await mongoose.connect(process.env.MONGODB_URI);

  const uploadRoot = path.resolve(getUploadRoot());
  const files = await listFiles(uploadRoot);
  const urlMap = new Map();

  for (const filePath of files) {
    const relativePath = path.relative(uploadRoot, filePath);
    const normalizedPath = normalizeRelativePath(relativePath);
    const resourceType = getResourceType(filePath);
    const parsed = path.parse(normalizedPath);
    const publicId = `${parsed.name}-${crypto.createHash('sha256').update(normalizedPath).digest('hex').slice(0, 12)}`;
    const folderPath = parsed.dir ? `storehub/legacy/${parsed.dir}` : 'storehub/legacy';
    const uploaded = await uploadBuffer(await fs.readFile(filePath), {
      folder: folderPath,
      publicId,
      resourceType,
      overwrite: true
    });

    urlMap.set(normalizedPath, {
      url: uploaded.secure_url,
      publicId: uploaded.public_id,
      resourceType: uploaded.resource_type
    });
    console.log(`Uploaded ${normalizedPath}`);
  }

  const migratedCounts = await migrateDocuments(urlMap);
  await assertNoLegacyReferences();

  for (const filePath of files) {
    const resolvedPath = path.resolve(filePath);
    if (!resolvedPath.startsWith(`${uploadRoot}${path.sep}`)) {
      throw new Error(`Refusing to remove a file outside the upload directory: ${resolvedPath}`);
    }
    await fs.unlink(resolvedPath);
  }

  console.log(
    `Migration complete: ${files.length} files uploaded, ` +
    `${migratedCounts.products} products, ${migratedCounts.shops} shops, ` +
    `${migratedCounts.media} media records updated.`
  );
};

migrate()
  .catch((error) => {
    console.error(
      'Local upload migration failed. Review the error before retrying; file cleanup runs only after database verification.',
      error
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
  });
