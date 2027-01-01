import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { polarToPoint } from '../../js/board.js';
import { AUTHOR, SOURCE_URL, VERSION } from '../../js/version.js';
import { CALIBRATION_MARKS } from '../../js/vision/calibration.js';

const score = (page, name) =>
  page.locator('.player', { hasText: name }).locator('.figure');
const press = (page, name) => page.getByRole('button', { name, exact: true }).click();

async function addPlayers(page, ...names) {
  await press(page, 'Add players');
  for (const name of names) {
    await page.getByLabel('Player name').fill(name);
    await press(page, 'Add');
  }
  await press(page, 'Done');
}

async function startGame(page, ...names) {
  await page.goto('/');
  await addPlayers(page, ...names);
  await press(page, 'Start game');
}

async function chooseRule(page, name) {
  await page.getByRole('button', { name: /^Rules/ }).click();
  await page.getByRole('radio', { name, exact: true }).check();
  await press(page, 'Done');
}

async function startCamera(page) {
  await press(page, 'Camera');
  await press(page, 'Start camera');
}

/** Nothing may be cut or need scrolling, neither the page nor any part of it. */
async function expectToFit(page) {
  const tooLarge = () =>
    page.evaluate(() => {
      const nameOf = (part) => part.className || part.tagName;
      const scrolling = [
        ...document.querySelectorAll(
          'html, .view, .stats-content, .notice, dialog[open] .dialog-content, .input-panel:not([inert]) > *',
        ),
      ].filter(
        (part) =>
          part.scrollHeight > part.clientHeight + 1 ||
          part.scrollWidth > part.clientWidth + 1,
      );
      // Measured by its parts, because large digits reach a little over their own line.
      const summary = document.querySelector('.summary');
      const end = summary?.getBoundingClientRect().bottom;
      const cut = [...(summary?.children ?? [])].filter(
        (part) => part.getBoundingClientRect().bottom > end + 1,
      );
      return [...scrolling, ...cut].map(nameOf);
    });
  await expect.poll(tooLarge).toEqual([]);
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
  await press(page, 'Board');
  const board = page.locator('.board');
  const { width, height } = await board.boundingBox();
  const millimetre = Math.min(width, height) / 451;
  // Beside the round board is not a miss.
  await board.click({
    position: { x: width / 2 - 220 * millimetre, y: height / 2 - 220 * millimetre },
  });
  await board.click({ position: { x: width / 2, y: height / 2 - 103 * millimetre } });
  await expect(score(page, 'Matti')).toHaveText('441');
  await expect(page.getByText('Matti to throw')).toBeVisible();
  await expect(page.locator('.darts .dart:not(.empty)')).toHaveCount(1);
});

/** The smallest phone that is still common, without and with the bars of the browser. */
const SCREENS = {
  'a small phone': { width: 360, height: 640 },
  'a small phone with browser bars': { width: 360, height: 560 },
  'a phone on its side': { width: 740, height: 320 },
  'a larger phone on its side': { width: 844, height: 390 },
  'a laptop': { width: 1280, height: 720 },
};
const MANY_PLAYERS = [
  'Matti',
  'Liisa',
  'Anna',
  'Ben',
  'Eve',
  'Frank',
  'Christopher',
  'Maximilian',
];
const GAMES = ['X01', 'Cricket', 'Around the clock', 'Target practice'];

for (const [screenName, screen] of Object.entries(SCREENS)) {
  test(`every view of a game fits ${screenName}`, async ({ page }) => {
    page.on('dialog', (dialog) => dialog.accept());
    await page.setViewportSize(screen);
    await page.goto('/');
    await expectToFit(page);
    await addPlayers(page, 'Matti', 'Liisa');
    for (const playerCount of [2, MANY_PLAYERS.length]) {
      if (playerCount > 2) {
        await page.getByRole('button', { name: /^Players/ }).click();
        for (const name of MANY_PLAYERS.slice(2)) {
          await page.getByLabel('Player name').fill(name);
          await press(page, 'Add');
        }
        await expectToFit(page);
        await press(page, 'Done');
      }
      for (const game of GAMES) {
        await page.getByRole('radio', { name: game, exact: true }).check();
        await expectToFit(page);
        await page.getByRole('button', { name: /^Rules/ }).click();
        await expectToFit(page);
        await press(page, 'Done');
        await press(page, 'Start game');
        for (const number of ['20', '1', '1', '5']) {
          await press(page, number);
          await expectToFit(page);
        }
        for (const tab of ['Board', 'Camera', 'Numbers']) {
          await press(page, tab);
          await expectToFit(page);
        }
        await press(page, 'End game');
      }
    }
  });

  test(`settings and statistics fit ${screenName}`, async ({ page }) => {
    await page.setViewportSize(screen);
    await page.goto('/');
    await saveLongHistory(page);
    await press(page, 'Statistics');
    for (const tab of ['Figures', 'Curve', 'Matches', 'Tips']) {
      await press(page, tab);
      await expectToFit(page);
    }
    await press(page, 'Export');
    await expectToFit(page);
    await press(page, 'Done');
    await press(page, 'Back');
    await addPlayers(page, 'Matti');
    await press(page, 'Start game');
    await press(page, 'Settings');
    await expectToFit(page);
    await press(page, 'Pictures of difficult darts');
    await expectToFit(page);
  });
}

test('earlier players are offered, in pages if there are many', async ({ page }) => {
  await page.setViewportSize(SCREENS['a small phone with browser bars']);
  await page.goto('/');
  const names = Array.from({ length: 20 }, (_, index) => `Player ${index + 1}`);
  await page.evaluate(
    (known) => localStorage.setItem('dartdog:names', JSON.stringify(known)),
    names,
  );
  await page.reload();
  await press(page, 'Add players');
  await press(page, '+ Player 1');
  await expect(page.getByRole('button', { name: 'Remove Player 1' })).toBeVisible();
  const last = page.getByRole('button', { name: '+ Player 20' });
  const next = page.getByRole('button', { name: 'Next page' });
  while (await next.isEnabled()) {
    await next.click();
  }
  await last.click();
  await expectToFit(page);
  await press(page, 'Done');
  await expect(page.getByRole('button', { name: /^Players/ })).toContainText(
    'Player 1, Player 20',
  );
});

test('a checkout is suggested and follows the darts', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/');
  await addPlayers(page, 'Matti');
  await chooseRule(page, '170');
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
  await addPlayers(page, 'Matti');
  await chooseRule(page, '101');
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

/** The picture of a camera 45 degrees to the side; `height` is millimetres out from the board. */
function toPicture({ x, y }, height = 0) {
  const DISTANCE = 700;
  const FOCAL = 1067;
  const { SQRT1_2 } = Math;
  const depth = DISTANCE + (x - height) * SQRT1_2;
  return {
    x: 640 + (FOCAL * (x + height) * SQRT1_2) / depth,
    y: 360 + (FOCAL * y) / depth,
  };
}

/** Replaces the camera with a canvas: a board, window.sceneDarts, and a hand if there is one. */
function installFakeCamera(isColored) {
  window.sceneDarts = [];
  window.sceneHasHand = false;
  window.cameraShift = 0;
  window.cameraTurn = 0;
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  const context = canvas.getContext('2d');
  const fillArc = (radius, start, end, color) => {
    const STEPS = 60;
    context.fillStyle = color;
    context.beginPath();
    const centre = toPicture({ x: 0, y: 0 });
    context.moveTo(centre.x, centre.y);
    for (let i = 0; i <= STEPS; i += 1) {
      const angle = start + ((end - start) * i) / STEPS;
      const { x, y } = toPicture({
        x: radius * Math.cos(angle),
        y: radius * Math.sin(angle),
      });
      context.lineTo(x, y);
    }
    context.fill();
  };
  const fillCircle = (radius, color) => fillArc(radius, 0, Math.PI * 2, color);
  const fillSectors = (radius, even, odd) => {
    for (let i = 0; i < 20; i += 1) {
      const start = ((i * 18 - 99) * Math.PI) / 180;
      fillArc(radius, start, start + Math.PI / 10, i % 2 ? odd : even);
    }
  };
  const drawPart = (dart, from, to, width) => {
    const start = toPicture(dart, from);
    const end = toPicture(dart, to);
    context.strokeStyle = '#3a78ff';
    context.lineWidth = width;
    context.beginPath();
    context.moveTo(start.x, start.y);
    context.lineTo(end.x, end.y);
    context.stroke();
  };
  // A turned phone gives a picture of another shape.
  window.turnPhone = () => Object.assign(canvas, { width: 720, height: 1280 });
  const draw = () => {
    context.resetTransform();
    context.fillStyle = '#555';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.translate((canvas.width - 1280) / 2, (canvas.height - 720) / 2);
    context.translate(window.cameraShift, 0);
    context.rotate(window.cameraTurn);
    const [even, odd] = isColored ? ['#af282d', '#196941'] : ['#1c1c1c', '#e9d9b0'];
    fillCircle(225, '#1c1c1c');
    fillSectors(170, even, odd);
    fillSectors(162, '#1c1c1c', '#e9d9b0');
    fillSectors(107, even, odd);
    fillSectors(99, '#1c1c1c', '#e9d9b0');
    fillCircle(15.9, odd);
    fillCircle(6.35, even);
    for (const dart of window.sceneDarts) {
      drawPart(dart, 0, 30, 3);
      drawPart(dart, 30, 110, 9);
      drawPart(dart, 110, 145, 36);
    }
    if (window.sceneHasHand) {
      context.fillStyle = '#c89678';
      context.fillRect(500, 200, 250, 300);
    }
    requestAnimationFrame(draw);
  };
  draw();
  navigator.mediaDevices.getUserMedia = async () => canvas.captureStream(30);
}

const useFakeCamera = (page, isColored) =>
  page.addInitScript({
    content: `${toPicture}\n(${installFakeCamera})(${isColored});`,
  });

const setScene = (page, darts, hasHand = false) =>
  page.evaluate(
    ([sceneDarts, sceneHasHand]) => Object.assign(window, { sceneDarts, sceneHasHand }),
    [darts, hasHand],
  );

test('camera: calibrate by hand, score three darts, take out, miss', async ({ page }) => {
  await useFakeCamera(page, false);
  await page.setViewportSize({ width: 1300, height: 1400 });
  await startGame(page, 'Matti', 'Liisa');
  await startCamera(page);
  await expect(page.getByRole('button', { name: 'Alignment done' })).toBeVisible();
  await expect(page.locator('.camera-status')).toContainText('Board not found');
  const overlay = page.locator('.overlay');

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

  const setDarts = (darts) => setScene(page, darts);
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
  await setScene(page, [], true);
  await expect(status).toContainText('The board is not seen');
  await setDarts([]);
  await expect(page.getByText('Matti to throw')).toBeVisible();
  await expect(page.getByText('A dart was not seen')).toBeVisible();
  const question = page.locator('.question');
  await question.getByRole('button', { name: 'Miss' }).click();
  await expect(score(page, 'Liisa')).toHaveText('498');
});

test('camera: asks about an unclear dart, and a fallen dart scores nothing', async ({
  page,
}) => {
  await useFakeCamera(page, true);
  await startGame(page, 'Matti', 'Liisa');
  await startCamera(page);
  const status = page.locator('.camera-status');
  await expect(status).toContainText('Board found');
  await press(page, 'Alignment done');
  await expect(status).toContainText('Ready');

  // The wire is at 9 degrees.
  const between20And1 = polarToPoint(130, 8.6);
  const single3 = polarToPoint(130, 180);
  await setScene(page, [between20And1]);
  const question = page.locator('.question');
  await expect(question).toContainText('hard to see');
  await page.screenshot({ path: 'test-results/question.png' });
  await question.getByRole('button', { name: '20', exact: true }).click();
  await expect(score(page, 'Matti')).toHaveText('481');
  await expect(question).toHaveCount(0);

  await setScene(page, [between20And1, single3]);
  await expect(score(page, 'Matti')).toHaveText('478');
  await setScene(page, [single3]);
  await expect(question).toContainText('20 fell out');
  await expect(score(page, 'Matti')).toHaveText('498');
  // The numbers are shown only for the correction.
  await question.getByRole('button', { name: 'Other' }).click();
  await press(page, '5');
  await expect(score(page, 'Matti')).toHaveText('493');
  await expect(page.getByRole('button', { name: 'Camera' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(question).toHaveCount(0);
});

test('camera: finds a coloured board by itself and calls the darts', async ({ page }) => {
  await page.addInitScript(() => {
    window.spoken = [];
    window.speechSynthesis.speak = (utterance) => window.spoken.push(utterance.text);
  });
  await useFakeCamera(page, true);
  await page.setViewportSize({ width: 1300, height: 1200 });
  await startGame(page, 'Matti', 'Liisa');
  await startCamera(page);
  const status = page.locator('.camera-status');
  await expect(status).toContainText('Board found');
  await page.screenshot({ path: 'test-results/found.png' });
  await press(page, 'Alignment done');
  await expect(status).toContainText('Ready');
  await setScene(page, [polarToPoint(103, 0)]);
  await expect(score(page, 'Matti')).toHaveText('441');
  await press(page, 'Numbers');
  await press(page, '5');
  await press(page, 'Camera');
  await press(page, 'Sound on');
  await press(page, 'Sound off');
  // Only the dart seen by the camera is called, not the one entered by hand.
  expect(await page.evaluate(() => window.spoken)).toEqual(['Treble 20']);
});

test('camera: saves pictures of unclear and wrong darts only when allowed', async ({
  page,
}) => {
  await useFakeCamera(page, true);
  await startGame(page, 'Matti', 'Liisa');
  await startCamera(page);
  const status = page.locator('.camera-status');
  await expect(status).toContainText('Board found');
  await press(page, 'Alignment done');
  await expect(status).toContainText('Ready');

  const between20And1 = polarToPoint(130, 8.6);
  const single3 = polarToPoint(130, 180);
  const single11 = polarToPoint(130, 270);
  const question = page.locator('.question');
  await setScene(page, [between20And1]);
  await question.getByRole('button', { name: '20', exact: true }).click();
  await expect(score(page, 'Matti')).toHaveText('481');
  const openPictures = async () => {
    await press(page, 'Settings');
    await press(page, 'Pictures of difficult darts');
  };
  const closePictures = async () => {
    await page
      .getByRole('dialog', { name: 'Pictures' })
      .getByRole('button', { name: 'Done' })
      .click();
    await press(page, 'Done');
  };
  await openPictures();
  await expect(page.getByText('Darts saved: 0')).toBeVisible();
  await expect(page.getByLabel('Help improve DartDog')).not.toBeChecked();
  await page.getByLabel('Help improve DartDog').check();
  await closePictures();

  // A clear dart is not saved, but the one that is corrected is.
  await setScene(page, [between20And1, single3]);
  await expect(score(page, 'Matti')).toHaveText('478');
  await setScene(page, [between20And1, single3, single11]);
  await expect(score(page, 'Matti')).toHaveText('467');
  await press(page, 'Correct 11');
  await press(page, '14');
  await expect(score(page, 'Matti')).toHaveText('464');
  await expect(status).toContainText('Pull');
  await setScene(page, []);
  await expect(status).toContainText('Ready');
  await setScene(page, [between20And1]);
  await question.getByRole('button', { name: '1', exact: true }).click();
  await expect(score(page, 'Liisa')).toHaveText('500');

  // Saving goes on in the background, and the dialog counts the pictures only when it opens.
  const countSaved = () =>
    page.evaluate(async () => (await import('/js/samples/store.js')).countSamples());
  await expect.poll(countSaved).toBe(2);
  await openPictures();
  await expect(page.getByText('Darts saved: 2')).toBeVisible();
  // The test must not contact GitHub.
  await page
    .context()
    .route('https://github.com/**', (route) => route.fulfill({ body: '' }));
  const downloading = page.waitForEvent('download');
  const opening = page.context().waitForEvent('page');
  await press(page, 'Send on GitHub');
  const file = await (await downloading).path();
  const { samples } = JSON.parse(readFileSync(file, 'utf8'));
  expect(samples.map(({ result, checkedBy }) => [result, checkedBy])).toEqual([
    ['14', 'correction'],
    ['1', 'question'],
  ]);
  expect(samples[0].guess).toBe('11');
  expect(samples[0].after).toMatch(/^data:image\/jpeg;base64,/);
  expect(samples[0].after).not.toBe(samples[0].before);
  expect(samples[0].crop.width).toBeLessThan(samples[0].frame.width / 2);
  await opening;

  page.on('dialog', (dialog) => dialog.accept());
  await press(page, 'Delete pictures');
  await expect(page.getByText('Darts saved: 0')).toBeVisible();
});

test('camera: a bumped camera finds the board again and the game goes on', async ({
  page,
}) => {
  await useFakeCamera(page, true);
  await startGame(page, 'Matti', 'Liisa');
  await startCamera(page);
  const status = page.locator('.camera-status');
  await expect(status).toContainText('Board found');
  await press(page, 'Alignment done');
  await expect(status).toContainText('Ready');
  await setScene(page, [polarToPoint(103, 0)]);
  await expect(score(page, 'Matti')).toHaveText('441');
  await page.evaluate(() => Object.assign(window, { cameraShift: 45, cameraTurn: 0.03 }));
  await expect(status).toContainText('The camera moved');
  await expect(score(page, 'Matti')).toHaveText('441');
  await setScene(page, [polarToPoint(103, 0), polarToPoint(130, 180)]);
  await expect(score(page, 'Matti')).toHaveText('438');
});

const CAMERA_GAMES = ['X01', 'Cricket'].flatMap((game) =>
  [2, MANY_PLAYERS.length].map((playerCount) => ({ game, playerCount })),
);
for (const { game, playerCount } of CAMERA_GAMES) {
  test(`camera: ${game} fits a phone on its side with ${playerCount} players`, async ({
    page,
  }) => {
    await useFakeCamera(page, true);
    await page.setViewportSize(SCREENS['a phone on its side']);
    await page.goto('/');
    await addPlayers(page, ...MANY_PLAYERS.slice(0, playerCount));
    await page.getByRole('radio', { name: game, exact: true }).check();
    await press(page, 'Start game');
    await startCamera(page);
    await expect(page.locator('.camera-status')).toContainText('Board found');
    await expectToFit(page);
    await press(page, 'Alignment done');
    await expect(page.locator('.camera-status')).toContainText('Ready');
    await expectToFit(page);
    await setScene(page, [polarToPoint(103, 0)]);
    await expect(page.locator('.darts .dart').first()).toHaveText('T20');
    await expectToFit(page);
    await page.screenshot({ path: `test-results/side-${game}-${playerCount}.png` });
    // Much of the height of the screen, so that the board is easy to see.
    const { height } = await page.locator('.picture').boundingBox();
    expect(height).toBeGreaterThan(SCREENS['a phone on its side'].height * 0.65);
  });
}

test('camera: the picture is large on an upright phone', async ({ page }) => {
  await useFakeCamera(page, true);
  await page.setViewportSize(SCREENS['a small phone with browser bars']);
  await startGame(page, 'Matti', 'Liisa');
  await startCamera(page);
  await expect(page.locator('.camera-status')).toContainText('Board found');
  await press(page, 'Alignment done');
  await expect(page.locator('.camera-status')).toContainText('Ready');
  await expectToFit(page);
  await page.screenshot({ path: 'test-results/upright.png' });
  const { height } = await page.locator('.picture').boundingBox();
  expect(height).toBeGreaterThan(
    SCREENS['a small phone with browser bars'].height * 0.33,
  );
});

test('camera: a dart that was not seen is added by hand, and the next player is called', async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.spoken = [];
    window.speechSynthesis.speak = (utterance) => window.spoken.push(utterance.text);
  });
  await useFakeCamera(page, true);
  await startGame(page, 'Matti', 'Liisa');
  await startCamera(page);
  const status = page.locator('.camera-status');
  await expect(status).toContainText('Board found');
  await press(page, 'Alignment done');
  await expect(status).toContainText('Ready');
  const cameraTab = page.getByRole('button', { name: 'Camera' });
  for (const add of ['Add dart', 'Add dart 2', 'Add dart 3']) {
    await press(page, add);
    await expect(page.getByText('Enter the missing dart')).toBeVisible();
    await press(page, '20');
    await expect(cameraTab).toHaveAttribute('aria-pressed', 'true');
  }
  await expect(score(page, 'Matti')).toHaveText('441');
  expect(await page.evaluate(() => window.spoken)).toEqual(['60. Next Liisa.']);
});

test('camera: a turned phone looks for the board again, whatever is shown', async ({
  page,
}) => {
  await useFakeCamera(page, true);
  await startGame(page, 'Matti', 'Liisa');
  await startCamera(page);
  const status = page.locator('.camera-status');
  await expect(status).toContainText('Board found');
  await press(page, 'Alignment done');
  await expect(status).toContainText('Ready');
  await press(page, 'Numbers');
  await page.evaluate(() => window.turnPhone());
  await expect(status).toContainText('Board found');
  await press(page, 'Alignment done');
  await expect(status).toContainText('Ready');
  await expect(page.getByRole('button', { name: 'Numbers' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await setScene(page, [polarToPoint(103, 0)]);
  await expect(score(page, 'Matti')).toHaveText('441');
});

test('camera: the lines stay round when the phone is turned and no board is found', async ({
  page,
}) => {
  await useFakeCamera(page, false);
  await startGame(page, 'Matti', 'Liisa');
  await startCamera(page);
  const status = page.locator('.camera-status');
  /** Width of the marked board divided by its height, as seen in the picture. */
  const shapeOfMarks = async () => {
    await expect(status).toContainText('Board not found');
    await press(page, 'Alignment done');
    await expect(status).toContainText('Ready');
    return page.evaluate(() => {
      const saved = JSON.parse(localStorage.getItem('dartdog:calibration'));
      const size = (key) => {
        const values = saved.handles.map((handle) => handle[key]);
        return Math.max(...values) - Math.min(...values);
      };
      return (size('x') * saved.ratio) / size('y');
    });
  };
  expect(await shapeOfMarks()).toBeCloseTo(1, 2);
  // Aligning again keeps the marks where they were, although the picture was zoomed.
  await press(page, 'Align');
  expect(await shapeOfMarks()).toBeCloseTo(1, 2);
  await page.evaluate(() => window.turnPhone());
  expect(await shapeOfMarks()).toBeCloseTo(1, 2);
});

test('entries by hand tick and vibrate until that is turned off', async ({ page }) => {
  await page.addInitScript(() => {
    window.ticks = 0;
    window.vibrations = 0;
    const { start } = AudioBufferSourceNode.prototype;
    AudioBufferSourceNode.prototype.start = function countedStart(...times) {
      window.ticks += 1;
      return start.apply(this, times);
    };
    Object.defineProperty(navigator, 'vibrate', {
      value: () => {
        window.vibrations += 1;
        return true;
      },
    });
  });
  const counts = () => page.evaluate(() => [window.ticks, window.vibrations]);
  await startGame(page, 'Matti', 'Liisa');
  await press(page, '20');
  expect(await counts()).toEqual([1, 1]);
  await press(page, 'Settings');
  await page.getByLabel('Tap sound').uncheck();
  await page.getByLabel('Vibration').uncheck();
  await press(page, 'Done');
  const [ticks, vibrations] = await counts();
  await press(page, '5');
  expect(await counts()).toEqual([ticks, vibrations]);
  await page.reload();
  await press(page, 'Settings');
  await expect(page.getByLabel('Tap sound')).not.toBeChecked();
});

test('target practice: hits are counted and saved for the target', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  page.on('dialog', (dialog) => dialog.accept());
  await page.goto('/');
  await addPlayers(page, 'Anna');
  await page.getByLabel('Target practice').check();
  await page.getByRole('button', { name: /^Rules/ }).click();
  await expect(page.getByText('Hits to finish')).toBeVisible();
  await expect(page.getByText('Legs to win')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/practice-setup.png' });
  await press(page, 'Done');
  await press(page, 'Start game');
  await press(page, '3x');
  await press(page, '20');
  await press(page, '20');
  await press(page, '5');
  await expect(page.locator('.figure')).toHaveText('1/3');
  await expect(page.locator('.hint')).toHaveText('Aim for: T20');
  await page.screenshot({ path: 'test-results/practice.png' });
  await press(page, 'End game');
  await press(page, 'Statistics');
  await expect(page.getByLabel('Game')).toHaveValue('Target practice: T20');
  await expect(page.getByText('1 of 3')).toBeVisible();
  await page.screenshot({ path: 'test-results/practice-stats.png', fullPage: true });
});

test('a 180 is celebrated without stopping the game', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await startGame(page, 'Matti', 'Liisa');
  for (let dart = 0; dart < 3; dart += 1) {
    await press(page, '3x');
    await press(page, '20');
  }
  const celebration = page.locator('.celebration');
  await expect(celebration).toContainText('180!');
  await page.screenshot({ path: 'test-results/maximum.png' });
  await press(page, '20');
  await expect(celebration).toBeEmpty();
  await press(page, '5');
  await press(page, '1');
  await expect(celebration).toContainText('Bed and Breakfast');
  await page.screenshot({ path: 'test-results/breakfast.png' });
  await press(page, 'Undo');
  await expect(celebration).toBeEmpty();
});

test('statistics: a finished match is saved, shown and exported', async ({ page }) => {
  await page.goto('/');
  await addPlayers(page, 'Matti');
  await chooseRule(page, '101');
  await press(page, 'Start game');
  for (let round = 0; round < 2; round += 1) {
    await press(page, '3x');
    await press(page, '17');
    await press(page, 'Bull 50');
    if (round === 0) {
      await press(page, 'Play again');
    }
  }
  await press(page, 'End game');
  await press(page, 'Statistics');
  const tile = (label) => page.locator('.tiles > div', { hasText: label });
  await expect(tile('Matches')).toContainText('2');
  await expect(tile('Best checkout')).toContainText('101');
  await expect(tile('Best leg of 101')).toContainText('2 darts');
  await press(page, 'Curve');
  await expect(page.locator('.trend .match')).toHaveCount(2);

  const downloading = page.waitForEvent('download');
  await press(page, 'Export');
  await press(page, 'Spreadsheet (CSV)');
  expect((await downloading).suggestedFilename()).toBe('dartdog.csv');
  await press(page, 'Done');

  await press(page, 'Back');
  await expect(page.getByRole('button', { name: /^Players/ })).toContainText('Matti');
});

async function saveLongHistory(page) {
  await page.evaluate(() => {
    const history = Array.from({ length: 30 }, (_, index) => ({
      startedAt: new Date(Date.UTC(2027, 0, index + 1)).toISOString(),
      config: {
        players: ['Matti', 'Liisa'],
        gameId: 'x01',
        options: { startScore: 501, inRule: 'straight', outRule: 'double' },
        legsToWin: 1,
        setsToWin: 1,
      },
      darts: Array(10)
        .fill(index % 3 ? '20 5 T20 20 1 1' : '20 5 5 20 1 1')
        .join(' '),
    }));
    localStorage.setItem('dartdog:history', JSON.stringify(history));
  });
}

test('statistics: a long history can be browsed on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/');
  await saveLongHistory(page);
  await press(page, 'Statistics');
  await press(page, 'Matches');
  await expect(page.locator('tbody')).toContainText('30 Jan 2027');
  const next = page.getByRole('button', { name: 'Next page' });
  while (await next.isEnabled()) {
    await next.click();
  }
  await expect(page.locator('tbody')).toContainText('1 Jan 2027');
  await press(page, 'Curve');
  await page.screenshot({ path: 'test-results/stats.png' });
  await page.locator('.trend').hover({ position: { x: 100, y: 60 } });
  await expect(page.locator('.readout')).toContainText('Jan 2027');
  await press(page, 'Tips');
  const content = page.locator('.stats-content');
  await expect(content).toContainText('drift to the left');
  await page.getByLabel('Player').selectOption('Liisa');
  await expect(content).not.toContainText('left');
});

test('the first page shows the author, the source and the license', async ({ page }) => {
  await page.goto('/');
  const footer = page.locator('footer');
  await expect(
    footer.getByRole('link', { name: `DartDog by ${AUTHOR}` }),
  ).toHaveAttribute('href', SOURCE_URL);
  await expect(footer).toContainText('GPLv3');
  await expect(footer).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: 'test-results/footer.png' });
});
