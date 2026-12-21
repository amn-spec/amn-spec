#!/usr/bin/env node
// @ts-check
/**
 * The `amn` command line.
 *
 *   amn parse <file.amn> [-o out.json]   AMN text → JSON model
 *   amn print <file.json> [-o out.amn]   JSON model → canonical AMN text
 *   amn lint <file> [--json]             check rules W1–W12 (exit 1 on errors)
 *   amn fmt <file.amn> [-o out.amn]      reformat AMN text canonically
 *
 * Commands live in a table. Optional commands (render, page) are merged in
 * from `./cli-render.js` when that module exists and exports `commands`.
 *
 * @module cli
 */

import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parse, print, lint, hasErrors, load, describeConnector, toMermaid } from './index.js';

/**
 * @typedef {object} Command
 * @property {string} usage  one-line usage, shown by `amn help`
 * @property {string} summary  what the command does
 * @property {(args: string[], io: Io) => Promise<number> | number} run  returns the exit code
 */
/**
 * @typedef {object} Io
 * @property {(s: string) => void} out
 * @property {(s: string) => void} err
 */

/** Exit codes: 0 ok, 1 invalid input (syntax or lint errors), 2 usage or file errors. */
export class UsageError extends Error {}

/**
 * Split args into positionals and options. Flags that take a value: -o/--out.
 * @param {string[]} args
 */
export function parseArgs(args) {
  /** @type {string[]} */
  const positional = [];
  /** @type {Record<string, string | boolean>} */
  const opts = {};
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '-o' || a === '--out') {
      if (i + 1 >= args.length) throw new UsageError(`${a} needs a file name`);
      opts.out = args[++i];
    } else if (a.startsWith('--')) {
      const [k, v] = a.slice(2).split('=');
      opts[k] = v === undefined ? true : v;
    } else {
      positional.push(a);
    }
  }
  return { positional, opts };
}

/** @param {string} file */
export function readInput(file) {
  if (!file) throw new UsageError('missing input file');
  try {
    return fs.readFileSync(file === '-' ? 0 : file, 'utf8');
  } catch (e) {
    throw new UsageError(`cannot read ${file}: ${/** @type {Error} */ (e).message}`);
  }
}

/** Write to `-o` file or stdout. @param {string} text @param {Record<string, any>} opts @param {Io} io */
export function writeOutput(text, opts, io) {
  if (typeof opts.out === 'string') fs.writeFileSync(opts.out, text);
  else io.out(text);
}

/** Load a file as AMN text or JSON. @param {string} file */
export function loadFile(file) {
  const src = readInput(file);
  return /\.json$/i.test(file) ? JSON.parse(src) : load(src);
}

/**
 * Format one finding: `W8 warning  connector 3 (a ~> pay): message`.
 * @param {import('./lint.js').Finding} f @param {Record<string, any>} model
 */
export function formatFinding(f, model) {
  let where = 'document';
  if (f.element !== undefined) where = `element ${f.element}`;
  else if (f.connector !== undefined) {
    const c = Array.isArray(model.connectors) ? model.connectors[f.connector] : undefined;
    where = `connector ${f.connector}${c && typeof c === 'object' ? ` (${describeConnector(c)})` : ''}`;
  } else if (f.step !== undefined) where = `step ${f.step + 1}`;
  return `${f.rule} ${f.severity.padEnd(7)}  ${where}: ${f.message}`;
}

/** @type {Record<string, Command>} */
export const commands = {
  parse: {
    usage: 'amn parse <file.amn> [-o out.json]',
    summary: 'Parse AMN text into the JSON model',
    run(args, io) {
      const { positional, opts } = parseArgs(args);
      const model = parse(readInput(positional[0]));
      writeOutput(JSON.stringify(model, null, 2) + '\n', opts, io);
      return 0;
    },
  },
  print: {
    usage: 'amn print <file.json> [-o out.amn]',
    summary: 'Print a JSON model as canonical AMN text',
    run(args, io) {
      const { positional, opts } = parseArgs(args);
      writeOutput(print(loadFile(positional[0])), opts, io);
      return 0;
    },
  },
  lint: {
    usage: 'amn lint <file.amn|file.json> [--json]',
    summary: 'Check well-formedness rules W1–W12; exit 1 when there are errors',
    run(args, io) {
      const { positional, opts } = parseArgs(args);
      const model = loadFile(positional[0]);
      const findings = lint(model);
      if (opts.json) io.out(JSON.stringify(findings, null, 2) + '\n');
      else if (!findings.length) io.out('no findings\n');
      else io.out(findings.map((f) => formatFinding(f, model)).join('\n') + '\n');
      return hasErrors(findings) ? 1 : 0;
    },
  },
  mermaid: {
    usage: 'amn mermaid <file> [-o out.mmd] [--view=flow] [--direction=LR|TB]',
    summary: 'Export a model as a Mermaid flowchart (renders on GitHub)',
    run(args, io) {
      const { positional, opts } = parseArgs(args);
      const model = loadFile(positional[0]);
      writeOutput(toMermaid(model, { view: opts.view, direction: opts.direction }), opts, io);
      return 0;
    },
  },
  fmt: {
    usage: 'amn fmt <file.amn> [-o out.amn]',
    summary: 'Reformat AMN text canonically (parse, then print)',
    run(args, io) {
      const { positional, opts } = parseArgs(args);
      writeOutput(print(parse(readInput(positional[0]))), opts, io);
      return 0;
    },
  },
};

/** Merge optional commands from ./cli-render.js, if it exists. */
async function loadOptionalCommands() {
  const url = new URL('./cli-render.js', import.meta.url);
  if (!fs.existsSync(fileURLToPath(url))) return {};
  const mod = await import(url.href);
  return mod && typeof mod.commands === 'object' ? mod.commands : {};
}

/** @param {Record<string, Command>} table */
function help(table) {
  const lines = ['Usage: amn <command> [options]', '', 'Commands:'];
  for (const c of Object.values(table)) lines.push(`  ${c.usage.padEnd(44)} ${c.summary}`);
  return lines.join('\n') + '\n';
}

/**
 * Run the CLI. Returns the exit code instead of exiting, so tests can call it.
 * @param {string[]} argv arguments after the program name
 * @param {Io} [io]
 */
export async function main(argv, io = { out: (s) => process.stdout.write(s), err: (s) => process.stderr.write(s) }) {
  /** @type {Record<string, Command>} */
  let table = commands;
  try {
    table = { ...commands, ...(await loadOptionalCommands()) };
  } catch (e) {
    io.err(`warning: could not load optional commands from cli-render.js: ${/** @type {Error} */ (e).message}\n`);
  }
  const [name, ...rest] = argv;
  if (!name || name === 'help' || name === '--help' || name === '-h') { io.out(help(table)); return name ? 0 : 2; }
  const cmd = Object.prototype.hasOwnProperty.call(table, name) ? table[name] : undefined;
  if (!cmd) { io.err(`amn: unknown command '${name}'\n\n${help(table)}`); return 2; }
  try {
    return await cmd.run(rest, io);
  } catch (e) {
    const err = /** @type {any} */ (e);
    if (err instanceof UsageError) { io.err(`amn ${name}: ${err.message}\nusage: ${cmd.usage}\n`); return 2; }
    if (err && err.name === 'AmnSyntaxError') { io.err(`${rest.find((a) => !a.startsWith('-')) || 'input'}:${err.line}:${err.column}: syntax error: ${err.reason}\n`); return 1; }
    if (err instanceof SyntaxError) { io.err(`amn ${name}: invalid JSON: ${err.message}\n`); return 1; }
    throw err;
  }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; });
}
