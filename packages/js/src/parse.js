// @ts-check
/**
 * AMN text syntax → JSON model, following docs/model.md section 5.
 *
 * @module parse
 */

import {
  AMN_VERSION, ARROWS, CLAUSE_KEYWORDS, REF_CLAUSES, SIMPLE_KEYWORDS, BRIEF_FIELDS,
  KEYWORD_TO_KIND, ELEMENT_KINDS, START_TRIGGERS, TRIGGER_ALIASES,
  END_OUTCOMES, OUTCOME_ALIASES, ENV_KINDS, ENV_ALIASES, TRUST_LEVELS, SIDES,
  CONTEXT_KINDS, CONTEXT_MODES, ORDER_KINDS, coreKind, effectiveKind,
} from './catalogue.js';

/** A syntax error in AMN text, with a 1-based line and column. */
export class AmnSyntaxError extends SyntaxError {
  /**
   * @param {string} reason what went wrong, without the position
   * @param {number} line 1-based line
   * @param {number} column 1-based column
   */
  constructor(reason, line, column) {
    super(`${reason} (line ${line}, column ${column})`);
    this.name = 'AmnSyntaxError';
    this.reason = reason;
    this.line = line;
    this.column = column;
  }
}

/**
 * @typedef {object} Token
 * @property {'word'|'string'|'number'|'arrow'|'punct'|'value'|'label'|'nl'|'eof'} type
 * @property {string} value  text (decoded for strings, values and labels)
 * @property {number} line
 * @property {number} col
 * @property {boolean} [quoted]  for `value` tokens: written as a string
 * @property {boolean} [startsLine]  a `gets`, `does` or `gives` that starts a continuation line
 */

const ARROW_TOKENS = ['->', '=>>', '=>', '~>', '..>'];
const ARROW_CHARS = '-<>=~.';
const PUNCT = ',{}()[]*';
const BARE_VALUE_STOP = new Set([' ', '\t', ',', ';', '{', '}', '(', ')', '[', ']', '"', '#', '=']);

/** @param {string} c */
const isLetter = (c) => (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z');
/** @param {string} c */
const isDigit = (c) => c >= '0' && c <= '9';
/** @param {string} c */
const isIdentChar = (c) => isLetter(c) || isDigit(c) || c === '_' || c === '-';

/**
 * Split AMN text into tokens. Statement ends (line breaks and `;`) become `nl`
 * tokens, except a line break before a line that starts with a clause keyword
 * or with `gets=`, `does=` or `gives=` (that line continues the declaration before it).
 *
 * @param {string} text
 * @returns {Token[]}
 */
export function tokenize(text) {
  /** @type {Token[]} */
  const tokens = [];
  const lines = String(text).split(/\r?\n/);
  for (let li = 0; li < lines.length; li++) {
    const src = lines[li];
    const line = li + 1;
    let i = 0;
    /** @param {Token['type']} type @param {string} value @param {number} at @param {object} [extra] */
    const push = (type, value, at, extra) => tokens.push({ type, value, line, col: at + 1, ...extra });
    /** @param {string} msg @param {number} at */
    const fail = (msg, at) => { throw new AmnSyntaxError(msg, line, at + 1); };

    /** Read a double-quoted string starting at src[i] === '"'. */
    const readString = () => {
      const start = i;
      i++;
      let out = '';
      while (i < src.length) {
        const c = src[i];
        if (c === '\\' && (src[i + 1] === '"' || src[i + 1] === '\\')) { out += src[i + 1]; i += 2; continue; }
        if (c === '"') { i++; return out; }
        out += c;
        i++;
      }
      return fail('unterminated string: a string must close with " on the same line', start);
    };

    while (i < src.length) {
      const c = src[i];
      if (c === ' ' || c === '\t') { i++; continue; }
      if (c === '#') break;
      const at = i;
      if (c === ';') { push('nl', ';', at); i++; continue; }
      if (c === '"') { const s = readString(); push('string', s, at); continue; }
      if (isLetter(c)) {
        let word = readIdent();
        if (src[i] === ':' && isLetter(src[i + 1] || '')) { i++; word += ':' + readIdent(); }
        if (src[i] === '.' && isLetter(src[i + 1] || '')) { i++; word += '.' + readIdent(); }
        push('word', word, at);
        continue;
      }
      if (isDigit(c)) {
        const m = /^\d+(?:\.\d+)?/.exec(src.slice(i));
        push('number', /** @type {RegExpExecArray} */ (m)[0], at);
        i += /** @type {RegExpExecArray} */ (m)[0].length;
        continue;
      }
      if (c === '=' && src[i + 1] !== '>') {
        push('punct', '=', at);
        i++;
        while (src[i] === ' ' || src[i] === '\t') i++;
        const vAt = i;
        if (src[i] === '"') { const s = readString(); push('value', s, vAt, { quoted: true }); continue; }
        let v = '';
        for (;;) {
          while (i < src.length && !BARE_VALUE_STOP.has(src[i])) v += src[i++];
          if (src[i] === ',' && i + 1 < src.length && !BARE_VALUE_STOP.has(src[i + 1]) && v) { v += ','; i++; continue; }
          break;
        }
        if (!v) fail("expected a value after '='", vAt);
        push('value', v, vAt);
        continue;
      }
      if (ARROW_CHARS.includes(c)) {
        const arrow = ARROW_TOKENS.find((a) => src.startsWith(a, i));
        if (arrow) { push('arrow', arrow, at); i += arrow.length; continue; }
        let run = '';
        while (i < src.length && ARROW_CHARS.includes(src[i])) run += src[i++];
        const old = run === '-->' ? " ('-->' was removed: use '->' into an a2a or event start)" : run === '<=' ? " ('<=' was removed: a delegate returns by default)" : '';
        fail(`unknown arrow '${run}'; arrows are ${ARROW_TOKENS.join(' ')}${old}`, at);
      }
      if (c === ':') {
        i++;
        while (src[i] === ' ' || src[i] === '\t') i++;
        let label;
        if (src[i] === '"') {
          label = readString();
          while (src[i] === ' ' || src[i] === '\t') i++;
          if (i < src.length && src[i] !== ';' && src[i] !== '#') fail('unexpected text after a quoted label', i);
        } else {
          let end = i;
          while (end < src.length && src[end] !== ';' && src[end] !== '#') end++;
          label = src.slice(i, end).trim();
          i = end;
        }
        if (!label) fail("expected a label after ':'", at);
        push('label', label, at);
        continue;
      }
      if (PUNCT.includes(c)) { push('punct', c, at); i++; continue; }
      fail(`unexpected character '${c}'`, at);
    }
    push('nl', '\n', src.length);

    function readIdent() {
      let s = src[i++];
      while (i < src.length && isIdentChar(src[i])) {
        // A '-' that starts an arrow (`a->b`) ends the identifier.
        if (src[i] === '-' && src[i + 1] === '>') break;
        s += src[i++];
      }
      return s;
    }
  }
  tokens.push({ type: 'eof', value: '', line: lines.length, col: (lines[lines.length - 1] || '').length + 1 });

  // Join continuation lines: drop line breaks before a line starting with a clause keyword, or with what an agent gets, does or gives.
  /** @type {Token[]} */
  const out = [];
  for (let k = 0; k < tokens.length; k++) {
    const t = tokens[k];
    if (t.type === 'nl' && t.value === '\n') {
      let m = k;
      while (tokens[m].type === 'nl' && tokens[m].value === '\n') m++;
      const first = tokens[m];
      const after = tokens[m + 1];
      const attr = !!after && after.type === 'punct' && after.value === '=';
      const brief = attr && BRIEF_FIELDS.some(([f]) => f === first.value);
      if (first.type === 'word' && (brief || (CLAUSE_KEYWORDS.includes(first.value) && !attr))
        && out.length && out[out.length - 1].type !== 'nl') {
        if (brief) first.startsLine = true;
        k = m - 1;
        continue;
      }
    }
    out.push(t);
  }
  return out;
}

/** @param {Token} t */
function describe(t) {
  switch (t.type) {
    case 'nl': return t.value === ';' ? "';'" : 'end of line';
    case 'eof': return 'end of file';
    case 'string': return `string "${t.value}"`;
    case 'label': return `label ': ${t.value}'`;
    case 'value': return `value '${t.value}'`;
    default: return `'${t.value}'`;
  }
}

/** kebab-case → camelCase (`max-turns` → `maxTurns`). @param {string} key */
const camel = (key) => key.replace(/-+([A-Za-z0-9])/g, (_, c) => c.toUpperCase());

/** @param {Token} t @returns {string | number | boolean} */
function convertValue(t) {
  if (t.quoted) return t.value;
  if (t.value === 'true') return true;
  if (t.value === 'false') return false;
  if (/^-?\d+(\.\d+)?$/.test(t.value)) return Number(t.value);
  return t.value;
}

const CONTAINER_KEYWORDS = ['env'];

/** v0.1 keywords that v0.2 removed, with what to write instead. */
const REMOVED_KEYWORDS = {
  orchestrator: "write 'agent'; the delegate arrows show that it routes work",
  subagent: "write 'agent'; an agent that something delegates to is drawn dashed",
  exec: "write 'tool … side=write provider=builtin'",
  retrieval: "write 'tool … side=read'",
  fewshot: "write 'prompt'",
  memory: "write 'store'",
  knowledge: "write 'store'",
  guardrail: "write 'gate … by=code' or 'gate … by=model'",
  approval: "write 'gate' (a person approves by default)",
  evaluator: "write a 'modelcall' followed by a 'decision'",
  parallel: "delegate to several agents ('a => b, c') or use a fan-out count ('a =>[3] b')",
  boundary: "write 'env third-party { … }' or add trust=third-party to an env",
  group: 'groups were removed; use an env, or leave the elements ungrouped',
  window: 'context windows were removed; list what an agent reads with reads',
  wait: 'wait events were removed; use a gate or a decision',
  error: "error events were removed; draw a labelled branch to 'end failed'",
  profile: 'profiles were removed in v0.2',
  router: "write a 'model' and list fallbacks with 'on a, b'",
};
const ALL_KEYWORDS = new Set([...Object.keys(KEYWORD_TO_KIND), 'models', 'step']);

/**
 * @typedef {object} Rec  bookkeeping for one element id
 * @property {Record<string, any>} el  the element object
 * @property {boolean} declared
 * @property {number} line  line of first mention
 * @property {string} [refKind]  kind from a typed ref `k:id`, used if never declared
 * @property {string} [inFrom]  id whose `in` this element copies at the end
 * @property {boolean} [inAlways]  copy `inFrom` even though declared (tools of an mcp server)
 */

/** @typedef {{ id: string, tok: Token, refKind?: string }} Ref */
/**
 * @typedef {{ type: 'attr', key: string, value: any, tok: Token }
 *   | { type: 'on', refs: Ref[] }
 *   | { type: 'refs', kind: string, refs: Ref[], attrs: { key: string, value: any, tok: Token }[] }
 *   | { type: 'tools', tools: { name: string, side?: string, tok: Token }[], tok: Token }
 *   | { type: 'loop', attrs: { key: string, value: any, tok: Token }[] }
 *   | { type: 'via', value: string }
 *   | { type: 'at', ref: Ref }} Clause
 */

class Parser {
  /** @param {Token[]} tokens */
  constructor(tokens) {
    this.tokens = tokens;
    this.pos = 0;
    /** @type {Map<string, Rec>} */
    this.recs = new Map();
    /** @type {string[]} */
    this.order = [];
    /** @type {Record<string, any>[]} */
    this.connectors = [];
    /** @type {Record<string, any>[]} */
    this.steps = [];
    /** @type {string[]} */
    this.containers = [];
    /** @type {boolean} */
    this.runMode = false;
    /** @type {string | undefined} */
    this.title = undefined;
  }

  // -- token helpers --------------------------------------------------------

  peek(k = 0) { return this.tokens[Math.min(this.pos + k, this.tokens.length - 1)]; }
  next() { const t = this.peek(); if (t.type !== 'eof') this.pos++; return t; }
  /** @param {Token['type']} type @param {string} [value] */
  is(type, value, k = 0) { const t = this.peek(k); return t.type === type && (value === undefined || t.value === value); }
  /** @param {string} msg @param {Token} [t] @returns {never} */
  fail(msg, t = this.peek()) { throw new AmnSyntaxError(msg, t.line, t.col); }
  /** @param {Token['type']} type @param {string | undefined} value @param {string} what */
  expect(type, value, what) {
    if (!this.is(type, value)) this.fail(`expected ${what}, found ${describe(this.peek())}`);
    return this.next();
  }
  skipNl() { while (this.is('nl')) this.next(); }
  /** A plain element id (no `k:` prefix). */
  expectId(what = 'an identifier') {
    const t = this.expect('word', undefined, what);
    if (t.value.includes(':')) this.fail(`'${t.value}' is not a valid identifier here`, t);
    return t;
  }
  endStatement() {
    const t = this.peek();
    if (t.type === 'nl') { this.next(); return; }
    if (t.type === 'eof' || (t.type === 'punct' && t.value === '}')) return;
    if (t.type === 'label') this.fail("a ': label' can only end a flow statement", t);
    this.fail(`unexpected ${describe(t)}; expected the end of the statement`, t);
  }

  // -- element bookkeeping --------------------------------------------------

  /** Note a mention of `id`, creating its slot in the element order. @param {string} id @param {Token} tok */
  mention(id, tok) {
    let rec = this.recs.get(id);
    if (!rec) {
      rec = { el: { id }, declared: false, line: tok.line };
      this.recs.set(id, rec);
      this.order.push(id);
    }
    return rec;
  }

  /** @param {string} id */
  taken(id) { const r = this.recs.get(id); return !!(r && r.declared); }

  /** @param {string} base */
  autoId(base) {
    if (!this.taken(base)) return base;
    let n = 2;
    while (this.taken(`${base}-${n}`)) n++;
    return `${base}-${n}`;
  }

  /**
   * Declare an element. The innermost open container becomes its `in`.
   * @param {string} id @param {string} kind @param {Token} tok @param {string} [label]
   */
  declare(id, kind, tok, label) {
    const rec = this.mention(id, tok);
    if (rec.declared) this.fail(`duplicate id '${id}' (already declared on line ${rec.line})`, tok);
    rec.declared = true;
    rec.line = tok.line;
    rec.el.kind = kind;
    if (label !== undefined) rec.el.label = label;
    const container = this.containers[this.containers.length - 1];
    if (container) rec.el.in = container;
    return rec.el;
  }

  /** @param {Record<string, any>} c */
  connect(c) { this.connectors.push(c); return c; }

  // -- document -------------------------------------------------------------

  parseDocument() {
    this.skipNl();
    this.parseHeader();
    for (;;) {
      this.skipNl();
      if (this.is('eof')) break;
      if (this.is('punct', '}')) this.fail("unexpected '}' with no open block");
      this.parseStatement();
      this.endStatement();
    }
    return this.finish();
  }

  parseHeader() {
    const t = this.peek();
    if (!this.is('word', 'amn')) this.fail(`a document must start with 'amn ["Title"]', found ${describe(t)}`);
    this.next();
    const v = this.peek();
    if (v.type === 'word' && v.value === 'run') { this.next(); this.runMode = true; } else if (v.type === 'word' && !CLAUSE_KEYWORDS.includes(v.value)) {
      const old = ['structure', 'flow', 'context', 'deployment'].includes(v.value) ? ' (AMN 0.2 has one diagram instead of views)' : '';
      this.fail(`unexpected ${describe(v)}; the header is 'amn ["Title"]' or 'amn run ["Title"]'${old}`, v);
    }
    if (this.is('string')) this.title = this.next().value;
    const t2 = this.peek();
    if (t2.type === 'word' && CLAUSE_KEYWORDS.includes(t2.value)) this.fail(`clause '${t2.value}' must follow a declaration on the line before`, t2);
    this.endStatement();
  }

  /** Parse statements until the closing '}' of a block. @param {Token} open */
  parseBlock(open) {
    for (;;) {
      this.skipNl();
      if (this.is('punct', '}')) { this.next(); return; }
      if (this.is('eof')) this.fail(`unclosed block: '{' opened on line ${open.line} has no matching '}'`, open);
      this.parseStatement();
      this.endStatement();
    }
  }

  parseStatement() {
    const t = this.peek();
    if (t.type !== 'word') this.fail(`unexpected ${describe(t)} at the start of a statement`);
    const nxt = this.peek(1);
    const kw = t.value;
    if (kw === 'amn') this.fail("the 'amn' header may appear only once, at the start");
    if (kw === 'models' && nxt.type === 'punct' && nxt.value === '{') return this.parseModels();
    if (kw === 'step' && nxt.type === 'word') return this.parseStep();
    if (CONTAINER_KEYWORDS.includes(kw) && nxt.type === 'word') return this.parseContainer();
    if (kw === 'model' && nxt.type === 'word') {
      this.fail("'model' declarations go inside a 'models { … }' block");
    }
    if (CLAUSE_KEYWORDS.includes(kw) && !(nxt.type === 'punct' && nxt.value === '=')) {
      this.fail(`clause '${kw}' must follow a declaration on the line before`);
    }
    const nodes = this.parseNodeList();
    if (this.is('arrow')) return this.parseFlow(nodes);
    const ref = nodes.find((n) => !n.decl);
    if (ref) {
      const after = this.peek();
      if (nodes.length === 1 && (after.type === 'word' || after.type === 'string')) {
        const hint = /** @type {Record<string,string>} */ (REMOVED_KEYWORDS)[ref.tok.value];
        this.fail(hint ? `'${ref.tok.value}' is not in AMN 0.2: ${hint}` : `unknown keyword '${ref.tok.value}'`, ref.tok);
      }
      this.fail(`expected an arrow after '${ref.tok.value}', found ${describe(after)}`, after);
    }
    const end = nodes.find((n) => n.end);
    if (end) this.fail("'end' events can only be written inside a flow statement (for example 'a -> end returned')", end.tok);
    return undefined;
  }

  parseModels() {
    this.next();
    const open = this.next();
    for (;;) {
      this.skipNl();
      if (this.is('punct', '}')) { this.next(); return; }
      if (this.is('eof')) this.fail(`unclosed block: '{' opened on line ${open.line} has no matching '}'`, open);
      const kwTok = this.peek();
      if (!(kwTok.type === 'word' && kwTok.value === 'model')) {
        this.fail(`expected 'model' inside models { }, found ${describe(kwTok)}`);
      }
      this.next();
      const idTok = this.expectId('a model id');
      const label = this.is('string') ? this.next().value : undefined;
      const el = this.declare(idTok.value, KEYWORD_TO_KIND[kwTok.value], idTok, label);
      this.applyClauses(el, this.parseClauses());
      this.endStatement();
    }
  }

  /**
   * `env [<env-kind>] <id> ["Label"] [attrs] { … }`. The kind is optional: a
   * third-party place whose host is unknown is written `env third-party { … }`.
   */
  parseContainer() {
    this.next();
    let env;
    const first = this.peek();
    const firstEnv = first.type === 'word' ? (/** @type {Record<string,string>} */ (ENV_ALIASES)[first.value] || first.value) : '';
    if (first.type === 'word' && this.is('word', undefined, 1) && !this.is('punct', '=', 2)) {
      if (!ENV_KINDS.includes(firstEnv)) {
        this.fail(`unknown environment kind '${first.value}'; expected one of ${ENV_KINDS.join(', ')} (or client)`, first);
      }
      this.next();
      env = firstEnv;
    }
    const idTok = this.expectId('an id for the environment');
    let id = idTok.value;
    if (TRUST_LEVELS.includes(id) && this.taken(id)) id = this.autoId(id);
    const label = this.is('string') ? this.next().value : undefined;
    const el = this.declare(id, 'environment', idTok, label);
    if (env) el.env = env;
    this.applyClauses(el, this.parseClauses());
    if (el.trust === undefined && TRUST_LEVELS.includes(idTok.value) && idTok.value !== 'internal') el.trust = idTok.value;
    this.skipNl();
    const open = this.expect('punct', '{', "'{' to open the env block");
    this.containers.push(id);
    this.parseBlock(open);
    this.containers.pop();
  }

  parseStep() {
    this.next();
    const fromTok = this.expectId('the acting element of the step');
    this.mention(fromTok.value, fromTok);
    /** @type {Record<string, any>} */
    const step = { from: fromTok.value };
    if (this.is('arrow')) {
      const arrow = this.next();
      const toTok = this.expectId('the target of the step');
      this.mention(toTok.value, toTok);
      step.to = toTok.value;
      step.kind = ARROWS[/** @type {keyof typeof ARROWS} */ (arrow.value)];
    }
    if (this.is('string')) step.summary = this.next().value;
    for (const c of this.parseClauses({ allowKind: true })) {
      if (c.type !== 'attr') this.fail('a step takes only key=value attributes');
      step[c.key] = c.value;
    }
    this.steps.push(step);
  }

  // -- nodes and flows ------------------------------------------------------

  /**
   * @typedef {{ ids: string[], decl: boolean, end?: boolean, tok: Token }} Node
   */

  /** @returns {Node[]} */
  parseNodeList() {
    const nodes = [this.parseNode()];
    while (this.is('punct', ',')) {
      this.next();
      nodes.push(this.parseNode());
    }
    return nodes;
  }

  /** @returns {Node} */
  parseNode() {
    const t = this.peek();
    if (t.type !== 'word') this.fail(`expected an element, found ${describe(t)}`);
    const nxt = this.peek(1);
    const kw = t.value;
    if (kw === 'end' && nxt.type === 'word') return this.parseEnd();
    if (kw === 'start' && nxt.type === 'word') return this.parseEvent();
    if (SIMPLE_KEYWORDS.includes(kw) && nxt.type === 'word') return this.parseDeclGroup();
    if (CONTAINER_KEYWORDS.includes(kw) && nxt.type === 'word') this.fail(`a ${kw} block cannot appear inside a flow statement`);
    if (kw === 'model' && nxt.type === 'word') this.fail("'model' declarations go inside a 'models { … }' block");
    this.next();
    if (kw.includes(':')) {
      this.fail(`typed reference '${kw}' is only allowed in reads/writes/readwrites clauses (to label a connector, put a space after ':')`, t);
    }
    this.mention(kw, t);
    return { ids: [kw], decl: false, tok: t };
  }

  /** `<keyword> id ["Label"] {, id ["Label"]} <clauses…>` @returns {Node} */
  parseDeclGroup() {
    const kwTok = this.next();
    const kind = KEYWORD_TO_KIND[kwTok.value];
    /** @type {{ tok: Token, label?: string }[]} */
    const items = [];
    for (;;) {
      const idTok = this.expectId(`an id after '${kwTok.value}'`);
      items.push({ tok: idTok, label: this.is('string') ? this.next().value : undefined });
      if (this.is('punct', ',') && this.is('word', undefined, 1) && !ALL_KEYWORDS.has(this.peek(1).value)) {
        this.next();
        continue;
      }
      break;
    }
    const els = items.map((it) => this.declare(it.tok.value, kind, it.tok, it.label));
    const clauses = this.parseClauses({ allowAt: kind === 'hook' });
    for (const el of els) this.applyClauses(el, clauses);
    return { ids: els.map((e) => e.id), decl: true, tok: kwTok };
  }

  /** `start <trigger> [id] ["Label"] …` @returns {Node} */
  parseEvent() {
    const kwTok = this.next();
    const trigTok = this.expectId('a trigger');
    const trigger = /** @type {Record<string,string>} */ (TRIGGER_ALIASES)[trigTok.value] || trigTok.value;
    if (!START_TRIGGERS.includes(trigger)) {
      this.fail(`unknown start trigger '${trigTok.value}'; expected one of ${START_TRIGGERS.join(', ')}`, trigTok);
    }
    const idTok = this.optionalEventId();
    const label = this.is('string') ? this.next().value : undefined;
    const id = idTok ? idTok.value : this.autoId('start');
    const el = this.declare(id, 'start', idTok || kwTok, label);
    el.trigger = trigger;
    this.applyClauses(el, this.parseClauses());
    return { ids: [id], decl: true, tok: kwTok };
  }

  /** An optional event id: a word that is not a clause keyword or an attribute key. */
  optionalEventId() {
    const t = this.peek();
    if (t.type !== 'word' || CLAUSE_KEYWORDS.includes(t.value)) return undefined;
    if (this.is('punct', '=', 1)) return undefined;
    return this.expectId();
  }

  /** `end <outcome> ["Label"] [attrs]` — always a new element. @returns {Node} */
  parseEnd() {
    const kwTok = this.next();
    const outTok = this.expectId('an end outcome');
    const outcome = /** @type {Record<string,string>} */ (OUTCOME_ALIASES)[outTok.value] || outTok.value;
    if (!END_OUTCOMES.includes(outcome)) {
      this.fail(`unknown end outcome '${outTok.value}'; expected one of ${END_OUTCOMES.join(', ')}`, outTok);
    }
    const label = this.is('string') ? this.next().value : undefined;
    const id = this.autoId(`end-${outcome}`);
    const el = this.declare(id, 'end', kwTok, label);
    el.outcome = outcome;
    this.applyClauses(el, this.parseClauses());
    return { ids: [id], decl: true, end: true, tok: kwTok };
  }

  /** @param {Node[]} first */
  parseFlow(first) {
    let left = first.flatMap((n) => n.ids);
    /** @type {Record<string, any>[]} */
    let lastMade = [];
    while (this.is('arrow')) {
      const arrow = this.next();
      /** @type {{ returns?: boolean, count?: number | string, async?: boolean, context?: string, order?: number }} */
      const fan = {};
      if (arrow.value === '=>>') fan.returns = false;
      if (this.is('punct', '[')) {
        const delegate = arrow.value === '=>' || arrow.value === '=>>';
        if (!delegate && !ORDER_KINDS.has(ARROWS[/** @type {keyof typeof ARROWS} */ (arrow.value)])) this.fail(`'${arrow.value}' takes no options in '[…]'`);
        this.next();
        if (delegate) this.parseDelegateOptions(fan);
        this.parseOrder(fan);
        this.expect('punct', ']', "']' to close the options");
      }
      if (this.is('nl') || this.is('eof') || this.is('label')) this.fail(`expected an element after '${arrow.value}'`);
      const right = this.parseNodeList().flatMap((n) => n.ids);
      const kind = ARROWS[/** @type {keyof typeof ARROWS} */ (arrow.value)];
      lastMade = [];
      for (const l of left) {
        for (const r of right) {
          lastMade.push(this.connect({ from: l, to: r, kind, ...fan }));
        }
      }
      left = right;
    }
    if (this.is('label')) {
      const label = this.next().value;
      for (const c of lastMade) c.label = label;
    }
  }

  /**
   * The `count, async, context=full|brief` part of `[…]`, after the `[`. Each part is optional, in that order.
   * @param {{ count?: number | string, async?: boolean, context?: string }} fan
   */
  parseDelegateOptions(fan) {
    const n = this.peek();
    if (n.type === 'number' && /^\d+$/.test(n.value) && Number(n.value) >= 1) fan.count = Number(n.value);
    else if (n.type === 'punct' && n.value === '*') fan.count = '*';
    else if (n.type !== 'word') this.fail(`expected a count (a whole number from 1, or *), 'async', 'context=' or 'order=' in '[…]', found ${describe(n)}`);
    if (fan.count !== undefined) {
      this.next();
      if (this.is('punct', ',')) this.next();
    }
    if (this.is('word') && !this.is('punct', '=', 1)) {
      const m = this.next();
      if (m.value !== 'async') this.fail(`unknown mode '${m.value}'; expected async`, m);
      fan.async = true;
      if (this.is('punct', ',')) this.next();
    }
    if (this.is('word', 'context')) {
      const k = this.next();
      if (!this.is('punct', '=')) this.fail("expected '=' after 'context'", k);
      this.next();
      const v = this.expect('value', undefined, 'full or brief');
      if (!CONTEXT_MODES.includes(v.value)) this.fail(`unknown context '${v.value}'; expected one of ${CONTEXT_MODES.join(', ')}`, v);
      fan.context = v.value;
      if (this.is('punct', ',') && !this.is('punct', ']', 1)) this.next();
    }
  }

  /** `order=<n>`, the last option in `[…]`; the only one on `->` and `~>`. @param {{ order?: number }} fan */
  parseOrder(fan) {
    if (this.is('punct', ']') && Object.keys(fan).length) return;
    const k = this.next();
    if (k.type !== 'word' || k.value !== 'order' || !this.is('punct', '=')) this.fail(`unknown option ${describe(k)}; expected order=1, or context=full or context=brief on a delegate`, k);
    this.next();
    const v = this.expect('value', undefined, 'a whole number from 1');
    const n = convertValue(v);
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 1) this.fail(`"order" must be a whole number from 1, found '${v.value}'`, v);
    fan.order = /** @type {number} */ (n);
  }

  // -- clauses --------------------------------------------------------------

  /** @param {{ allowAt?: boolean, allowKind?: boolean }} [opts] @returns {Clause[]} */
  parseClauses(opts = {}) {
    /** @type {Clause[]} */
    const clauses = [];
    /** @type {{ key: string, value: any, tok: Token }[] | null} */
    let attrSink = null;
    for (;;) {
      const t = this.peek();
      if (t.type !== 'word') break;
      if (this.is('punct', '=', 1)) {
        this.next();
        this.next();
        const v = this.expect('value', undefined, 'a value');
        if (t.value.includes(':') || t.value.includes('.')) this.fail(`'${t.value}' is not a valid attribute name`, t);
        const key = camel(t.value);
        if (key === 'id' || (key === 'kind' && !opts.allowKind)) this.fail(`'${key}' cannot be set with an attribute`, t);
        const attr = { key, value: convertValue(v), tok: t };
        if (t.startsLine) attrSink = null; // on its own line it is about the element, not the clause above
        if (attrSink) attrSink.push(attr);
        else clauses.push({ type: 'attr', ...attr });
        continue;
      }
      const kw = t.value;
      if (kw === 'on') {
        this.next();
        clauses.push({ type: 'on', refs: this.parseRefList(false) });
        attrSink = null;
      } else if (kw in REF_CLAUSES) {
        this.next();
        const clause = { type: /** @type {'refs'} */ ('refs'), kind: REF_CLAUSES[/** @type {keyof typeof REF_CLAUSES} */ (kw)], refs: this.parseRefList(true), attrs: [] };
        clauses.push(clause);
        attrSink = clause.attrs;
      } else if (kw === 'tools') {
        this.next();
        /** @type {{ name: string, side?: string, tok: Token }[]} */
        const tools = [];
        do {
          if (tools.length) this.next();
          const nameTok = this.expectId('a tool name');
          if (nameTok.value.includes('.')) this.fail(`tool name '${nameTok.value}' cannot contain '.'`, nameTok);
          /** @type {{ name: string, side?: string, tok: Token }} */
          const tool = { name: nameTok.value, tok: nameTok };
          if (this.is('punct', '(')) {
            this.next();
            const sideTok = this.expectId(`a side effect (${SIDES.join(', ')})`);
            if (!SIDES.includes(sideTok.value)) this.fail(`unknown side '${sideTok.value}'; expected one of ${SIDES.join(', ')}`, sideTok);
            tool.side = sideTok.value;
            this.expect('punct', ')', "')'");
          }
          tools.push(tool);
        } while (this.is('punct', ','));
        clauses.push({ type: 'tools', tools, tok: t });
        attrSink = null;
      } else if (kw === 'loop') {
        this.next();
        const clause = { type: /** @type {'loop'} */ ('loop'), attrs: [] };
        clauses.push(clause);
        attrSink = clause.attrs;
      } else if (kw === 'via') {
        this.next();
        const v = this.peek();
        if (v.type !== 'word' && v.type !== 'string') this.fail(`expected a channel after 'via', found ${describe(v)}`);
        this.next();
        clauses.push({ type: 'via', value: v.value });
        attrSink = null;
      } else if (kw === 'at' && opts.allowAt) {
        this.next();
        const r = this.expectId('the agent the hook is attached to');
        clauses.push({ type: 'at', ref: { id: r.value, tok: r } });
        attrSink = null;
      } else {
        break;
      }
    }
    return clauses;
  }

  /** @param {boolean} typed allow `k:id` refs @returns {Ref[]} */
  parseRefList(typed) {
    /** @type {Ref[]} */
    const refs = [];
    do {
      if (refs.length) this.next();
      const t = this.expect('word', undefined, typed ? 'a reference (id or kind:id)' : 'an id');
      const colon = t.value.indexOf(':');
      if (colon < 0) { refs.push({ id: t.value, tok: t }); continue; }
      if (!typed) this.fail(`'${t.value}': a typed reference is not allowed here`, t);
      const k = t.value.slice(0, colon);
      const kind = coreKind(k);
      if (!kind || ELEMENT_KINDS[kind].container || kind === 'end' || kind === 'start') {
        this.fail(`unknown element keyword '${k}' in reference '${t.value}'`, t);
      }
      refs.push({ id: t.value.slice(colon + 1), tok: t, refKind: kind });
    } while (this.is('punct', ','));
    return refs;
  }

  /** Apply parsed clauses to one declared element. @param {Record<string, any>} el @param {Clause[]} clauses */
  applyClauses(el, clauses) {
    for (const c of clauses) {
      switch (c.type) {
        case 'attr':
          el[c.key] = c.value;
          break;
        case 'on':
          for (const r of c.refs) this.mention(r.id, r.tok);
          el.model = c.refs.length === 1 ? c.refs[0].id : c.refs.map((r) => r.id);
          break;
        case 'refs':
          for (const r of c.refs) {
            const rec = this.mention(r.id, r.tok);
            if (r.refKind && !rec.refKind) { rec.refKind = r.refKind; if (!rec.declared) rec.inFrom = el.id; }
            this.connect(c.kind === 'read' ? { from: r.id, to: el.id, kind: 'read' } : { from: el.id, to: r.id, kind: c.kind });
            for (const a of c.attrs) rec.el[a.key] = a.value;
          }
          break;
        case 'tools': {
          if (effectiveKind(el) !== 'mcp-server') this.fail("a 'tools' clause is only allowed on an mcp declaration", c.tok);
          for (const tool of c.tools) {
            const t = this.declare(`${el.id}.${tool.name}`, 'tool', tool.tok, tool.name);
            if (tool.side) t.side = tool.side;
            t.server = el.id;
            const rec = /** @type {Rec} */ (this.recs.get(t.id));
            rec.inFrom = el.id;
            rec.inAlways = true;
          }
          break;
        }
        case 'loop':
          el.loop = {};
          for (const a of c.attrs) el.loop[a.key] = a.value;
          break;
        case 'via':
          el.channel = c.value;
          break;
        case 'at':
          this.mention(c.ref.id, c.ref.tok);
          el.attachedTo = c.ref.id;
          break;
        default:
          break;
      }
    }
  }

  // -- result ---------------------------------------------------------------

  finish() {
    /** @type {Record<string, any>[]} */
    const elements = [];
    for (const id of this.order) {
      const rec = /** @type {Rec} */ (this.recs.get(id));
      if (!rec.declared) {
        if (!rec.refKind) continue; // undeclared reference: the linter reports it (invalid)
        rec.el.kind = rec.refKind;
        if (rec.el.label === undefined) rec.el.label = id;
      }
      if (rec.inFrom && (!rec.declared || rec.inAlways)) {
        const owner = this.recs.get(rec.inFrom);
        const ownerIn = owner && owner.el.in;
        if (ownerIn !== undefined) rec.el.in = ownerIn;
        else delete rec.el.in;
      }
      elements.push(rec.el);
    }
    const byId = new Map(elements.map((e) => [e.id, e]));
    /** @param {string} from */
    const readOrWrite = (from) => {
      const k = effectiveKind(byId.get(from));
      return k && CONTEXT_KINDS.has(k) ? 'read' : 'write';
    };
    for (const c of this.connectors) if (c.kind === 'read-or-write') c.kind = readOrWrite(c.from);
    for (const s of this.steps) if (s.kind === 'read-or-write') s.kind = readOrWrite(s.from);

    /** @type {Record<string, any>} */
    const doc = { amn: AMN_VERSION };
    if (this.title !== undefined) doc.meta = { title: this.title };
    if (this.runMode) doc.mode = 'run';
    doc.elements = elements.map(orderElementKeys);
    doc.connectors = this.connectors.map(orderConnectorKeys);
    if (this.steps.length) {
      doc.run = {
        steps: this.steps.map((s, i) => {
          const { n, from, to, kind, summary, ...rest } = s;
          return strip({ n: n === undefined ? i + 1 : n, from, to, kind, summary, ...rest });
        }),
      };
    }
    return doc;
  }
}

/** Drop undefined values. @param {Record<string, any>} o */
function strip(o) {
  for (const k of Object.keys(o)) if (o[k] === undefined) delete o[k];
  return o;
}

/** @param {Record<string, any>} el */
function orderElementKeys(el) {
  const { id, kind, label, in: inside, ...rest } = el;
  return strip({ id, kind, label, in: inside, ...rest });
}

/** @param {Record<string, any>} c */
function orderConnectorKeys(c) {
  const { from, to, kind, label, returns, count, async: isAsync, context, order, ...rest } = c;
  return strip({ from, to, kind, label, returns, count, async: isAsync, context, order, ...rest });
}

/**
 * Parse AMN text into a JSON model (docs/model.md).
 *
 * References to ids that are never declared are kept in connectors and run
 * steps so the linter can report them (rule `invalid`); everything else that does not
 * follow the grammar throws an {@link AmnSyntaxError}.
 *
 * @param {string} text
 * @returns {Record<string, any>} the AMN document
 * @throws {AmnSyntaxError}
 */
export function parse(text) {
  return new Parser(tokenize(text)).parseDocument();
}
