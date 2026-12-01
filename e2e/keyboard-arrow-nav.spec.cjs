'use strict';
const { test, expect } = require('@playwright/test');

// Patch 146: keyboard arrows step through the points (up/down) and the days (left/right) on the computer.
test.beforeEach(async ({ page }) => {
  await page.goto('/index.html', { waitUntil:'domcontentloaded' });
  await expect(page.locator('#map.leaflet-container')).toBeAttached();
  await expect(page.locator('#schedule .stop').first()).toBeVisible();
});
const focused = page => page.locator('#schedule .stop.focused');

test('down and up step through the points and stop at the ends', async ({ page }) => {
  const total = Number((await page.locator('#point-nav-count').textContent()).match(/\d+/)[0]);
  expect(total).toBeGreaterThan(1);
  const count = page.locator('#point-nav-count');
  for (let i = 1; i <= total; i++) {
    await page.keyboard.press('ArrowDown');
    await expect(count).toHaveText(i + '/' + total);
    await expect(focused(page)).toHaveCount(1);
  }
  await page.keyboard.press('ArrowDown');
  await expect(count).toHaveText(total + '/' + total);
  await page.keyboard.press('ArrowUp');
  await expect(count).toHaveText((total - 1) + '/' + total);
  await expect(page.locator('#planner')).toBeVisible();
});

test('left is the next day and right the previous one', async ({ page }) => {
  const next = page.locator('#top-day-next'), caption = page.locator('#ronny-day-summary-caption');
  test.skip(await next.isDisabled(), 'the default trip has one day');
  await expect(caption).toHaveText('יום 1');
  await page.keyboard.press('ArrowLeft');
  const confirm = page.locator('.map-confirm-card');
  if (await confirm.count()) await confirm.locator('button', { hasText:'המשך' }).click();
  await expect(caption).toHaveText('יום 2');
  await page.keyboard.press('ArrowRight');
  if (await confirm.count()) await confirm.locator('button', { hasText:'המשך' }).click();
  await expect(caption).toHaveText('יום 1');
});

test('the focused map does not pan sideways on an arrow', async ({ page }) => {
  // Leaflet adds its own document key listener on focus; a probe added after it must not see the arrow.
  await page.locator('#map').focus();
  await page.evaluate(() => { window.__seen = []; document.addEventListener('keydown', e => window.__seen.push(e.key)); });
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('#point-nav-count')).toHaveText(/^1\//);
  await page.keyboard.press('h');
  expect(await page.evaluate(() => window.__seen)).toEqual(['h']);
});

test('arrows do nothing while typing, with a modifier, or with an open panel', async ({ page }) => {
  const count = page.locator('#point-nav-count'), before = await count.textContent();
  await page.locator('#trip-name').focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowLeft');
  await expect(count).toHaveText(before);
  await page.locator('#trip-name').blur();
  await page.keyboard.press('Control+ArrowDown');
  await expect(count).toHaveText(before);
  await page.locator('#rail-settings').click();
  await expect(page.locator('#drawer')).toHaveClass(/open/);
  await page.keyboard.press('ArrowDown');
  await expect(count).toHaveText(before);
  // The focus stays on a field of the closed drawer; that must not keep the arrows blocked.
  await page.locator('#drawer input:visible, #drawer select:visible').first().focus();
  await page.keyboard.press('Escape');
  await expect(page.locator('#drawer')).not.toHaveClass(/open/);
  await page.keyboard.press('ArrowDown');
  await expect(count).toHaveText(/^1\//);
});

// Patch 148: clicking around the map must not switch the arrows off.
const marker = page => page.locator('.leaflet-marker-icon:has(.point-pin)').first();

test('arrows step on from a point clicked on the map, and its edits are saved', async ({ page }) => {
  await marker(page).click({ force:true });
  await expect(page.locator('#point-quick')).toHaveClass(/open/);
  await expect(page.locator('#point-nav-count')).toHaveText(/^1\//);
  // Inside a field of the card the arrows still belong to the field.
  await page.locator('#quick-name').fill('נקודה שנערכה');
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('#point-nav-count')).toHaveText(/^1\//);
  await page.locator('#quick-name').blur();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('#point-nav-count')).toHaveText(/^2\//);
  await expect(page.locator('#point-quick')).not.toHaveClass(/open/);
  await expect(page.locator('#schedule')).toContainText('נקודה שנערכה');
});

test('left from an open point card moves to the next day and closes the card', async ({ page }) => {
  test.skip(await page.locator('#top-day-next').isDisabled(), 'the default trip has one day');
  await marker(page).click({ force:true });
  await expect(page.locator('#point-quick')).toHaveClass(/open/);
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('#ronny-day-summary-caption')).toHaveText('יום 2');
  await expect(page.locator('#point-quick')).not.toHaveClass(/open/);
});

test('the add-point menu does not block, but a started point draft does', async ({ page }) => {
  const menu = page.locator('#map-context'), count = page.locator('#point-nav-count');
  const open = () => page.evaluate(() => document.querySelector('#panel-add').click());
  await open();
  await expect(menu).toHaveAttribute('data-wizard-step', 'intent');
  await page.keyboard.press('ArrowDown');
  await expect(count).toHaveText(/^1[/]/);
  await expect(menu).not.toHaveClass(/open/);
  // A moving map closes the menu, so retry until the fly-to of the step above is over.
  await expect(async () => {
    await open();
    await menu.locator('[data-wizard-choice="stop"]').click({ timeout:1500 });
    await page.waitForTimeout(400);
    await expect(menu).toHaveAttribute('data-wizard-step', 'type', { timeout:500 });
  }).toPass();
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(300);
  await expect(count).toHaveText(/^1[/]/);
  await expect(menu).toHaveClass(/open/);
});

test('switching the base map with the mouse leaves left/right to the days', async ({ page }) => {
  test.skip(await page.locator('#top-day-next').isDisabled(), 'the default trip has one day');
  await page.locator('#map-base-switch [data-map-base]').last().click();
  const style = await page.locator('#map-base-switch').getAttribute('data-style');
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('#ronny-day-summary-caption')).toHaveText('יום 2');
  await expect(page.locator('#map-base-switch')).toHaveAttribute('data-style', style);
});
