/**
 * Idempotent seed: `npm run seed`
 *
 * 1. Clears users, listings, swap requests and messages.
 * 2. Loads seed-data-clothing-swap-marketplace.json (repo root) EXACTLY:
 *    - users (passwords bcrypt-hashed by the User pre-save hook, isAdmin → role)
 *    - 18 listings (+ one hand-picked Unsplash product photo each)
 *    - 3 sample swap requests (history text stored in `notes`)
 * 3. Keeps the data consistent with the app's rules: listings involved in a
 *    "Completed" sample swap are marked "Swapped", and each user's
 *    swapHistoryCount equals their number of completed swaps.
 */
import mongoose from 'mongoose';
import '../src/config/env.js'; // loads + validates .env
import { connectDB } from '../src/config/db.js';
import { seedData } from '../src/config/swapConfig.js';
import { User } from '../src/models/User.js';
import { Listing } from '../src/models/Listing.js';
import { SwapRequest } from '../src/models/SwapRequest.js';
import { Message } from '../src/models/Message.js';
import { compareValues } from '../../shared/swapValue.js';
import { valueOf } from '../src/utils/swapValue.js';

/**
 * One real Unsplash product photo per listing, chosen (and visually checked) to match
 * the item's type, colour and style. Served from Unsplash's image CDN.
 */
const UNSPLASH = (id) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=900&q=80`;
const LISTING_IMAGES = {
  L01: UNSPLASH('1611312449408-fcece27cdbb7'), // blue denim trucker jacket on hanger
  L02: UNSPLASH('1556821840-3a63f95609a7'), // grey hoodie
  L03: UNSPLASH('1572804013309-59a88b7e92f1'), // floral print midi dress
  L04: UNSPLASH('1606107557195-0e29a4b5b4aa'), // Nike running sneaker
  L05: UNSPLASH('1542272604-787c3835535d'), // Levi's jeans
  L06: UNSPLASH('1614975059251-992f11792b9f'), // dark crew-neck sweater
  L07: UNSPLASH('1580657018950-c7f7d6a6d990'), // brown/beige checked blazers
  L08: UNSPLASH('1619627826693-8b40c611ca59'), // blue denim A-line skirt
  L09: UNSPLASH('1622445275463-afa2ab738c34'), // grey athletic tee
  L10: UNSPLASH('1727835523545-70ee992b5763'), // men's light cotton kurta
  L11: UNSPLASH('1576995853123-5a10305d93c0'), // denim jeans on hangers
  L12: UNSPLASH('1768983953826-231e8ef0b6dc'), // blue track jacket with side stripes
  L13: UNSPLASH('1611312449412-6cefac5dc3e4'), // checked flannel shirt on hanger
  L14: UNSPLASH('1589310243389-96a5483213a8'), // sky-blue slim formal shirt
  L15: UNSPLASH('1609357605129-26f69add5d6e'), // emerald/teal wrap dress
  L16: UNSPLASH('1631541909061-71e349d1f203'), // cream knit sweater
  L17: UNSPLASH('1576566588028-4147f3842f27'), // graphic print tee
  L18: UNSPLASH('1544022613-e87ca75a784a'), // olive winter jacket
};

async function seed() {
  await connectDB();
  console.log('[seed] Clearing collections...');
  await Promise.all([User.deleteMany({}), Listing.deleteMany({}), SwapRequest.deleteMany({}), Message.deleteMany({})]);

  // Which listings / users take part in a completed sample swap?
  const completed = seedData.sampleSwapRequests.filter((s) => s.status === 'Completed');
  const swappedListingIds = new Set(completed.flatMap((s) => [s.offeredItemId, s.requestedItemId]));
  const completedCount = {};
  for (const s of completed) {
    for (const email of [s.fromUserEmail, s.toUserEmail]) completedCount[email] = (completedCount[email] || 0) + 1;
  }

  // ---- Users (save() one by one so the bcrypt pre-save hook runs)
  const usersByEmail = {};
  for (const u of seedData.users) {
    const user = new User({
      name: u.name,
      email: u.email,
      password: u.password,
      phone: u.phone,
      city: u.city,
      area: u.area,
      bio: u.bio,
      role: u.isAdmin ? 'admin' : 'user',
      swapHistoryCount: completedCount[u.email.toLowerCase()] || 0,
    });
    await user.save();
    usersByEmail[u.email.toLowerCase()] = user;
  }
  console.log(`[seed] Users: ${seedData.users.length} (passwords bcrypt-hashed)`);

  // ---- Listings
  const listingsById = {};
  for (const l of seedData.listings) {
    const owner = usersByEmail[l.ownerEmail.toLowerCase()];
    if (!owner) throw new Error(`Listing ${l.id}: unknown owner ${l.ownerEmail}`);
    if (!LISTING_IMAGES[l.id]) throw new Error(`Listing ${l.id}: no image mapped`);

    // Sanity check: the seed's value must agree with the shared calculator.
    const computed = valueOf(l).value;
    if (computed !== l.estimatedSwapValue) {
      console.warn(`[seed] WARNING ${l.id}: seed value ${l.estimatedSwapValue} != calculator ${computed} (keeping seed value)`);
    }

    listingsById[l.id] = await Listing.create({
      title: l.title,
      description: l.description,
      clothingType: l.clothingType,
      brand: l.brand,
      size: l.size,
      gender: l.gender,
      condition: l.condition,
      estimatedSwapValue: l.estimatedSwapValue,
      images: [LISTING_IMAGES[l.id]],
      imagePublicIds: [''],
      city: l.city,
      area: l.area,
      owner: owner._id,
      status: swappedListingIds.has(l.id) ? 'Swapped' : l.status,
    });
  }
  console.log(`[seed] Listings: ${seedData.listings.length} (${swappedListingIds.size} marked Swapped by completed sample swaps)`);

  // ---- Swap requests
  for (const s of seedData.sampleSwapRequests) {
    const fromUser = usersByEmail[s.fromUserEmail.toLowerCase()];
    const toUser = usersByEmail[s.toUserEmail.toLowerCase()];
    const offered = listingsById[s.offeredItemId];
    const requested = listingsById[s.requestedItemId];

    const cmp = compareValues(offered.estimatedSwapValue, requested.estimatedSwapValue);
    if (cmp.verdict !== s.verdict) {
      console.warn(`[seed] WARNING ${s.id}: seed verdict "${s.verdict}" != calculator "${cmp.verdict}" (${cmp.detail})`);
    }

    await SwapRequest.create({
      fromUser: fromUser._id,
      toUser: toUser._id,
      offeredItem: offered._id,
      requestedItem: requested._id,
      status: s.status,
      notes: s.history,
      confirmedBy: s.status === 'Completed' ? [fromUser._id, toUser._id] : [],
      completedAt: s.status === 'Completed' ? new Date() : undefined,
    });
    console.log(`[seed]   ${s.id} ${s.status.padEnd(9)} ${cmp.detail} → ${cmp.verdict}`);
  }
  console.log(`[seed] Swap requests: ${seedData.sampleSwapRequests.length}`);
  console.log('[seed] Done. Admin login: admin@swapmarket.example.com / Admin@2026 · Users: <email> / Swap@2026');
}

seed()
  .catch((err) => {
    console.error('[seed] Failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
