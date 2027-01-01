import { areSoundsMuted, muteSounds } from '../sound.js';
import { load, save } from '../storage.js';
import { findBoard, rotateHandles } from '../vision/board-finder.js';
import {
  CALIBRATION_MARKS,
  defaultHandles,
  isValidHandles,
  mappingFromHandles,
} from '../vision/calibration.js';
import { project } from '../vision/homography.js';
import { isTooStraight } from '../vision/camera-pose.js';
import { Camera } from '../vision/camera.js';
import { DartTracker } from '../vision/tracker.js';
import { WHOLE_PICTURE, fromView, lensOf, toView, viewAround } from '../vision/zoom.js';
import { drawOverlay } from './camera-overlay.js';
import { h } from './dom.js';

const FRAME_INTERVAL_MS = 100;
/** Long enough to be read between the throws. */
const MOVED_NOTICE_MS = 6000;
/** A camera needs a moment to adjust its exposure, so the board is searched several times. */
const SEARCH_INTERVAL_MS = 400;
/** In time and not in attempts, so that a slow device does not keep the player waiting. */
const SEARCH_DURATION_MS = 2400;

const INTRODUCTION =
  'The camera sees where the darts hit and keeps the score. Place it firmly, 30–70 degrees to the ' +
  'side or above, with the whole board in view.';

const CALIBRATION_TEXT = {
  searching: 'Looking for the board…',
  found:
    'Board found. Check that the lines follow the wires and the 20 is right, then press Alignment done.',
  manual:
    'Drag the four orange points to the outer edge of the double ring, between the numbers shown.',
  straight:
    'Board found, but the camera is straight in front, where the flights hide the points. Move it at least 30 degrees to the side or above, then press Find board.',
  invalid: 'The points are in the wrong order. Drag them to the places shown.',
};

const STATUS_TEXT = {
  preparing: 'Learning the empty board. Keep it empty.',
  ready: 'Ready. Throw a dart.',
  moving: 'Movement at the board…',
  takeout: 'Pull the darts out.',
  blocked:
    'The board is not seen. Move away from the front of it, or turn the camera back if it has moved.',
  moved:
    'The camera moved, and the board was found again. If a dart was missed, enter it by hand.',
};

const ERROR_TEXT = {
  NotAllowedError: 'Camera access is blocked. Allow it in the browser settings.',
  NotFoundError: 'No camera found.',
  NotReadableError: 'Another program is using the camera.',
};

/**
 * Camera scoring: start, calibration and watching. Reports via onDart(hit, options, sighting), where
 * several options mean that the camera is not sure and `sighting` has the frames before and after, onFallen(index) when a seen dart drops from the board,
 * onTakeout(), and onBlocked() when something stays in front of the board. onActiveChange(isOn) and
 * onAligningChange(isAligning) tell what the panel shows: the alignment fills the whole screen.
 * onAddDart() when the player wants to enter a dart that was not seen.
 */
export function createCameraPanel({
  onDart,
  onFallen,
  onTakeout,
  onBlocked,
  onActiveChange,
  onAligningChange,
  onAddDart,
}) {
  const video = h('video', { muted: true, playsinline: true });
  // The attribute alone does not mute a video that is created from a script.
  video.muted = true;
  const overlay = h('canvas', { class: 'overlay' });
  const camera = new Camera(video);
  /** Shares of the part of the picture that the camera has zoomed to. */
  let handles = null;
  let tracker = null;
  let isCalibrating = false;
  let isVisitOpen = false;
  let tips = [];
  let timer = null;
  let searchTimer = null;
  let movedNoticeEnd = 0;
  /** The latest frame where nothing moved. */
  let stillFrame = null;

  const status = h('p', { class: 'camera-status', role: 'status' });
  const deviceSelect = h('select', {
    'aria-label': 'Camera',
    onchange: () => start(deviceSelect.value),
  });
  const startButton = button('Start camera', () => start(), 'primary');
  const stopButton = button('Turn off', stop);
  const calibrateButton = button('Align', calibrate);
  const searchButton = button('Find board', calibrate);
  const rotateButton = button('Turn the 20', turnBoard);
  const doneButton = button('Alignment done', finishCalibration, 'primary');
  const addButton = button('Add dart', onAddDart);
  const resetButton = button('Start over', resetTracker);
  const soundButton = button(soundLabel(), () => {
    muteSounds(!areSoundsMuted());
    soundButton.textContent = soundLabel();
  });
  const introduction = h('p', {}, INTRODUCTION);
  const picture = h('div', { class: 'picture' }, video, overlay);
  const element = h(
    'section',
    { class: 'camera', 'aria-label': 'Camera' },
    introduction,
    status,
    h('div', { class: 'picture-area' }, picture),
    h(
      'div',
      { class: 'camera-buttons' },
      startButton,
      doneButton,
      searchButton,
      rotateButton,
      addButton,
      calibrateButton,
      resetButton,
      soundButton,
      deviceSelect,
      stopButton,
    ),
  );

  async function start(deviceId) {
    if (!Camera.isSupported()) {
      showStatus('The camera works only over HTTPS or on localhost.');
      return;
    }
    stop();
    showStatus('Starting the camera…');
    try {
      await camera.start(deviceId);
      await listDevices();
    } catch (error) {
      console.warn('Camera start failed', error);
      stop();
      showStatus(ERROR_TEXT[error.name] ?? `The camera did not start: ${error.message}`);
      return;
    }
    showView();
    const saved = load('calibration');
    if (isValidHandles(saved?.handles) && saved.ratio === camera.ratio) {
      handles = saved.handles;
      finishCalibration();
    } else {
      handles = defaultHandles(camera.ratio);
      calibrate();
    }
  }

  /** `view` is the part of the whole picture to use. The handles stay where they are on the board. */
  function zoomTo(view) {
    const places = fromView(handles, camera.view);
    camera.zoomTo(view);
    handles = toView(places, view);
    showView();
  }

  function zoomToBoard() {
    zoomTo(WHOLE_PICTURE);
    const mapping = currentMapping();
    if (mapping) {
      zoomTo(viewAround(mapping, camera.width, camera.height));
    }
  }

  function showView() {
    const { view } = camera;
    overlay.width = camera.width;
    overlay.height = camera.height;
    picture.style.setProperty('--ratio', camera.width / camera.height);
    Object.assign(video.style, {
      width: `${100 / view.width}%`,
      height: `${100 / view.height}%`,
      left: `${(-100 * view.x) / view.width}%`,
      top: `${(-100 * view.y) / view.height}%`,
    });
  }

  function saveCalibration() {
    save('calibration', { handles: fromView(handles, camera.view), ratio: camera.ratio });
  }

  /** A turned phone gives a picture of another shape, where nothing is in its old place. */
  function followTurn() {
    if (camera.isTurned) {
      camera.zoomTo(WHOLE_PICTURE);
      handles = defaultHandles(camera.ratio);
      calibrate();
    }
  }

  function stop() {
    clearInterval(timer);
    clearTimeout(searchTimer);
    timer = null;
    camera.stop();
    tracker = null;
    isCalibrating = false;
    showStatus('');
    updateControls();
  }

  async function listDevices() {
    const devices = await camera.listDevices();
    deviceSelect.replaceChildren(
      ...devices.map((device, index) =>
        h(
          'option',
          { value: device.deviceId, selected: device.deviceId === camera.deviceId },
          device.label || `Camera ${index + 1}`,
        ),
      ),
    );
  }

  function calibrate() {
    zoomTo(WHOLE_PICTURE);
    beginCalibration(CALIBRATION_TEXT.searching);
    searchBoard(performance.now() + SEARCH_DURATION_MS);
  }

  function searchBoard(deadline) {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      const found = findBoard(camera.grabFrame());
      if (found) {
        handles = found;
        zoomToBoard();
        // The wires are seen more accurately now.
        handles = findBoard(camera.grabFrame()) ?? handles;
        const isStraight = isTooStraight(currentMapping(), currentLens());
        showStatus(isStraight ? CALIBRATION_TEXT.straight : CALIBRATION_TEXT.found);
        redraw();
      } else if (performance.now() < deadline) {
        searchBoard(deadline);
      } else {
        showStatus(`Board not found. ${CALIBRATION_TEXT.manual}`);
      }
    }, SEARCH_INTERVAL_MS);
  }

  function turnBoard() {
    clearTimeout(searchTimer);
    handles = rotateHandles(handles, camera.width, camera.height);
    redraw();
  }

  /** Dragging by hand must not be undone by a search that is still going on. */
  function grabHandles() {
    if (!isCalibrating) {
      return null;
    }
    clearTimeout(searchTimer);
    showStatus(CALIBRATION_TEXT.manual);
    return handles;
  }

  function beginCalibration(text) {
    clearInterval(timer);
    tracker = null;
    tips = [];
    isCalibrating = true;
    showStatus(text);
    updateControls();
    redraw();
  }

  function finishCalibration() {
    if (!currentMapping()) {
      beginCalibration(CALIBRATION_TEXT.invalid);
      return;
    }
    clearTimeout(searchTimer);
    zoomToBoard();
    saveCalibration();
    isCalibrating = false;
    tracker = new DartTracker({
      width: camera.width,
      height: camera.height,
      lens: currentLens(),
      ...currentMapping(),
    });
    clearInterval(timer);
    timer = setInterval(processFrame, FRAME_INTERVAL_MS);
    updateControls();
    resetTracker();
  }

  function resetTracker() {
    tips = [];
    stillFrame = null;
    tracker.reset();
    showStatus(STATUS_TEXT[tracker.status]);
    redraw();
  }

  function processFrame() {
    const previousStatus = tracker.status;
    const frame = camera.grabFrame();
    const event = tracker.process(frame.data);
    if (tracker.status === 'blocked' && previousStatus !== 'blocked') {
      onBlocked();
    }
    if (event?.type === 'dart') {
      tips.push(event.tip);
      onDart(event.hit, event.options, {
        before: stillFrame,
        after: frame,
        tip: event.tip,
        pieces: event.pieces,
        boardToFrame: tracker.boardToFrame,
        region: tracker.dartRegion,
      });
    } else if (event?.type === 'fallen') {
      tips.splice(event.index, 1);
      onFallen(event.index);
    } else if (event?.type === 'takeout') {
      tips = [];
      onTakeout();
    } else if (event?.type === 'moved') {
      followCamera(event);
    }
    if (tracker.status === 'ready') {
      stillFrame = frame;
    }
    if (event) {
      syncTracker();
      redraw();
    }
    const isNoticeShown =
      tracker.status === 'ready' && performance.now() < movedNoticeEnd;
    showStatus(isNoticeShown ? STATUS_TEXT.moved : STATUS_TEXT[tracker.status]);
  }

  /** The tracker has already followed a bumped camera; the drawn lines must do the same. */
  function followCamera({ movement, mapping }) {
    handles = CALIBRATION_MARKS.map(({ board }) => {
      const { x, y } = project(mapping.boardToFrame, board);
      return { x: x / camera.width, y: y / camera.height };
    });
    saveCalibration();
    tips = tips.map((tip) => project(movement, tip));
    movedNoticeEnd = performance.now() + MOVED_NOTICE_MS;
  }

  /** When the visit is over, the darts still in the board must not score for the next player. */
  function syncTracker() {
    tracker?.setWaitingTakeout(!isVisitOpen && tracker.hasDarts);
  }

  function currentMapping() {
    return mappingFromHandles(handles, camera.width, camera.height);
  }

  function currentLens() {
    return lensOf(camera.width, camera.height, camera.view);
  }

  function redraw() {
    drawOverlay(overlay, {
      boardToFrame: currentMapping()?.boardToFrame,
      handles: isCalibrating ? handles : null,
      tips,
    });
  }

  function updateControls() {
    showControls();
    onActiveChange(camera.stream !== null);
    onAligningChange(isCalibrating);
  }

  function showControls() {
    const isOn = camera.stream !== null;
    startButton.hidden = isOn;
    stopButton.hidden = !isOn;
    introduction.hidden = isOn;
    picture.hidden = !isOn;
    deviceSelect.hidden = !isCalibrating;
    addButton.hidden = !isOn || isCalibrating;
    soundButton.hidden = !isOn || isCalibrating;
    calibrateButton.hidden = !isOn || isCalibrating;
    resetButton.hidden = !isOn || isCalibrating;
    doneButton.hidden = !isCalibrating;
    searchButton.hidden = !isCalibrating;
    rotateButton.hidden = !isCalibrating;
    element.classList.toggle('off', !isOn);
    element.classList.toggle('aligning', isCalibrating);
  }

  function showStatus(text) {
    if (status.textContent !== text) {
      status.textContent = text;
    }
  }

  video.addEventListener('resize', followTurn);
  enableHandleDragging(overlay, grabHandles, redraw);
  showControls();

  return {
    element,
    setVisitOpen(isOpen) {
      isVisitOpen = isOpen;
      syncTracker();
    },
    stop,
  };
}

function soundLabel() {
  return areSoundsMuted() ? 'Sound off' : 'Sound on';
}

function button(label, onclick, className = null) {
  return h('button', { type: 'button', class: className, onclick }, label);
}

/** The nearest handle follows the pointer, so small handles are easy to grab on a phone. */
function enableHandleDragging(canvas, grabHandles, onMove) {
  let dragged = null;
  let grabOffset = null;

  const pointerPosition = (event) => {
    const box = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - box.left) / box.width,
      y: (event.clientY - box.top) / box.height,
    };
  };
  const clamp = (value) => Math.min(1, Math.max(0, value));

  canvas.addEventListener('pointerdown', (event) => {
    const handles = grabHandles();
    if (!handles) {
      return;
    }
    const pointer = pointerPosition(event);
    const distance = (handle) => Math.hypot(handle.x - pointer.x, handle.y - pointer.y);
    dragged = handles.reduce((a, b) => (distance(b) < distance(a) ? b : a));
    grabOffset = { x: dragged.x - pointer.x, y: dragged.y - pointer.y };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!dragged) {
      return;
    }
    const pointer = pointerPosition(event);
    dragged.x = clamp(pointer.x + grabOffset.x);
    dragged.y = clamp(pointer.y + grabOffset.y);
    onMove();
  });
  const release = () => {
    dragged = null;
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
}
