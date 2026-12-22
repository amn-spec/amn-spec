// Browser entry point: registers <amn-viewer> and exposes window.AMN.
import './viewer.js';
import { AmnViewer, defineViewer } from './viewer.js';
import { parse } from './parse.js';
import { print } from './print.js';
import { toMermaid } from './mermaid.js';
import { toDrawio } from './drawio.js';
import { lint } from './lint.js';
import { render, layout, viewFilter } from './render/index.js';

/** Load AMN text, a JSON string or a model object. */
export function load(textOrJson) {
  if (textOrJson && typeof textOrJson === 'object') return textOrJson;
  if (typeof textOrJson !== 'string') throw new TypeError('load() expects AMN text, a JSON string or an object');
  return textOrJson.trimStart().startsWith('{') ? JSON.parse(textOrJson) : parse(textOrJson);
}

export const AMN = { parse, print, toMermaid, toDrawio, lint, render, layout, viewFilter, load, AmnViewer, defineViewer };

if (typeof window !== 'undefined') window.AMN = AMN;
