/**
 * Places and conditions to simulate. Angles are degrees, `distance` millimetres from the bull, and
 * the rest are explained in DEFAULTS.
 */
const RED = [170, 30, 38];
const GREEN = [35, 115, 62];

export const DEFAULTS = {
  yaw: 0,
  pitch: 0,
  distance: 620,
  /** In pixels of a picture that is 960 wide. */
  focal: 800,
  /** How much the lens bends the picture: change of the radius at the corner, as a share. */
  distortion: -0.012,
  /** Standard deviation of the blur, in pixels: focus, motion and compression together. */
  softness: 0.7,
  noise: 4,
  light: 1,
  tint: [1, 1, 1],
  /** Share of the light that is lost at the right edge. */
  unevenness: 0.1,
  /** How dark the shadows of the darts are. */
  shadow: 0.2,
  /** How many pixels the picture moves when a dart hits, as a standard deviation. */
  shake: 0.1,
  /** How far somebody has bumped the camera between the darts, in degrees and millimetres. */
  bump: { degrees: 0, mm: 0 },
  /** Standard deviation of the throws around the aim, in millimetres. */
  spread: 26,
  wall: () => [150, 145, 138],
};

function brick({ x, y }) {
  const remainder = (value, size) => ((value % size) + size) % size;
  const isShifted = remainder(y, 140) >= 70;
  const isMortar = remainder(y, 70) < 8 || remainder(x + (isShifted ? 100 : 0), 200) < 8;
  return isMortar ? [185, 180, 170] : [150 + 18 * Math.sin(x * 0.05), 70, 52];
}

export const SCENES = {
  'side 30': { yaw: 30 },
  'side 45': { yaw: 45 },
  'side 60': { yaw: -60 },
  'side 70': { yaw: 70 },
  'above 40': { pitch: 40, distance: 580 },
  'side and above': { yaw: -40, pitch: 28 },
  far: { yaw: 45, distance: 1000 },
  'tight groups': { yaw: 45, spread: 9 },
  'dim and noisy': { yaw: 45, light: 0.45, noise: 9 },
  'strong shadows': { yaw: -45, shadow: 0.5 },
  'soft picture': { yaw: 50, softness: 1.4 },
  'webcam lens': { yaw: 45, distortion: -0.06 },
  'shaky stand': { yaw: -45, shake: 0.6 },
  'turned a little': { yaw: 45, bump: { degrees: 0.4, mm: 2 } },
  'bumped camera': { yaw: 45, bump: { degrees: 2, mm: 15 } },
  'bumped, from above': { yaw: -35, pitch: 25, bump: { degrees: 3, mm: 25 } },
  'warm light': { yaw: 50, tint: [1.1, 0.82, 0.52] },
  'red wall': { yaw: 45, wall: () => RED },
  'green wall': { yaw: -50, wall: () => GREEN },
  'brick wall, dim': { yaw: 55, light: 0.55, noise: 7, wall: brick },
};
