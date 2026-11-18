import { Listing } from '../models/Listing.js';
import { isCloudinaryConfigured } from '../config/env.js';
import { deleteImage, uploadImageBuffer } from '../config/cloudinary.js';
import { ApiError, sendSuccess } from '../utils/ApiError.js';
import { CLOTHING_TYPES, CONDITIONS, MAX_IMAGES_PER_LISTING } from '../utils/constants.js';
import { assertObjectId, assertValid, escapeRegex, validateListing } from '../utils/validators.js';
import { valueOf } from '../utils/swapValue.js';
import { rejectOpenSwapsForListings } from '../services/swapService.js';

const OWNER_PUBLIC_FIELDS = 'name city area bio swapHistoryCount createdAt';

/** Upload all multer files to Cloudinary in parallel. */
async function uploadAll(files = []) {
  if (!files.length) return [];
  if (!isCloudinaryConfigured()) {
    throw new ApiError(503, 'Image uploads are not configured on the server (missing CLOUDINARY_* environment variables).');
  }
  return Promise.all(files.map((f) => uploadImageBuffer(f.buffer)));
}

/**
 * GET /api/listings?city=&type=&condition=&search=&gender=&page=&limit=
 * Public. Only "Available" listings are ever returned here.
 */
export async function getListings(req, res) {
  const { city, type, condition, search, gender } = req.query;
  const filter = { status: 'Available' };

  if (city) filter.city = new RegExp(`^${escapeRegex(String(city).trim())}$`, 'i');
  if (type) {
    if (!CLOTHING_TYPES.includes(type)) throw ApiError.badRequest(`Invalid type. Use one of: ${CLOTHING_TYPES.join(', ')}.`);
    filter.clothingType = type;
  }
  if (condition) {
    if (!CONDITIONS.includes(condition)) throw ApiError.badRequest(`Invalid condition. Use one of: ${CONDITIONS.join(', ')}.`);
    filter.condition = condition;
  }
  if (gender) filter.gender = String(gender);
  if (search && String(search).trim()) {
    const rx = new RegExp(escapeRegex(String(search).trim().slice(0, 80)), 'i');
    filter.$or = [{ title: rx }, { brand: rx }, { description: rx }, { area: rx }];
  }
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 24, 1), 100);
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);

  const [items, total, cities] = await Promise.all([
    Listing.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('owner', 'name city area'),
    Listing.countDocuments(filter),
    Listing.distinct('city', { status: 'Available' }),
  ]);

  sendSuccess(res, { items, total, page, pages: Math.max(Math.ceil(total / limit), 1), cities: cities.sort() });
}

/** GET /api/listings/mine — the signed-in user's listings (all statuses except Removed). */
export async function getMyListings(req, res) {
  const items = await Listing.find({ owner: req.user._id, status: { $ne: 'Removed' } }).sort({ createdAt: -1 });
  sendSuccess(res, { items });
}

/** GET /api/listings/:id — public; removed listings are visible only to their owner/admin. */
export async function getListing(req, res) {
  assertObjectId(req.params.id, 'listing id');
  const listing = await Listing.findById(req.params.id).populate('owner', OWNER_PUBLIC_FIELDS);
  if (!listing) throw ApiError.notFound('Listing not found.');
  if (listing.status === 'Removed') {
    const viewer = req.user;
    const allowed = viewer && (viewer.role === 'admin' || String(viewer._id) === String(listing.owner?._id));
    if (!allowed) throw ApiError.notFound('Listing not found.');
  }
  sendSuccess(res, { listing, valueBreakdown: valueOf(listing).breakdown });
}

/** POST /api/listings (multipart/form-data with 1–4 `images`). */
export async function createListing(req, res) {
  const input = assertValid(validateListing(req.body));
  if (!req.files?.length) throw ApiError.badRequest('Please add at least one photo of the item.', { images: 'At least one image is required.' });

  const uploaded = await uploadAll(req.files);
  try {
    const listing = await Listing.create({
      ...input,
      estimatedSwapValue: valueOf(input).value,
      images: uploaded.map((u) => u.url),
      imagePublicIds: uploaded.map((u) => u.publicId),
      owner: req.user._id,
      status: 'Available',
    });
    sendSuccess(res, { listing }, 'Listing created.', 201);
  } catch (err) {
    await Promise.all(uploaded.map((u) => deleteImage(u.publicId))); // don't orphan uploads
    throw err;
  }
}

/** Load a listing and make sure the signed-in user owns it. */
async function loadOwnedListing(id, user) {
  assertObjectId(id, 'listing id');
  const listing = await Listing.findById(id).select('+imagePublicIds');
  if (!listing || listing.status === 'Removed') throw ApiError.notFound('Listing not found.');
  if (String(listing.owner) !== String(user._id)) throw ApiError.forbidden('You can only modify your own listings.');
  return listing;
}

/**
 * PUT /api/listings/:id (multipart or JSON).
 * Any subset of fields; `keepImages` (JSON array of existing URLs) controls which current
 * images survive, new `images` files are appended.
 */
export async function updateListing(req, res) {
  const listing = await loadOwnedListing(req.params.id, req.user);
  if (listing.status !== 'Available') throw ApiError.badRequest(`A ${listing.status.toLowerCase()} listing can no longer be edited.`);

  const input = assertValid(validateListing(req.body, { partial: true }));

  // Work out which existing images to keep.
  let keep = listing.images.map((url, i) => ({ url, publicId: listing.imagePublicIds?.[i] || null }));
  if (req.body.keepImages !== undefined) {
    let wanted;
    try {
      wanted = typeof req.body.keepImages === 'string' ? JSON.parse(req.body.keepImages) : req.body.keepImages;
    } catch {
      throw ApiError.badRequest('keepImages must be a JSON array of image URLs.');
    }
    if (!Array.isArray(wanted)) throw ApiError.badRequest('keepImages must be a JSON array of image URLs.');
    keep = keep.filter((img) => wanted.includes(img.url));
  }
  const newCount = req.files?.length || 0;
  if (keep.length + newCount === 0) throw ApiError.badRequest('A listing needs at least one image.', { images: 'At least one image is required.' });
  if (keep.length + newCount > MAX_IMAGES_PER_LISTING) throw ApiError.badRequest(`A listing can have at most ${MAX_IMAGES_PER_LISTING} images.`);

  const uploaded = await uploadAll(req.files);
  const dropped = listing.images
    .map((url, i) => ({ url, publicId: listing.imagePublicIds?.[i] }))
    .filter((img) => !keep.some((k) => k.url === img.url));

  Object.assign(listing, input);
  listing.images = [...keep.map((k) => k.url), ...uploaded.map((u) => u.url)];
  listing.imagePublicIds = [...keep.map((k) => k.publicId || ''), ...uploaded.map((u) => u.publicId)];
  listing.estimatedSwapValue = valueOf(listing).value; // recompute from (possibly) new type/brand/condition

  try {
    await listing.save();
  } catch (err) {
    await Promise.all(uploaded.map((u) => deleteImage(u.publicId)));
    throw err;
  }
  await Promise.all(dropped.map((d) => deleteImage(d.publicId)));
  sendSuccess(res, { listing }, 'Listing updated.');
}

/** DELETE /api/listings/:id — soft delete (status → Removed) and close any open swap requests. */
export async function deleteListing(req, res) {
  const listing = await loadOwnedListing(req.params.id, req.user);
  if (listing.status === 'Swapped') throw ApiError.badRequest('A swapped listing is part of your swap history and cannot be deleted.');
  listing.status = 'Removed';
  await listing.save();
  const closed = await rejectOpenSwapsForListings([listing._id], 'Auto-rejected: the listing was removed by its owner.');
  sendSuccess(res, { listing, closedSwapRequests: closed }, 'Listing removed.');
}
