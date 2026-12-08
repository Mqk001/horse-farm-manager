import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { PrismaClient } from '@prisma/local-client';
import bcrypt from 'bcryptjs';

const require = createRequire(import.meta.url);
const modulePath = process.env.PLAYWRIGHT_MODULE_PATH ?? 'playwright';
const { chromium } = require(modulePath);
const { expect } = require(modulePath + '/test');
const base = process.env.TEST_BASE_URL ?? 'http://127.0.0.1:3188';
assert.ok(['127.0.0.1', 'localhost'].includes(new URL(base).hostname));
assert.ok(process.env.TEST_DATABASE_URL?.startsWith('file:/private/tmp/'));
const db = new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL } } });
const width = Number(process.env.TEST_VIEWPORT_WIDTH ?? 1440);
let browser, farm, user;

try {
  browser = await chromium.launch({
    headless: true,
    ...(process.env.TEST_CHROME_PATH ? { executablePath: process.env.TEST_CHROME_PATH } : {}),
  });
  const context = await browser.newContext({ viewport: { width, height: 950 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  const failures = [];
  page.on('pageerror', error => failures.push(error.message));

  const writes = [];
  page.on('request', request => { if (request.method() !== 'GET') writes.push(request.url()); });
  await page.goto(base);
  await expect(page.getByRole('heading', { name: 'Reinwell', exact: true })).toBeVisible();
  const sampleMap = page.getByRole('region', { name: 'Stable map', exact: true });
  await expect(sampleMap.getByText('Illustrative map', { exact: true })).toBeVisible();
  const northMarker = sampleMap.getByRole('button', { name: 'North Paddock', exact: true });
  await expect(northMarker).toHaveAttribute('aria-pressed', 'false');
  await northMarker.click();
  const northDetails = sampleMap.getByRole('region', { name: 'North Paddock details' });
  await expect(northDetails).toContainText('Fenced grass turnout');
  await expect(northDetails.getByRole('button', { name: /Complete sample task/ })).toHaveCount(0);
  await sampleMap.getByRole('button', { name: 'Care', exact: true }).click();
  await expect(northDetails.getByText('No sample care tasks here.')).toBeVisible();
  await northDetails.getByRole('button', { name: 'Close details', exact: true }).click();
  await sampleMap.getByRole('button', { name: 'Locations', exact: true }).click();
  await sampleMap.getByRole('button', { name: 'List view', exact: true }).click();
  await sampleMap.getByRole('button', { name: /South Pasture/ }).click();
  const sampleTask = page.getByRole('button', { name: 'Complete sample task: Walk the fence line' });
  await expect(sampleTask).toHaveCount(0);
  await page.getByRole('navigation', { name: 'Sample navigation' }).getByRole('button', { name: 'Care schedule' }).click();
  await expect(sampleTask).toBeVisible();
  await sampleTask.click();
  await expect(page.locator('[data-metric="done"]')).toHaveText(/Completed1/);
  await expect(page.getByRole('complementary', { name: 'Stable overview' }).getByRole('list').getByText('Walk the fence line')).toBeVisible();
  await page.getByRole('button', { name: 'Reset demo', exact: true }).click();
  await expect(sampleTask).toBeHidden();
  await expect(page.locator('[data-metric="done"]')).toHaveText(/Completed0/);
  assert.deepEqual(writes, [], 'Public demo never writes to the server');
  await page.route('**/media/stable-aerial*.webp', route => route.abort());
  await page.reload();
  await expect(page.getByText('Image unavailable · schematic view')).toBeVisible();
  await page.getByRole('button', { name: 'List view', exact: true }).click();
  await page.getByRole('button', { name: /South Pasture/ }).click();
  await expect(page.getByRole('region', { name: 'South Pasture details' })).toBeVisible();
  await page.unroute('**/media/stable-aerial*.webp');

  const suffix = `${Date.now()}-${width}`;
  farm = await db.farm.create({ data: { name: 'Stable map verification', code: `stable-map-${suffix}` } });
  user = await db.user.create({ data: {
    name: 'Stable map staff', email: `stable-map-${suffix}@example.test`,
    password: await bcrypt.hash('Test-map-321', 10), emailVerifiedAt: new Date(),
  } });
  const member = await db.farmMember.create({ data: { farmId: farm.id, userId: user.id, role: 'STAFF' } });
  await db.farmLayout.create({ data: { farmId: farm.id, version: 1 } });
  const zone = await db.farmZone.create({ data: {
    id: `water-${suffix}`, farmId: farm.id, name: 'Water Point', kind: 'WATER_POINT',
    x: 10, y: 15, width: 35, height: 25, status: 'OPEN', sortOrder: 0,
  } });
  await db.horse.create({ data: { farmId: farm.id, name: 'Map test horse', zoneId: zone.id } });
  const task = await db.farmTask.create({ data: {
    farmId: farm.id, title: 'Map water check', assignedMemberId: member.id, zoneId: zone.id, dueDate: new Date(),
  } });
  assert.equal((await context.request.post(base + '/api/auth/login', {
    headers: { origin: base }, data: { email: user.email, password: 'Test-map-321' },
  })).status(), 200);
  await context.addCookies([{ name: 'reinwell_farm', value: farm.id, url: base }]);
  await page.goto(base + '/dashboard');
  const map = page.getByRole('region', { name: 'Stable map', exact: true });
  const region = page.getByRole('region', { name: 'Water Point details' });
  await expect(map).toBeVisible();
  if (width < 760) {
    const taskTop = (await page.getByRole('region', { name: 'My tasks' }).boundingBox()).y;
    const mapTop = (await map.boundingBox()).y;
    assert.ok(taskTop < mapTop, 'Mobile workspace puts assigned work before the map');
  }
  await map.getByRole('button', { name: /^Water Point/ }).click();
  await expect(region).toBeVisible();
  await expect(region.getByRole('link', { name: 'Map test horse' })).toBeVisible();
  assert.equal(new URL(page.url()).searchParams.get('zone'), zone.id);
  await page.goBack();
  await expect(region).toBeHidden();
  await page.goForward();
  await expect(region).toBeVisible();

  await page.route('**/api/tasks/complete', route => route.request().method() === 'POST'
    ? route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: 'Test rejection.' }) })
    : route.continue(), { times: 1 });
  const complete = region.getByRole('button', { name: 'Mark Map water check complete' });
  await complete.click();
  await expect(region.getByRole('alert')).toContainText('Test rejection');
  await expect(complete).toBeEnabled();
  assert.equal((await db.farmTask.findUniqueOrThrow({ where: { id: task.id } })).completedAt, null);

  await complete.click();
  await expect(region.getByRole('status')).toHaveText('Completed');
  await expect(page.locator('[data-metric="done"]')).toHaveText(/Completed today1/);
  await expect(page.getByRole('button', { name: 'Complete Map water check', exact: true })).toBeHidden();
  assert.ok((await db.farmTask.findUniqueOrThrow({ where: { id: task.id } })).completedAt);
  await page.reload();
  await expect(region.getByRole('status')).toHaveText('Completed');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false);
  assert.deepEqual(failures, []);
  console.log(`PASS: public selection, reset and fallback; scoped workspace map, history, rejection, completion and reload at ${width}px.`);
} finally {
  await browser?.close();
  if (farm) await db.farm.delete({ where: { id: farm.id } });
  if (user) await db.user.delete({ where: { id: user.id } });
  await db.$disconnect();
}
