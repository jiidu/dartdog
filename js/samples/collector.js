/**
 * Saves pictures of the darts that the camera was unsure of or got wrong, with the results that the
 * player gave, for improving the recognition. Only if the player has allowed it, and only on this
 * device.
 */
import { hitLabel } from '../board.js';
import { load, save } from '../storage.js';
import { VERSION } from '../version.js';
import { SampleLabels } from './labels.js';
import { cropAround, toPicture } from './pictures.js';
import { addSample, deleteSample, updateSample } from './store.js';

const SETTING = 'collectPictures';

/** Off until turned on. */
export function isCollecting() {
  return load(SETTING) === true;
}

export function setCollecting(isOn) {
  save(SETTING, isOn);
  if (isOn) {
    // Without this the browser may delete the pictures when the device runs out of space.
    navigator.storage?.persist?.().catch((error) => {
      console.warn('The pictures may be deleted by the browser', error);
    });
  }
}

/** Follows the darts of one match. */
export function createCollector() {
  const labels = new SampleLabels((sample) => {
    // One at a time: a result may change while the pictures are still being saved.
    sample.saving = sample.saving.then(() => store(sample)).catch(warnOfSaving);
  });

  return {
    /** `sighting` is what the camera panel tells of a dart; the first of `options` was scored. */
    add(position, options, sighting) {
      labels.settle(position);
      if (isCollecting()) {
        labels.add(position, {
          guess: hitLabel(options[0]),
          options: options.map(hitLabel),
          sighting,
          saving: Promise.resolve(),
        });
      }
    },
    confirm: (position, checkedBy) => labels.confirm(position, checkedBy),
    settle: (position) => labels.settle(position),
    follow: (darts, firstOpen) => labels.follow(darts, firstOpen),
  };
}

async function store(sample) {
  const { id, guess, options, result, checkedBy } = sample;
  if (!isCollecting()) {
    return;
  }
  if (id !== undefined) {
    await (result === null ? deleteSample(id) : updateSample(id, { result, checkedBy }));
    return;
  }
  const isUnclear = options.length > 1;
  if (result !== null && (isUnclear || result !== guess)) {
    const pictures = await describe(sample.sighting);
    sample.id = await addSample({ guess, options, result, checkedBy, ...pictures });
  }
}

/** Everything that is needed for recognising the same dart again. */
async function describe({ before, after, tip, pieces, boardToFrame, region }) {
  const crop = cropAround([...pieces, tip], after);
  const [pictureBefore, pictureAfter] = await Promise.all([
    toPicture(before, crop, region),
    toPicture(after, crop, region),
  ]);
  return {
    version: VERSION,
    savedAt: new Date().toISOString(),
    frame: { width: after.width, height: after.height },
    crop,
    boardToFrame: [...boardToFrame],
    tip: { x: tip.x, y: tip.y },
    before: pictureBefore,
    after: pictureAfter,
  };
}

function warnOfSaving(error) {
  console.warn('Could not save the pictures of a dart', error);
}
