import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const getUploadRoot = () => {
  const rawPath = process.env.UPLOAD_PATH || 'uploads';
  if (path.isAbsolute(rawPath)) return rawPath;
  return path.resolve(__dirname, '..', rawPath);
};

export { getUploadRoot };
