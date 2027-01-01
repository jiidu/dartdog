import { WHOLE_PICTURE } from './zoom.js';

/** Enough for the 8 mm rings to be several pixels wide, few enough for a phone to process. */
const MAX_FRAME_PIXELS = 960 * 540;
const IDEAL_CAPTURE = { width: { ideal: 1920 }, height: { ideal: 1080 } };

/** Camera stream and access to its frames. */
export class Camera {
  constructor(video) {
    this.video = video;
    this.stream = null;
    this.view = WHOLE_PICTURE;
    /** Width of the whole picture divided by its height. */
    this.ratio = null;
    this.canvas = document.createElement('canvas');
    this.context = this.canvas.getContext('2d', { willReadFrequently: true });
  }

  static isSupported() {
    // Browsers hide mediaDevices on pages that are not served over HTTPS or from localhost.
    return Boolean(navigator.mediaDevices?.getUserMedia);
  }

  async start(deviceId) {
    this.stop();
    const source = deviceId
      ? { deviceId: { exact: deviceId } }
      : { facingMode: { ideal: 'environment' } };
    this.stream = await navigator.mediaDevices.getUserMedia({
      video: { ...IDEAL_CAPTURE, ...source },
      audio: false,
    });
    this.video.srcObject = this.stream;
    await this.video.play();
    this.zoomTo(WHOLE_PICTURE);
  }

  /** Uses only this part of the picture, with as much of its detail as can be processed. */
  zoomTo(view) {
    const { videoWidth, videoHeight } = this.video;
    this.view = view;
    this.ratio = videoWidth / videoHeight;
    const width = videoWidth * view.width;
    const height = videoHeight * view.height;
    const scale = Math.min(1, Math.sqrt(MAX_FRAME_PIXELS / (width * height)));
    this.canvas.width = Math.round(width * scale);
    this.canvas.height = Math.round(height * scale);
  }

  /** True when the picture has another shape than before: the phone has been turned. */
  get isTurned() {
    const { videoWidth, videoHeight } = this.video;
    return (
      this.ratio !== null && videoWidth > 0 && videoWidth / videoHeight !== this.ratio
    );
  }

  stop() {
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    this.ratio = null;
    this.video.srcObject = null;
  }

  get width() {
    return this.canvas.width;
  }

  get height() {
    return this.canvas.height;
  }

  get deviceId() {
    return this.stream?.getVideoTracks()[0]?.getSettings().deviceId;
  }

  async listDevices() {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.filter((device) => device.kind === 'videoinput');
  }

  /** Current frame as ImageData. */
  grabFrame() {
    const { width, height, view } = this;
    const { videoWidth, videoHeight } = this.video;
    this.context.drawImage(
      this.video,
      view.x * videoWidth,
      view.y * videoHeight,
      view.width * videoWidth,
      view.height * videoHeight,
      0,
      0,
      width,
      height,
    );
    return this.context.getImageData(0, 0, width, height);
  }
}
