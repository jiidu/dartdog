import { isCollecting, setCollecting } from '../samples/collector.js';
import { toFileParts } from '../samples/export.js';
import { countSamples, deleteSamples, loadSamples } from '../samples/store.js';
import { SOURCE_URL, VERSION } from '../version.js';
import { createDialog } from './dialog.js';
import { download } from './download.js';
import { h } from './dom.js';

const EXPLANATION =
  'When the camera is unsure of a dart or gets it wrong, saves a small picture of that dart, before ' +
  'and after it landed, with the result that you give. The pictures stay on this device until you ' +
  'send or delete them.';

const SENDING =
  'Sending needs a GitHub account. It saves dartdog-pictures.json on this device and opens a ready ' +
  'issue: attach the file there and submit. Issues are public, so anyone can see the pictures.';

const ISSUE_URL = `${SOURCE_URL}/issues/new?${new URLSearchParams({
  title: 'Pictures of difficult darts',
  body: `Attach dartdog-pictures.json here, from the downloads of this device.\n\nVersion: ${VERSION}\nDarts, light and camera angle: `,
})}`;

export function createPictureSettings() {
  const checkbox = h('input', {
    type: 'checkbox',
    checked: isCollecting(),
    onchange: () => setCollecting(checkbox.checked),
  });
  const count = h('p', { class: 'note', role: 'status' });
  const sendButton = h(
    'button',
    { type: 'button', onclick: () => attempt(sendPictures) },
    'Send on GitHub',
  );
  const issueLink = h(
    'a',
    { href: ISSUE_URL, target: '_blank', rel: 'noopener', hidden: true },
    'Open the issue',
  );
  const deleteButton = h(
    'button',
    { type: 'button', onclick: () => attempt(deletePictures) },
    'Delete pictures',
  );

  async function sendPictures() {
    const parts = await toFileParts(await loadSamples());
    download('dartdog-pictures.json', 'application/json', parts);
    // The browser may block a page that opens after a wait, and then the link is needed.
    issueLink.hidden = false;
    issueLink.click();
  }

  async function deletePictures() {
    if (window.confirm('Delete all saved pictures of darts?')) {
      await deleteSamples();
      await showCount();
    }
  }

  async function showCount() {
    const saved = await countSamples();
    count.textContent = `Darts saved: ${saved}`;
    sendButton.disabled = saved === 0;
    deleteButton.disabled = saved === 0;
  }

  async function attempt(action) {
    try {
      await action();
    } catch (error) {
      console.warn('The saved pictures are not available', error);
      count.textContent = 'The saved pictures are not available in this browser.';
    }
  }

  const dialog = createDialog(
    'Pictures of difficult darts',
    {},
    h('label', { class: 'switch' }, checkbox, 'Help improve DartDog'),
    h('p', { class: 'note' }, EXPLANATION),
    count,
    h('div', { class: 'button-row' }, sendButton, deleteButton),
    issueLink,
    h('p', { class: 'note' }, SENDING),
  );
  return {
    element: dialog.element,
    open() {
      dialog.open();
      attempt(showCount);
    },
  };
}
