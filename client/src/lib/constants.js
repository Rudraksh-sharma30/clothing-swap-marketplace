/** Enum values — mirror server/src/utils/constants.js (the server re-validates everything). */
export const CLOTHING_TYPES = ['jacket', 'blazer', 'footwear', 'dress', 'jeans', 'sweater', 'hoodie', 'kurta', 'skirt', 'shirt', 'tshirt'];
export const CONDITIONS = ['New', 'Like New', 'Good', 'Fair'];
export const GENDERS = ['Men', 'Women', 'Unisex'];

export const TYPE_LABELS = {
  jacket: 'Jacket',
  blazer: 'Blazer',
  footwear: 'Footwear',
  dress: 'Dress',
  jeans: 'Jeans',
  sweater: 'Sweater',
  hoodie: 'Hoodie',
  kurta: 'Kurta',
  skirt: 'Skirt',
  shirt: 'Shirt',
  tshirt: 'T-shirt',
};

export const typeLabel = (t) => TYPE_LABELS[t] || t;
export const formatValue = (v) => `₹${Number(v || 0).toLocaleString('en-IN')}`;
export const formatDate = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
export const formatTime = (d) => (d ? new Date(d).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '');
