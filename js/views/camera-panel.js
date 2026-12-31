import { load, save } from '../storage.js';
import {
  defaultHandles,
  isValidHandles,
  mappingFromHandles,
} from '../vision/calibration.js';
import { Camera } from '../vision/camera.js';
import { DartTracker } from '../vision/tracker.js';
import { drawOverlay } from './camera-overlay.js';
import { h } from './dom.js';

const FRAME_INTERVAL_MS = 100;

const STATUS_TEXT = {
  preparing: 'Kuvataan tyhjää taulua. Pidä taulu tyhjänä.',
  ready: 'Valmis. Heitä tikka.',
  moving: 'Liikettä taululla…',
  takeout: 'Irrota tikat taulusta.',
  blocked:
    'Taulun edessä on jotain tai kamera on liikkunut. Kohdista tarvittaessa uudelleen.',
};

const ERROR_TEXT = {
  NotAllowedError: 'Kameran käyttö on estetty. Salli kamera selaimen asetuksista.',
  NotFoundError: 'Kameraa ei löytynyt.',
  NotReadableError: 'Kamera on toisen ohjelman käytössä.',
};

/** Camera scoring: start, calibration and watching. Reports via onDart(hit) and onTakeout(). */
export function createCameraPanel({ onDart, onTakeout }) {
  const video = h('video', { muted: true, playsinline: true });
  // The attribute alone does not mute a video that is created from a script.
  video.muted = true;
  const overlay = h('canvas', { class: 'overlay' });
  const camera = new Camera(video);
  let tracker = null;
  let handles = null;
  let isCalibrating = false;
  let isVisitOpen = false;
  let tips = [];
  let timer = null;

  const status = h('p', { class: 'camera-status', role: 'status' });
  const deviceSelect = h('select', {
    'aria-label': 'Kamera',
    onchange: () => start(deviceSelect.value),
  });
  const startButton = button('Käynnistä kamera', () => start());
  const stopButton = button('Sammuta', stop);
  const calibrateButton = button('Kohdista taulu', beginCalibration);
  const doneButton = button('Kohdistus valmis', finishCalibration, 'primary');
  const resetButton = button('Taulu on tyhjä, aloita alusta', resetTracker);
  const picture = h('div', { class: 'picture' }, video, overlay);

  async function start(deviceId) {
    if (!Camera.isSupported()) {
      showStatus('Kamera toimii vain HTTPS-osoitteessa tai osoitteessa localhost.');
      return;
    }
    stop();
    showStatus('Käynnistetään kameraa…');
    try {
      await camera.start(deviceId);
      await listDevices();
    } catch (error) {
      console.warn('Camera start failed', error);
      stop();
      showStatus(ERROR_TEXT[error.name] ?? `Kamera ei käynnistynyt: ${error.message}`);
      return;
    }
    overlay.width = camera.width;
    overlay.height = camera.height;
    const saved = load('calibration');
    if (isValidHandles(saved)) {
      handles = saved;
      finishCalibration();
    } else {
      handles = defaultHandles(camera.width / camera.height);
      beginCalibration();
    }
  }

  function stop() {
    clearInterval(timer);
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
          device.label || `Kamera ${index + 1}`,
        ),
      ),
    );
  }

  function beginCalibration() {
    clearInterval(timer);
    tracker = null;
    tips = [];
    isCalibrating = true;
    showStatus(
      'Raahaa neljä keltaista pistettä tuplarenkaan ulkoreunaan merkittyjen numeroiden väliin.',
    );
    updateControls();
    redraw();
  }

  function finishCalibration() {
    const mapping = currentMapping();
    if (!mapping) {
      beginCalibration();
      showStatus('Pisteet ovat väärässä järjestyksessä. Raahaa ne merkittyihin kohtiin.');
      return;
    }
    save('calibration', handles);
    isCalibrating = false;
    tracker = new DartTracker({ width: camera.width, height: camera.height, ...mapping });
    clearInterval(timer);
    timer = setInterval(processFrame, FRAME_INTERVAL_MS);
    updateControls();
    resetTracker();
  }

  function resetTracker() {
    tips = [];
    tracker.reset();
    showStatus(STATUS_TEXT[tracker.status]);
    redraw();
  }

  function processFrame() {
    const event = tracker.process(camera.grabGray());
    if (event?.type === 'dart') {
      tips.push(event.tip);
      onDart(event.hit);
    } else if (event?.type === 'takeout') {
      tips = [];
      onTakeout();
    }
    if (event) {
      syncTracker();
      redraw();
    }
    showStatus(STATUS_TEXT[tracker.status]);
  }

  /** When the visit is over, the darts still in the board must not score for the next player. */
  function syncTracker() {
    tracker?.setWaitingTakeout(!isVisitOpen && tracker.hasDarts);
  }

  function currentMapping() {
    return mappingFromHandles(handles, camera.width, camera.height);
  }

  function redraw() {
    drawOverlay(overlay, {
      boardToFrame: currentMapping()?.boardToFrame,
      handles: isCalibrating ? handles : null,
      tips,
    });
  }

  function updateControls() {
    const isOn = camera.stream !== null;
    startButton.hidden = isOn;
    stopButton.hidden = !isOn;
    picture.hidden = !isOn;
    deviceSelect.hidden = !isOn;
    calibrateButton.hidden = !isOn || isCalibrating;
    resetButton.hidden = !isOn || isCalibrating;
    doneButton.hidden = !isCalibrating;
  }

  function showStatus(text) {
    if (status.textContent !== text) {
      status.textContent = text;
    }
  }

  enableHandleDragging(overlay, () => (isCalibrating ? handles : null), redraw);
  updateControls();

  return {
    element: h(
      'section',
      { class: 'panel camera' },
      h('h2', {}, 'Kamera'),
      status,
      picture,
      h(
        'div',
        { class: 'button-row' },
        startButton,
        doneButton,
        calibrateButton,
        resetButton,
        deviceSelect,
        stopButton,
      ),
    ),
    setVisitOpen(isOpen) {
      isVisitOpen = isOpen;
      syncTracker();
    },
    stop,
  };
}

function button(label, onclick, className = null) {
  return h('button', { type: 'button', class: className, onclick }, label);
}

/** The nearest handle follows the pointer, so small handles are easy to grab on a phone. */
function enableHandleDragging(canvas, getHandles, onMove) {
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
    const handles = getHandles();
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
