import { expect, test } from '@playwright/test';
import { polarToPoint } from '../../js/board.js';
import { AUTHOR, VERSION } from '../../js/version.js';
import { CALIBRATION_MARKS } from '../../js/vision/calibration.js';

const score = (page, name) =>
  page.locator('.player', { hasText: name }).locator('.figure');
const press = (page, name) => page.getByRole('button', { name, exact: true }).click();

async function startGame(page, ...names) {
  await page.goto('/');
  for (const name of names) {
    await page.getByLabel('Player name').fill(name);
    await press(page, 'Add');
  }
  await press(page, 'Start game');
}

test('scoring by hand, correction, undo and reload', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await startGame(page, 'Matti', 'Liisa');

  await expect(page.locator('.app-header')).toContainText(`v${VERSION} By ${AUTHOR}`);
  await press(page, '3x');
  await press(page, '20');
  await press(page, '5');
  await expect(score(page, 'Matti')).toHaveText('436');
  await press(page, 'Bull 50');
  await expect(score(page, 'Matti')).toHaveText('386');
  await expect(page.getByText('Liisa to throw')).toBeVisible();

  await press(page, 'Correct 5');
  await press(page, 'Minibull 25');
  await expect(score(page, 'Matti')).toHaveText('366');

  await press(page, '2x');
  await press(page, '13');
  await expect(score(page, 'Liisa')).toHaveText('475');
  await page.screenshot({ path: 'test-results/desktop.png' });
  await press(page, 'Undo');
  await expect(score(page, 'Liisa')).toHaveText('501');

  await page.reload();
  await expect(score(page, 'Matti')).toHaveText('366');
  expect(errors).toEqual([]);
});

test('scoring from the board picture', async ({ page }) => {
  await startGame(page, 'Matti');
  await page.getByText('Score on the board').click();
  const board = page.locator('.board');
  await board.scrollIntoViewIfNeeded();
  const box = await board.boundingBox();
  const treble20 = 0.5 - 103 / 451;
  await board.click({ position: { x: box.width / 2, y: box.height * treble20 } });
  await expect(score(page, 'Matti')).toHaveText('441');
});

for (const game of ['X01', 'Cricket', 'Around the clock']) {
  test(`${game} fits a small phone without scrolling`, async ({ page }) => {
    const screen = { width: 360, height: 640 };
    await page.setViewportSize(screen);
    await page.goto('/');
    for (const name of ['Matti', 'Liisa']) {
      await page.getByLabel('Player name').fill(name);
      await press(page, 'Add');
    }
    await page.getByRole('radio', { name: game, exact: true }).check();
    await expect(page.locator('#app')).not.toContainText('false');
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(screen.width);
    await page.screenshot({ path: `test-results/setup-${game}.png`, fullPage: true });
    await press(page, 'Start game');
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    for (const number of ['20', '1', '1']) {
      await press(page, number);
    }
    await page.screenshot({ path: `test-results/phone-${game}.png` });
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width).toBeLessThanOrEqual(screen.width);
    const bottom = await page
      .getByRole('button', { name: 'Undo' })
      .evaluate((button) => button.getBoundingClientRect().bottom + window.scrollY);
    expect(bottom).toBeLessThanOrEqual(screen.height);
  });
}

test('results are spoken unless the sound is off', async ({ page }) => {
  await page.addInitScript(() => {
    window.spoken = [];
    window.speechSynthesis.speak = (utterance) => window.spoken.push(utterance.text);
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  await page.screenshot({ path: 'test-results/setup-desktop.png' });
  await startGame(page, 'Matti', 'Liisa');
  await press(page, '3x');
  for (const number of ['20', '5', '1']) {
    await press(page, number);
  }
  await press(page, 'Sound on');
  await press(page, 'End turn');
  await press(page, 'Sound off');
  await press(page, 'End turn');
  expect(await page.evaluate(() => window.spoken)).toEqual(['66', 'No score']);
});

test('a checkout is suggested and follows the darts', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/');
  await page.getByLabel('Player name').fill('Matti');
  await press(page, 'Add');
  await page.getByRole('radio', { name: '170', exact: true }).check();
  await press(page, 'Start game');
  const hint = page.locator('.hint');
  await expect(hint).toHaveText('Checkout T20 T20 Bull');
  await page.screenshot({ path: 'test-results/checkout.png' });
  await press(page, '2x');
  await page.screenshot({ path: 'test-results/double.png' });
  await press(page, '3x');
  await page.screenshot({ path: 'test-results/treble.png' });
  await press(page, '20');
  await expect(hint).toHaveText('Checkout T20 Bull');
  await press(page, '5');
  await expect(hint).toHaveText('');
});

test('the winner is announced', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Player name').fill('Matti');
  await press(page, 'Add');
  await page.getByRole('radio', { name: '101', exact: true }).check();
  await press(page, 'Start game');
  await press(page, '3x');
  await press(page, '17');
  await press(page, 'Bull 50');
  await expect(page.getByText('Matti wins!')).toBeVisible();
  await page.screenshot({ path: 'test-results/winner.png' });
  await press(page, 'Play again');
  await expect(score(page, 'Matti')).toHaveText('101');
});

test('works offline after the first visit', async ({ page, context, browserName }) => {
  test.skip(
    browserName !== 'chromium',
    'Playwright supports service workers in Chromium',
  );
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.reload();
  await startGame(page, 'Matti');
  await press(page, '20');
  await expect(score(page, 'Matti')).toHaveText('481');
});

/** Board millimetres to a position in the simulated 1280 x 720 picture, seen at a slant. */
const SKEW = { a: 1.5, b: 0.15, c: -0.2, d: 1.75, x: 640, y: 350 };
const toPicture = ({ x, y }) => ({
  x: SKEW.a * x + SKEW.c * y + SKEW.x,
  y: SKEW.b * x + SKEW.d * y + SKEW.y,
});

/** Replaces the camera with a canvas that shows a board and the darts in window.sceneDarts. */
function installFakeCamera(isColored) {
  window.sceneDarts = [];
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  const context = canvas.getContext('2d');
  const fillCircle = (radius, color) => {
    context.fillStyle = color;
    context.beginPath();
    context.arc(0, 0, radius, 0, Math.PI * 2);
    context.fill();
  };
  const fillSectors = (radius, even, odd) => {
    for (let i = 0; i < 20; i += 1) {
      const start = ((i * 18 - 99) * Math.PI) / 180;
      context.fillStyle = i % 2 ? odd : even;
      context.beginPath();
      context.moveTo(0, 0);
      context.arc(0, 0, radius, start, start + Math.PI / 10);
      context.fill();
    }
  };
  const draw = () => {
    context.fillStyle = '#555';
    context.fillRect(0, 0, 1280, 720);
    context.save();
    context.transform(1.5, 0.15, -0.2, 1.75, 640, 350);
    const [even, odd] = isColored ? ['#af282d', '#196941'] : ['#1c1c1c', '#e9d9b0'];
    fillCircle(225, '#1c1c1c');
    fillSectors(170, even, odd);
    fillSectors(162, '#1c1c1c', '#e9d9b0');
    fillSectors(107, even, odd);
    fillSectors(99, '#1c1c1c', '#e9d9b0');
    fillCircle(15.9, odd);
    fillCircle(6.35, even);
    context.restore();
    for (const { x, y } of window.sceneDarts) {
      context.strokeStyle = '#3a78ff';
      context.lineCap = 'butt';
      context.lineWidth = 6;
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x + 90, y - 70);
      context.stroke();
      context.lineWidth = 30;
      context.beginPath();
      context.moveTo(x + 90, y - 70);
      context.lineTo(x + 130, y - 101);
      context.stroke();
    }
    requestAnimationFrame(draw);
  };
  draw();
  navigator.mediaDevices.getUserMedia = async () => canvas.captureStream(30);
}

test('camera: calibrate by hand, score three darts, take out, miss', async ({ page }) => {
  await page.addInitScript(installFakeCamera, false);
  await page.setViewportSize({ width: 1300, height: 1400 });
  await startGame(page, 'Matti', 'Liisa');
  await press(page, 'Start camera');
  await expect(page.getByRole('button', { name: 'Alignment done' })).toBeVisible();
  await expect(page.locator('.camera-status')).toContainText('Board not found');
  const overlay = page.locator('.overlay');
  await overlay.scrollIntoViewIfNeeded();

  const { width, height, ...corner } = await overlay.boundingBox();
  for (const mark of CALIBRATION_MARKS) {
    // Same default position as in defaultHandles.
    const from = {
      x: 0.5 + ((mark.board.x / 170) * 0.38) / (16 / 9),
      y: 0.5 + (mark.board.y / 170) * 0.38,
    };
    const to = toPicture(mark.board);
    await page.mouse.move(corner.x + from.x * width, corner.y + from.y * height);
    await page.mouse.down();
    await page.mouse.move(
      corner.x + (to.x / 1280) * width,
      corner.y + (to.y / 720) * height,
      {
        steps: 4,
      },
    );
    await page.mouse.up();
  }
  await press(page, 'Alignment done');
  const status = page.locator('.camera-status');
  await expect(status).toContainText('Ready');

  const setDarts = (darts) =>
    page.evaluate((scene) => {
      window.sceneDarts = scene;
    }, darts.map(toPicture));
  const treble20 = polarToPoint(103, 0);
  const double11 = polarToPoint(166, 270);
  const single3 = polarToPoint(130, 180);

  await setDarts([treble20]);
  await expect(score(page, 'Matti')).toHaveText('441');
  await setDarts([treble20, double11]);
  await expect(score(page, 'Matti')).toHaveText('419');
  await setDarts([treble20, double11, single3]);
  await expect(score(page, 'Matti')).toHaveText('416');
  await expect(status).toContainText('Pull');
  await page.screenshot({ path: 'test-results/camera.png' });

  await setDarts([]);
  await expect(status).toContainText('Ready');
  await expect(score(page, 'Liisa')).toHaveText('501');
  await setDarts([single3]);
  await expect(score(page, 'Liisa')).toHaveText('498');
  await setDarts([]);
  await expect(page.getByText('Matti to throw')).toBeVisible();
});

test('camera: finds a coloured board by itself', async ({ page }) => {
  await page.addInitScript(installFakeCamera, true);
  await page.setViewportSize({ width: 1300, height: 1200 });
  await startGame(page, 'Matti', 'Liisa');
  await press(page, 'Start camera');
  const status = page.locator('.camera-status');
  await expect(status).toContainText('Board found');
  await page.screenshot({ path: 'test-results/found.png' });
  await press(page, 'Alignment done');
  await expect(status).toContainText('Ready');
  await page.evaluate(
    (darts) => {
      window.sceneDarts = darts;
    },
    [toPicture(polarToPoint(103, 0))],
  );
  await expect(score(page, 'Matti')).toHaveText('441');
});
