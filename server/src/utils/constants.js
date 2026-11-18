/** Enum values shared by models, validators and the /api/meta endpoint. */

export const CLOTHING_TYPES = [
  'jacket', 'blazer', 'footwear', 'dress', 'jeans', 'sweater',
  'hoodie', 'kurta', 'skirt', 'shirt', 'tshirt',
];
export const CONDITIONS = ['New', 'Like New', 'Good', 'Fair'];
export const GENDERS = ['Men', 'Women', 'Unisex'];
export const LISTING_STATUSES = ['Available', 'Swapped', 'Removed'];
export const SWAP_STATUSES = ['Pending', 'Accepted', 'Rejected', 'Negotiating', 'Completed'];
export const ROLES = ['user', 'admin'];

/** Swap statuses in which a request is still "live" (not finished). */
export const OPEN_SWAP_STATUSES = ['Pending', 'Accepted', 'Negotiating'];
/** Swap statuses in which the two parties may chat and confirm. */
export const CHAT_SWAP_STATUSES = ['Accepted', 'Negotiating'];

export const MAX_IMAGES_PER_LISTING = 4;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_MESSAGE_LENGTH = 1000;
