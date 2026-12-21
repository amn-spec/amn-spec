// AMN renderer: automatic layout and SVG output.
import { layout, viewFilter } from './layout.js';
import { toSVG } from './svg.js';

/**
 * Render a model to a standalone SVG string.
 * @param {object} model AMN JSON model
 * @param {{view?: string|object, theme?: 'light'|'dark', tint?: boolean, idPrefix?: string}} [opts]
 */
export function render(model, opts = {}) {
  const L = layout(model, opts);
  return toSVG(L, model, opts);
}

export { layout, viewFilter };
