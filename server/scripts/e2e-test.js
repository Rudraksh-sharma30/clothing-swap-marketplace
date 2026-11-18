/**
 * End-to-end API + Socket.io verification against a RUNNING server on freshly seeded data.
 *
 *   npm run seed && npm run dev      (in one terminal)
 *   npm run test:e2e                 (in another)
 *
 * It mutates data (registers a user, completes a swap, removes a listing…),
 * so run `npm run seed` again afterwards for a clean demo state.
 * Set E2E_IMAGE=path/to/photo.jpg to also test a real Cloudinary upload.
 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { io } from 'socket.io-client';

const BASE = process.env.E2E_BASE || 'http://localhost:5000';
let passed = 0;
let failed = 0;

function check(name, cond, extra = '') {
  if (cond) {
    passed++;
    console.log(`  ✔ ${name}`);
  } else {
    failed++;
    console.log(`  ✘ ${name} ${extra}`);
  }
}

async function api(method, url, { token, body, form } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${BASE}/api${url}`, { method, headers, body: payload });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, ...json };
}

const login = async (email, password = 'Swap@2026') => (await api('POST', '/auth/login', { body: { email, password } })).data;

function connectSocket(token) {
  return new Promise((resolve, reject) => {
    const s = io(BASE, { auth: { token }, transports: ['websocket'] });
    s.on('connect', () => resolve(s));
    s.on('connect_error', reject);
  });
}
const emitAck = (s, ev, payload) => new Promise((r) => s.emit(ev, payload, r));
const waitFor = (s, ev, pred = () => true, ms = 4000) =>
  new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`timeout waiting for ${ev}`)), ms);
    const h = (p) => {
      if (pred(p)) {
        clearTimeout(t);
        s.off(ev, h);
        resolve(p);
      }
    };
    s.on(ev, h);
  });

async function main() {
  console.log(`E2E against ${BASE}\n`);

  // ---------------------------------------------------------------- seed state
  console.log('Seed data');
  const all = await api('GET', '/listings?limit=100');
  check('GET /listings shows 14 Available (18 seeded − 4 swapped in completed samples)', all.data.total === 14, `got ${all.data?.total}`);
  check('response envelope { success, message, data }', all.success === true && 'message' in all && 'data' in all);
  const admin = await login('admin@swapmarket.example.com', 'Admin@2026');
  const adminAll = await api('GET', '/admin/listings', { token: admin.token });
  check('admin sees all 18 listings in DB', adminAll.data.items.length === 18, `got ${adminAll.data?.items?.length}`);
  const adminSwaps = await api('GET', '/admin/swaps', { token: admin.token });
  check('3 swap requests in DB', adminSwaps.data.items.length === 3);
  const allImagesUnsplash = adminAll.data.items.every((l) => l.images.length === 1 && l.images[0].startsWith('https://images.unsplash.com/'));
  check('every listing has exactly one Unsplash image', allImagesUnsplash);
  const imgStatuses = await Promise.all(adminAll.data.items.map((l) => fetch(l.images[0], { method: 'HEAD' }).then((r) => r.status)));
  check('all 18 image URLs load (HTTP 200)', imgStatuses.every((s) => s === 200), JSON.stringify(imgStatuses));

  // ---------------------------------------------------------------- auth
  console.log('\nAuth & validation');
  const bad = await api('POST', '/auth/register', { body: { name: 'X', email: 'nope', password: 'short' } });
  check('register rejects invalid input with 400 + field errors', bad.status === 400 && bad.errors?.email && bad.errors?.password && bad.errors?.name);
  const email = `e2e.${Date.now()}@example.com`;
  const reg = await api('POST', '/auth/register', {
    body: { name: 'Test Swapper', email, password: 'Password123', phone: '+91 9000000000', city: 'Mumbai', area: 'Powai', bio: 'E2E user' },
  });
  check('register new user → 201 + token', reg.status === 201 && !!reg.data?.token);
  check('password hash never returned', reg.data?.user && !('password' in reg.data.user));
  check('role forced to "user"', reg.data?.user?.role === 'user');
  const dup = await api('POST', '/auth/register', { body: { name: 'Dup', email, password: 'Password123', phone: '+91 9000000000', city: 'Mumbai', area: 'Powai' } });
  check('duplicate email → 409', dup.status === 409);
  const wrong = await api('POST', '/auth/login', { body: { email, password: 'WrongPass1' } });
  check('wrong password → 401', wrong.status === 401);
  const newUser = await login(email, 'Password123');
  check('login new user → token', !!newUser?.token);
  check('GET /users/me without token → 401', (await api('GET', '/users/me')).status === 401);
  check('GET /users/me with garbage token → 401', (await api('GET', '/users/me', { token: 'abc.def.ghi' })).status === 401);
  const me = await api('GET', '/users/me', { token: newUser.token });
  check('GET /users/me with token → 200', me.status === 200 && me.data.user.email === email);
  const upd = await api('PUT', '/users/me', { token: newUser.token, body: { bio: 'Updated bio' } });
  check('PUT /users/me updates profile', upd.data?.user?.bio === 'Updated bio');
  check('non-admin → /admin/users 403', (await api('GET', '/admin/users', { token: newUser.token })).status === 403);
  check('POST /listings without token → 401', (await api('POST', '/listings', { form: new FormData() })).status === 401);

  // ---------------------------------------------------------------- filters
  console.log('\nFilters');
  const byCity = await api('GET', '/listings?city=Delhi&limit=100');
  check('city=Delhi → only Delhi items', byCity.data.items.length > 0 && byCity.data.items.every((l) => l.city === 'Delhi'), `n=${byCity.data.items.length}`);
  check('city=Delhi count = 4 (L03, L06, L10, L18; L14 swapped)', byCity.data.total === 4, `got ${byCity.data.total}`);
  const byType = await api('GET', '/listings?type=jacket&limit=100');
  check('type=jacket → 3 jackets', byType.data.total === 3 && byType.data.items.every((l) => l.clothingType === 'jacket'), `got ${byType.data.total}`);
  const byCond = await api('GET', '/listings?condition=New&limit=100');
  check('condition=New → 2 (L07, L10; L14 swapped)', byCond.data.total === 2 && byCond.data.items.every((l) => l.condition === 'New'), `got ${byCond.data.total}`);
  const combo = await api('GET', '/listings?city=Delhi&type=jacket&condition=Good');
  check('combined filters (Delhi + jacket + Good) → Monte Carlo jacket', combo.data.total === 1 && combo.data.items[0].title.includes('Monte Carlo'));
  const search = await api('GET', '/listings?search=levi');
  check('search "levi" → Levi\'s items', search.data.total >= 1 && search.data.items.every((l) => /levi/i.test(l.title + l.brand)));
  check('invalid type → 400', (await api('GET', '/listings?type=hat')).status === 400);

  // ---------------------------------------------------------------- upload
  console.log('\nListing create (Cloudinary)');
  const noImg = new FormData();
  for (const [k, v] of Object.entries({ title: 'Test Tee', clothingType: 'tshirt', brand: 'Puma', size: 'M', gender: 'Men', condition: 'Good', city: 'Mumbai', area: 'Powai' })) noImg.append(k, v);
  const r0 = await api('POST', '/listings', { token: newUser.token, form: noImg });
  check('create without image → 400', r0.status === 400);
  const imgPath = process.env.E2E_IMAGE;
  if (imgPath && existsSync(imgPath)) {
    const fd = new FormData();
    for (const [k, v] of Object.entries({ title: 'Puma Essentials Logo Tee', description: 'E2E upload test', clothingType: 'tshirt', brand: 'Puma', size: 'M', gender: 'Men', condition: 'Good', city: 'Mumbai', area: 'Powai' })) fd.append(k, v);
    fd.append('images', new Blob([readFileSync(imgPath)], { type: 'image/jpeg' }), path.basename(imgPath));
    const created = await api('POST', '/listings', { token: newUser.token, form: fd });
    check('create with real image → 201', created.status === 201, created.message);
    check('image stored on Cloudinary', created.data?.listing?.images?.[0]?.includes('res.cloudinary.com'));
    check('server computed value 400×1×0.6 = 240', created.data?.listing?.estimatedSwapValue === 240);
    if (created.data?.listing?.images?.[0]) {
      const st = (await fetch(created.data.listing.images[0])).status;
      check('Cloudinary URL loads', st === 200, `status ${st}`);
    }
    const mine = await api('GET', '/listings/mine', { token: newUser.token });
    check('GET /listings/mine shows new listing', mine.data.items.length === 1);
  } else {
    console.log('  (skipped real upload — set E2E_IMAGE=/path/to/photo.jpg)');
  }

  // ---------------------------------------------------------------- swap workflow
  console.log('\nSwap workflow: Kabir (A) offers L06 sweater for Rohan (B) L03 dress');
  const A = await login('kabir.malhotra@example.com');
  const B = await login('rohan.mehta@example.com');
  const aMine = (await api('GET', '/listings/mine', { token: A.token })).data.items;
  const bMine = (await api('GET', '/listings/mine', { token: B.token })).data.items;
  const sweater = aMine.find((l) => l.title.includes('Wool Sweater'));
  const kurta = aMine.find((l) => l.title.includes('Kurta'));
  const dress = bMine.find((l) => l.title.includes('Midi Dress'));

  const val = await api('GET', `/swap-value?offeredId=${sweater._id}&requestedId=${dress._id}`);
  check('swap-value: 560 vs 720 = 22.2% → Slightly Unbalanced',
    val.data.offeredValue === 560 && val.data.requestedValue === 720 && val.data.differencePercent === 22.2 && val.data.verdict === 'Slightly Unbalanced',
    JSON.stringify(val.data && { o: val.data.offeredValue, r: val.data.requestedValue, d: val.data.differencePercent, v: val.data.verdict }));

  check('cannot request own item', (await api('POST', '/swaps', { token: A.token, body: { offeredItemId: sweater._id, requestedItemId: kurta._id } })).status === 400);
  check('cannot offer someone else\'s item', (await api('POST', '/swaps', { token: A.token, body: { offeredItemId: dress._id, requestedItemId: sweater._id } })).status === 403);

  const sent = await api('POST', '/swaps', { token: A.token, body: { offeredItemId: sweater._id, requestedItemId: dress._id } });
  check('A sends request → 201 Pending', sent.status === 201 && sent.data.swap.status === 'Pending');
  const swapId = sent.data.swap._id;
  check('duplicate request → 409', (await api('POST', '/swaps', { token: A.token, body: { offeredItemId: sweater._id, requestedItemId: dress._id } })).status === 409);

  // A second request for the same dress (to test auto-reject on completion) and one to reject explicitly.
  const C = await login('aarav.sharma@example.com');
  const cJacket = (await api('GET', '/listings/mine', { token: C.token })).data.items.find((l) => l.title.includes('Trucker'));
  const competing = await api('POST', '/swaps', { token: C.token, body: { offeredItemId: cJacket._id, requestedItemId: dress._id } });
  const S = await login('sneha.kulkarni@example.com');
  const sJeans = (await api('GET', '/listings/mine', { token: S.token })).data.items.find((l) => l.title.includes('Wrangler'));
  const toReject = await api('POST', '/swaps', { token: A.token, body: { offeredItemId: kurta._id, requestedItemId: sJeans._id } });

  const inc = await api('GET', '/swaps/incoming', { token: B.token });
  check('B sees request under incoming', inc.data.items.some((s) => s._id === swapId));
  check('incoming item carries value comparison', inc.data.items.find((s) => s._id === swapId)?.comparison?.verdict === 'Slightly Unbalanced');
  const out = await api('GET', '/swaps/outgoing', { token: A.token });
  check('A sees request under outgoing', out.data.items.some((s) => s._id === swapId));
  check('A cannot accept own request → 403', (await api('PUT', `/swaps/${swapId}/accept`, { token: A.token })).status === 403);
  check('chat closed while Pending', (await api('POST', `/swaps/${swapId}/messages`, { token: A.token, body: { text: 'hi' } })).status === 400);
  check('outsider cannot read messages → 403', (await api('GET', `/swaps/${swapId}/messages`, { token: newUser.token })).status === 403);

  const acc = await api('PUT', `/swaps/${swapId}/accept`, { token: B.token });
  check('B accepts → Accepted', acc.data?.swap?.status === 'Accepted');

  // Real-time chat
  const sA = await connectSocket(A.token);
  const sB = await connectSocket(B.token);
  const sOut = await connectSocket(newUser.token);
  check('A joins room', (await emitAck(sA, 'join_room', { swapId })).success);
  check('B joins room', (await emitAck(sB, 'join_room', { swapId })).success);
  check('outsider cannot join room', !(await emitAck(sOut, 'join_room', { swapId })).success);
  const bGets = waitFor(sB, 'receive_message', (m) => m.text === 'Hi Rohan! Would you add anything to balance?');
  const ackA = await emitAck(sA, 'send_message', { swapId, text: 'Hi Rohan! Would you add anything to balance?' });
  check('A send_message ack ok', ackA.success, ackA.message);
  const got = await bGets.catch(() => null);
  check('B receives A\'s message in real time', got && got.sender?.name === 'Kabir Malhotra');
  const aGets = waitFor(sA, 'receive_message', (m) => m.text === 'Deal, I will throw in a belt.');
  await emitAck(sB, 'send_message', { swapId, text: 'Deal, I will throw in a belt.' });
  check('A receives B\'s reply in real time', !!(await aGets.catch(() => null)));
  const viaRest = waitFor(sB, 'receive_message', (m) => m.text === 'Sent via REST');
  await api('POST', `/swaps/${swapId}/messages`, { token: A.token, body: { text: 'Sent via REST' } });
  check('REST-posted message is broadcast to the room', !!(await viaRest.catch(() => null)));
  check('empty message rejected', !(await emitAck(sA, 'send_message', { swapId, text: '   ' })).success);
  const hist = await api('GET', `/swaps/${swapId}/messages`, { token: B.token });
  check('message history persisted (3 messages, ordered)', hist.data.items.length === 3 && hist.data.items[0].text.startsWith('Hi Rohan'));
  const afterChat = await api('GET', `/swaps/${swapId}`, { token: A.token });
  check('status moved to Negotiating after first message', afterChat.data.swap.status === 'Negotiating');

  // Two-party confirmation
  const updated = waitFor(sB, 'swap_updated', (p) => p.status === 'Completed', 5000);
  const c1 = await api('PUT', `/swaps/${swapId}/confirm`, { token: A.token });
  check('A confirms → still Negotiating, waiting for B', c1.data?.swap?.status === 'Negotiating' && c1.data.swap.confirmedBy.length === 1);
  const c2 = await api('PUT', `/swaps/${swapId}/confirm`, { token: B.token });
  check('B confirms → Completed', c2.data?.swap?.status === 'Completed', c2.message);
  check('swap_updated(Completed) pushed over socket', !!(await updated.catch(() => null)));

  const outA = (await api('GET', '/swaps/outgoing', { token: A.token })).data.items.find((s) => s._id === swapId);
  const incB = (await api('GET', '/swaps/incoming', { token: B.token })).data.items.find((s) => s._id === swapId);
  check('Completed on A\'s dashboard (outgoing)', outA?.status === 'Completed');
  check('Completed on B\'s dashboard (incoming)', incB?.status === 'Completed');
  const sw1 = (await api('GET', `/listings/${sweater._id}`)).data.listing;
  const sw2 = (await api('GET', `/listings/${dress._id}`)).data.listing;
  check('both listings marked Swapped', sw1.status === 'Swapped' && sw2.status === 'Swapped');
  const avail = (await api('GET', '/listings?limit=100')).data.items.map((l) => l._id);
  check('both disappear from Available listings', !avail.includes(sweater._id) && !avail.includes(dress._id));
  check('competing request for the same dress auto-rejected',
    (await api('GET', `/swaps/${competing.data.swap._id}`, { token: C.token })).data.swap.status === 'Rejected');
  check('chat closed after completion', !(await emitAck(sA, 'send_message', { swapId, text: 'late' })).success);
  const meA = (await api('GET', '/users/me', { token: A.token })).data.user;
  check('swapHistoryCount incremented (Kabir: 0 → 1)', meA.swapHistoryCount === 1);

  // ---------------------------------------------------------------- reject path
  console.log('\nReject path');
  const rejId = toReject.data?.swap?._id;
  if (rejId && toReject.data.swap.status === 'Pending') {
    check('only the receiver may reject a Pending request (outsider → 403)', (await api('PUT', `/swaps/${rejId}/reject`, { token: B.token })).status === 403);
    const rej = await api('PUT', `/swaps/${rejId}/reject`, { token: S.token });
    check('Sneha rejects Kabir\'s kurta offer → Rejected', rej.data?.swap?.status === 'Rejected');
    check('rejected request cannot be accepted', (await api('PUT', `/swaps/${rejId}/accept`, { token: S.token })).status === 400);
    const inc2 = (await api('GET', '/swaps/incoming', { token: S.token })).data.items;
    check('no longer in Sneha\'s open incoming list', !inc2.some((s) => s._id === rejId && ['Pending', 'Accepted', 'Negotiating'].includes(s.status)));
    const kurtaNow = (await api('GET', `/listings/${kurta._id}`)).data.listing;
    check('offered kurta stays Available after rejection', kurtaNow.status === 'Available');
  } else {
    check('second request created for reject path', false, toReject.message);
  }
  // Seeded pending SR03 (Sneha → Priya): reject as Priya
  const P = await login('priya.deshmukh@example.com');
  const sr03 = (await api('GET', '/swaps/incoming', { token: P.token })).data.items.find((s) => s.status === 'Pending');
  const rej3 = await api('PUT', `/swaps/${sr03._id}/reject`, { token: P.token });
  check('seeded SR03 rejected by Priya', rej3.data?.swap?.status === 'Rejected');

  // ---------------------------------------------------------------- admin
  console.log('\nAdmin');
  const users = await api('GET', '/admin/users', { token: admin.token });
  check('admin lists all users (8 seeded + new)', users.data.items.length === 9, `got ${users.data.items.length}`);
  const an = await api('GET', '/admin/analytics', { token: admin.token });
  check('analytics totals present', an.data.totals.users === 9 && an.data.totals.completedSwaps === 3, JSON.stringify(an.data.totals));
  const target = (await api('GET', '/listings?type=hoodie')).data.items[0];
  const del = await api('DELETE', `/admin/listings/${target._id}`, { token: admin.token });
  check('admin removes a listing', del.data?.listing?.status === 'Removed');
  check('removed listing hidden from public browse', !(await api('GET', '/listings?limit=100')).data.items.some((l) => l._id === target._id));
  check('removed listing 404 for public detail', (await api('GET', `/listings/${target._id}`)).status === 404);

  // Dispute flow
  const disp = await api('PUT', `/swaps/${swapId}/dispute`, { token: B.token, body: { reason: 'Item arrived with a stain not mentioned.' } });
  check('participant raises dispute', disp.data?.swap?.dispute?.raised === true);
  const res = await api('PUT', `/admin/swaps/${swapId}/resolve`, { token: admin.token, body: { action: 'dismiss', resolution: 'Both parties agreed to a dry-clean refund.' } });
  check('admin resolves dispute', res.data?.swap?.dispute?.resolved === true);

  check('unknown route → 404 JSON', (await api('GET', '/nope')).status === 404);

  sA.close();
  sB.close();
  sOut.close();
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
