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
  /** How much a lamp above the board lights the top of the picture more than the bottom. */
  lampFalloff: 0,
  /** How much the brightness varies from frame to frame, as some lamps do on camera. */
  flicker: 0,
  /** How dark the shadows of the darts are. */
  shadow: 0.2,
  /** How many pixels the picture moves when a dart hits, as a standard deviation. */
  shake: 0.1,
  /** How far somebody has bumped the camera between the darts, in degrees and millimetres. */
  bump: { degrees: 0, mm: 0 },
  /** Standard deviation of the throws around the aim, in millimetres. */
  spread: 26,
  /** How far aside the tail is, as a share of the length: flights are usually a little up. */
  lean: { up: -0.1, spread: 0.08 },
  wall: () => [150, 145, 138],
};

function brick({ x, y }) {
  const remainder = (value, size) => ((value % size) + size) % size;
  const isShifted = remainder(y, 140) >= 70;
  const isMortar = remainder(y, 70) < 8 || remainder(x + (isShifted ? 100 : 0), 200) < 8;
  return isMortar ? [185, 180, 170] : [150 + 18 * Math.sin(x * 0.05), 70, 52];
}

function wood({ x, y }) {
  const PLANK = 110;
  const isGap = ((y % PLANK) + PLANK) % PLANK < 4;
  const grain = 18 * Math.sin(y * 0.35 + 3 * Math.sin(x * 0.01));
  return isGap ? [60, 38, 22] : [150 + grain, 104 + grain, 62 + grain];
}

/** A poster with strong colours, also those of the rings, close to the board. */
function poster({ x, y }) {
  const COLORS = [
    [200, 40, 45],
    [240, 235, 225],
    [30, 120, 70],
    [40, 60, 150],
    [235, 180, 40],
  ];
  const TILE = 60;
  const index = Math.floor(x / TILE) * 2 + Math.floor(y / TILE);
  return COLORS[((index % COLORS.length) + COLORS.length) % COLORS.length];
}

/** The foam ring that protects the wall from missed darts. */
function surround(color, wall) {
  const OUTER_RADIUS = 330;
  return (point) => (Math.hypot(point.x, point.y) < OUTER_RADIUS ? color : wall(point));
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
  'touching darts': { yaw: 50, spread: 4 },
  'hanging darts': { yaw: 45, lean: { up: 0.45, spread: 0.15 } },
  'darts in all directions': { yaw: -50, lean: { up: 0, spread: 0.3 } },
  'nearly from the front': { yaw: 22 },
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
  'white wall': { yaw: 50, wall: () => [235, 235, 230] },
  'black wall': { yaw: -45, wall: () => [18, 18, 20] },
  'wood wall': { yaw: -40, wall: wood },
  poster: { yaw: 45, wall: poster },
  'red surround': { yaw: 50, wall: surround([165, 28, 34], brick) },
  'black surround': { yaw: -50, wall: surround([22, 22, 24], () => [225, 222, 214]) },
  'cold light': { yaw: -50, tint: [0.8, 0.95, 1.12] },
  'lamp above': { yaw: 45, lampFalloff: 0.6, shadow: 0.35 },
  'light from the side': { yaw: 50, unevenness: 0.65 },
  'flickering light': { yaw: -45, flicker: 0.05 },
  'very dim': { yaw: 45, light: 0.3, noise: 8 },
  'too bright': { yaw: 45, light: 1.35 },
  'brick wall, dim': { yaw: 55, light: 0.55, noise: 7, wall: brick },
};
