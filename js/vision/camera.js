import { toBlurredGray } from './image.js';

/** Wide enough for the 8 mm rings to be several pixels, small enough for a phone to process. */
const MAX_FRAME_WIDTH = 960;
const IDEAL_CAPTURE = { width: { ideal: 1920 }, height: { ideal: 1080 } };

/** Camera stream and access to its frames. */
export class Camera {
  constructor(video) {
    this.video = video;
    this.stream = null;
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
    const scale = Math.min(1, MAX_FRAME_WIDTH / this.video.videoWidth);
    this.canvas.width = Math.round(this.video.videoWidth * scale);
    this.canvas.height = Math.round(this.video.videoHeight * scale);
  }

  stop() {
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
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

  /** RGBA pixels as ImageData. */
  grabColor() {
    const { width, height } = this;
    this.context.drawImage(this.video, 0, 0, width, height);
    return this.context.getImageData(0, 0, width, height);
  }

  grabGray() {
    const { data, width, height } = this.grabColor();
    return toBlurredGray(data, width, height);
  }
}
