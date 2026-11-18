/**
 * Multer config: images are kept in memory (never written to disk) and then
 * streamed straight to Cloudinary by the listing controller.
 */
import multer from 'multer';
import { ApiError } from '../utils/ApiError.js';
import { MAX_IMAGES_PER_LISTING, MAX_IMAGE_BYTES } from '../utils/constants.js';

const ALLOWED = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];

export const uploadImages = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES, files: MAX_IMAGES_PER_LISTING },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED.includes(file.mimetype)) cb(null, true);
    else cb(ApiError.badRequest('Only JPEG, PNG, WebP, GIF or AVIF images are allowed.'));
  },
}).array('images', MAX_IMAGES_PER_LISTING);
