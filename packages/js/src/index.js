// @ts-check
/**
 * AMN (Agent Modelling Notation) reference implementation: parse, print and
 * lint AMN documents. See docs/model.md for the model these functions follow.
 *
 * @module amn-notation
 */

import { parse } from './parse.js';

export { parse, tokenize, AmnSyntaxError } from './parse.js';
export { print } from './print.js';
export { toMermaid } from './mermaid.js';
export { toDrawio } from './drawio.js';
export { lint, hasErrors, describeConnector, unguardedWrites } from './lint.js';
export * as catalogue from './catalogue.js';
export { glyphFor } from './catalogue.js';

/**
 * Load an AMN document from AMN text, a JSON string, or an already-parsed
 * object. A string whose first non-space character is `{` is read as JSON.
 *
 * @param {string | Record<string, any>} textOrJson
 * @returns {Record<string, any>} the AMN model
 * @throws {import('./parse.js').AmnSyntaxError | SyntaxError | TypeError}
 */
export function load(textOrJson) {
  if (textOrJson && typeof textOrJson === 'object') return textOrJson;
  if (typeof textOrJson !== 'string') throw new TypeError('load() expects AMN text, a JSON string or an object');
  return textOrJson.trimStart().startsWith('{') ? JSON.parse(textOrJson) : parse(textOrJson);
}
export { render, layout, viewFilter, bigReason } from './render/index.js';
