// AMN renderer: automatic layout and SVG output.
import { layout, viewFilter } from './layout.js';
import { toSVG } from './svg.js';

/**
 * Render a model to a standalone SVG string.
 * @param {object} model AMN JSON model
 * @param {{view?: string|object, theme?: 'light'|'dark', tint?: boolean, idPrefix?: string, legend?: boolean, credit?: boolean}} [opts]
 *   legend: draw the key of symbols used (default true)
 *   credit: draw the "Made with AMN" link under the diagram (default true)
 */
export function render(model, opts = {}) {
  const L = layout(model, opts);
  return toSVG(L, model, opts);
}

export { layout, viewFilter };
