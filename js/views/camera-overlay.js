import { RADIUS, SECTORS, SECTOR_ANGLE, polarToPoint } from '../board.js';
import { CALIBRATION_MARKS } from '../vision/calibration.js';
import { project } from '../vision/homography.js';

const RINGS = [
  RADIUS.innerBull,
  RADIUS.outerBull,
  RADIUS.trebleInner,
  RADIUS.trebleOuter,
  RADIUS.doubleInner,
  RADIUS.doubleOuter,
];
const RING_STEP_DEGREES = 6;
const WIRE_COLOR = '#4de1ff';
const HANDLE_COLOR = '#f58a1f';
const TIP_COLOR = '#ff4fa3';

/** Draws the calibrated wires, the draggable handles and the detected tips on the picture. */
export function drawOverlay(canvas, { boardToFrame, handles, tips }) {
  const context = canvas.getContext('2d');
  const unit = canvas.width / 480;
  context.clearRect(0, 0, canvas.width, canvas.height);
  if (boardToFrame) {
    context.strokeStyle = WIRE_COLOR;
    context.lineWidth = unit;
    context.globalAlpha = handles ? 1 : 0.35;
    drawWires(context, boardToFrame);
    context.globalAlpha = 1;
  }
  tips.forEach((tip) => drawCircle(context, tip, 5 * unit, TIP_COLOR, 2 * unit));
  handles?.forEach((handle, index) => {
    const point = { x: handle.x * canvas.width, y: handle.y * canvas.height };
    drawCircle(context, point, 9 * unit, HANDLE_COLOR, 2 * unit);
    context.fillStyle = HANDLE_COLOR;
    context.font = `bold ${13 * unit}px sans-serif`;
    context.fillText(
      CALIBRATION_MARKS[index].label,
      point.x + 12 * unit,
      point.y - 8 * unit,
    );
  });
}

function drawWires(context, boardToFrame) {
  context.beginPath();
  for (const radius of RINGS) {
    for (let degrees = 0; degrees <= 360; degrees += RING_STEP_DEGREES) {
      const point = project(boardToFrame, polarToPoint(radius, degrees));
      if (degrees === 0) {
        context.moveTo(point.x, point.y);
      } else {
        context.lineTo(point.x, point.y);
      }
    }
  }
  SECTORS.forEach((_, index) => {
    const degrees = (index + 0.5) * SECTOR_ANGLE;
    const inner = project(boardToFrame, polarToPoint(RADIUS.outerBull, degrees));
    const outer = project(boardToFrame, polarToPoint(RADIUS.doubleOuter, degrees));
    context.moveTo(inner.x, inner.y);
    context.lineTo(outer.x, outer.y);
  });
  context.stroke();
}

function drawCircle(context, { x, y }, radius, color, lineWidth) {
  context.strokeStyle = color;
  context.lineWidth = lineWidth;
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.stroke();
}
