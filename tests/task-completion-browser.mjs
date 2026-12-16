import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { PrismaClient } from '@prisma/local-client';
import bcrypt from 'bcryptjs';
const require = createRequire(import.meta.url), mod = process.env.PLAYWRIGHT_MODULE_PATH ?? 'playwright';
const { chromium } = require(mod), { expect } = require(mod + '/test');
const base = process.env.TEST_BASE_URL ?? 'http://127.0.0.1:3188';
assert.ok(['localhost', '127.0.0.1'].includes(new URL(base).hostname));
assert.ok(process.env.TEST_DATABASE_URL?.startsWith('file:/private/tmp/'));
const db = new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL } } });
const farms = [], users = [];
let browser;
try {
  for (const name of ['Completion farm', 'Foreign farm']) farms.push(await db.farm.create({ data: { name, code: `completion-${name}-${Date.now()}` } }));
  async function member(role, farm) {
    const user = await db.user.create({ data: { email: `completion-${role.toLowerCase()}-${Date.now()}@example.test`, name: `${role} fixture`, password: await bcrypt.hash('Completion-test-123', 10), emailVerifiedAt: new Date() } });
    users.push(user.id);
    return { user, membership: await db.farmMember.create({ data: { farmId: farm.id, userId: user.id, role } }) };
  }
  const staff = await member('STAFF', farms[0]), manager = await member('MANAGER', farms[0]);
  const tasks = [];
  for (const title of ['First assigned task', 'Second assigned task', 'Failed task', 'Lost response task', 'Navigate during save task']) tasks.push(await db.farmTask.create({ data: { title, farmId: farms[0].id, assignedMemberId: staff.membership.id } }));
  const other = await db.farmTask.create({ data: { title: 'Manager only task', farmId: farms[0].id, assignedMemberId: manager.membership.id } });
  const foreign = await db.farmTask.create({ data: { title: 'Foreign task', farmId: farms[1].id } });
  const horse = await db.horse.create({ data: { name: 'Completion horse', farmId: farms[0].id } });
  const due = new Date(Date.now() - 86400000);
  const care = await db.vetItem.create({ data: { horseId: horse.id, itemName: 'One-off care', itemType: 'OTHER', nextDueDate: due, assignedMemberId: staff.membership.id } });
  const recurring = await db.vetItem.create({ data: { horseId: horse.id, itemName: 'Recurring care', itemType: 'OTHER', nextDueDate: due, intervalDays: 1, assignedMemberId: staff.membership.id } });
  browser = await chromium.launch({ headless: true, ...(process.env.TEST_CHROME_PATH ? { executablePath: process.env.TEST_CHROME_PATH } : {}) });
  const context = await browser.newContext();
  assert.equal((await context.request.post(base + '/api/auth/login', { headers: { origin: base }, data: { email: staff.user.email, password: 'Completion-test-123' } })).status(), 200);
  await context.addCookies([{ name: 'reinwell_farm', value: farms[0].id, url: base }]);
  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  let navigations = 0, reconciliations = 0;
  page.on('request', request => {
    const headers = request.headers();
    if (headers.rsc === '1' && !headers['next-router-prefetch'] && new URL(request.url()).pathname === '/dashboard') reconciliations++;
  });
  page.on('request', request => { if (request.isNavigationRequest() && request.resourceType() === 'document') navigations++; });
  await page.goto(base + '/dashboard');
  const navigationBaseline = navigations;
  const button = title => page.getByRole('button', { name: `Complete ${title}`, exact: true });
  let release;
  const hold = new Promise(resolve => { release = resolve; });
  await page.route('**/api/tasks/complete', async route => {
    if (route.request().postDataJSON().fields.id !== tasks[0].id) return route.continue();
    await hold;
    await route.continue();
  });
  await button(tasks[0].title).click();
  await expect(page.getByText(`${tasks[0].title} · Saving completion…`, { exact: true })).toBeVisible();
  await expect(button(tasks[1].title)).toBeEnabled();
  await expect(page.getByText(/waiting for (approval|confirmation)/i)).toHaveCount(0);
  await button(tasks[1].title).click();
  await expect(button(tasks[1].title)).toBeHidden();
  await expect.poll(async () => Boolean((await db.farmTask.findUniqueOrThrow({ where: { id: tasks[1].id } })).completedAt)).toBe(true);
  await page.waitForTimeout(400);
  console.log(`Dashboard reconciliations while another save is held: ${reconciliations}`);
  if (process.env.PERFORMANCE_BASELINE !== '1') assert.equal(reconciliations, 0, 'Defer reconciliation while another task save is pending');
  release();
  await expect.poll(async () => Boolean((await db.farmTask.findUniqueOrThrow({ where: { id: tasks[0].id } })).completedAt)).toBe(true);
  await expect(page.locator('[data-optimistic-pending="true"]')).toHaveCount(0);
  await page.unroute('**/api/tasks/complete');
  if (process.env.PERFORMANCE_BASELINE !== '1') await expect.poll(() => reconciliations).toBe(1);
  assert.equal(navigations, navigationBaseline, 'No full-page reload on completion');
  await page.reload();
  await expect(button(tasks[0].title)).toHaveCount(0);
  await expect(button(tasks[1].title)).toHaveCount(0);
  const completionRequests = url => url.pathname === '/api/tasks/complete';
  let failedRequestId, verifications = 0, retried = false;
  await page.route(completionRequests, route => {
    if (route.request().method() === 'GET') {
      if (++verifications > 1) return route.continue();
    } else {
      const { requestId, farmId } = route.request().postDataJSON();
      assert.equal(farmId, farms[0].id);
      if (failedRequestId) {
        assert.equal(requestId, failedRequestId, 'A verified retry reuses the original request ID');
        retried = true;
        return route.continue();
      }
      failedRequestId = requestId;
    }
    return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Temporary save failure.' }) });
  });
  await button(tasks[2].title).click();
  const statusButton = page.getByRole('button', { name: 'Check completion status', exact: true });
  await expect(statusButton).toBeEnabled();
  await expect(button(tasks[2].title)).toBeDisabled();
  assert.equal((await db.farmTask.findUniqueOrThrow({ where: { id: tasks[2].id } })).completedAt, null);
  await page.reload();
  await expect(button(tasks[2].title)).toBeDisabled();
  await statusButton.click();
  await expect(page.locator('form p[role=alert]')).toContainText('Previous view restored');
  await expect(button(tasks[2].title)).toBeEnabled();
  await button(tasks[2].title).click();
  await expect(button(tasks[2].title)).toBeHidden();
  await expect.poll(() => retried).toBe(true);
  await expect.poll(async () => Boolean((await db.farmTask.findUniqueOrThrow({ where: { id: tasks[2].id } })).completedAt)).toBe(true);
  await page.unroute(completionRequests);
  // A save finishing after route unmount still invalidates prefetched views.
  let releaseNavigation;
  const navigationHold = new Promise(resolve => { releaseNavigation = resolve; });
  await page.route('**/api/tasks/complete', async route => { await navigationHold; await route.continue(); });
  await button(tasks[4].title).click();
  await page.getByRole('link', { name: 'Horses', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Horses', exact: true })).toBeVisible();
  let horseReconciliations = 0;
  const countHorseRefresh = request => { if (request.headers().rsc === '1' && new URL(request.url()).pathname === '/horses') horseReconciliations++; };
  page.on('request', countHorseRefresh);
  releaseNavigation();
  await expect.poll(async () => Boolean((await db.farmTask.findUniqueOrThrow({ where: { id: tasks[4].id } })).completedAt)).toBe(true);
  await expect.poll(() => horseReconciliations).toBe(1);
  page.off('request', countHorseRefresh);
  await page.unroute('**/api/tasks/complete');
  await page.getByRole('link', { name: 'Overview', exact: true }).click();
  await expect(page.getByRole('heading', { name: /Good (morning|afternoon|evening)/ })).toBeVisible();
  await expect(button(tasks[4].title)).toHaveCount(0);
  // Persist the request and lose the response. The read-only check must confirm
  // the completion without offering a second mutation.
  let lostResponsePosts = 0;
  await page.route(completionRequests, async route => {
    if (route.request().method() === 'GET') return route.continue();
    lostResponsePosts++;
    assert.ok((await route.fetch()).ok());
    await route.abort('failed');
  });
  await button(tasks[3].title).click();
  await expect(button(tasks[3].title)).toBeHidden();
  await expect(page.locator('[data-optimistic-pending="true"]')).toHaveCount(0);
  assert.equal(lostResponsePosts, 1);
  await page.unroute(completionRequests);
  await page.reload();
  await expect(button(tasks[3].title)).toHaveCount(0);
  await button('One-off care for Completion horse').first().click();
  await expect.poll(()=>db.careCompletion.count({where:{careItemId:care.id}})).toBe(1);
  await expect(page.locator('[data-optimistic-pending="true"]')).toHaveCount(0);
  await page.reload();
  await expect(button('One-off care for Completion horse')).toHaveCount(0);
  assert.equal(await db.careCompletion.count({ where: { careItemId: care.id } }), 1);
  async function post(kind, fields, headers = { origin: base }, scope = {}) {
    const cookie = (await context.cookies()).map(item => `${item.name}=${item.value}`).join('; ');
    return context.request.post(base + '/api/tasks/complete', { headers: { ...headers, cookie }, data: { kind, fields, ...scope } });
  }
  const original = await db.farmTask.findUniqueOrThrow({ where: { id: tasks[0].id } });
  assert.equal((await post('farm', { id: tasks[0].id })).status(), 200);
  assert.equal((await db.farmTask.findUniqueOrThrow({ where: { id: tasks[0].id } })).completedAt.toISOString(), original.completedAt.toISOString());
  assert.equal((await post('farm', { id: other.id })).status(), 404);
  assert.equal((await post('farm', { id: foreign.id })).status(), 404);
  assert.equal((await post('farm', { id: tasks[2].id }, { origin: 'https://foreign.example' })).status(), 403);
  const anonymous = await browser.newContext();
  assert.equal((await anonymous.request.post(base + '/api/tasks/complete', { data: { kind: 'farm', fields: { id: tasks[2].id } } })).status(), 401);
  assert.equal((await post('care', { id: recurring.id })).status(), 400);
  assert.equal((await post('care', { id: recurring.id, expectedDueDate: due.toISOString(), cost: '-1' })).status(), 400);
  const scope = { farmId: farms[0].id, requestId: randomUUID() };
  const occurrence = { id: recurring.id, expectedDueDate: due.toISOString() };
  async function verify(overrides = {}) {
    const params = new URLSearchParams({ kind: 'care', ...scope, ...occurrence, ...overrides });
    const cookie = (await context.cookies()).map(item => `${item.name}=${item.value}`).join('; ');
    return context.request.get(base + `/api/tasks/complete?${params}`, { headers: { cookie } });
  }
  assert.deepEqual(await (await verify()).json(), { status: 'retryable' });
  assert.equal((await verify({ farmId: farms[1].id })).status(), 409);
  assert.equal((await post('care', occurrence, undefined, { ...scope, farmId: farms[1].id })).status(), 409);
  assert.equal((await post('care', occurrence, undefined, scope)).status(), 200);
  assert.deepEqual(await (await verify()).json(), { status: 'completed' });
  assert.equal((await post('care', occurrence, undefined, scope)).status(), 200);
  assert.equal((await post('care', { id: recurring.id, expectedDueDate: due.toISOString() })).status(), 409);
  assert.equal(await db.careCompletion.count({ where: { careItemId: recurring.id } }), 1);
  const following = (await db.vetItem.findUniqueOrThrow({ where: { id: recurring.id } })).nextDueDate;
  assert.ok(following > new Date());
  assert.deepEqual(await (await verify({ expectedDueDate: following.toISOString() })).json(), { status: 'retryable' });
  await page.reload();
  if (await page.locator('.sheet-later').count()) await page.locator('.sheet-later > summary').click();
  const next = button('Recurring care for Completion horse').first();
  await expect(next).toBeVisible();
  await expect(next).toBeEnabled();
  assert.deepEqual(errors, []);
  console.log('PASS: concurrent task saves, verified retry with original request ID after reload, recovery from a lost committed response, farm and care idempotency, occurrence scoping, authentication, farm selection, and origin boundaries.');
} finally {
  await browser?.close();
  await db.farm.deleteMany({ where: { id: { in: farms.map(farm => farm.id) } } });
  await db.user.deleteMany({ where: { id: { in: users } } });
  await db.$disconnect();
}
