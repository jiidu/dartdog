import { svg } from './svg.js';

const TEETH = 8;

/** A cogwheel, drawn here because the character for it looks different on every device. */
export function createSettingsIcon() {
  const icon = svg('svg', {
    viewBox: '-12 -12 24 24',
    class: 'icon',
    'aria-hidden': 'true',
  });
  for (let tooth = 0; tooth < TEETH; tooth += 1) {
    const transform = `rotate(${(tooth * 360) / TEETH})`;
    icon.append(svg('path', { d: 'M0 -6V-9.5', 'stroke-width': 4, transform }));
  }
  icon.append(svg('circle', { r: 5, 'stroke-width': 3.5 }));
  return icon;
}
