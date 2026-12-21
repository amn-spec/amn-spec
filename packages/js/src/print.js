// @ts-check
/**
 * JSON model → canonical AMN text (docs/model.md, "Printing JSON back to text").
 *
 * The printer walks elements and connectors in model order and emits the
 * statements that make a parser rebuild the same arrays in the same order:
 * elements nest in their container blocks, models go in `models { }`
 * blocks, `runs-on`/`read`/`write`/`read-write`/`produces` connectors become
 * clauses on their owner's declaration where the order allows, and every
 * other connector becomes one flow statement. `end` events are written
 * inline in the first flow statement that reaches them.
 *
 * Text cannot express everything JSON can (meta other than the title, more
 * than one view, view options, connector ids or `inferred`, nested attribute
 * values, end events without connectors). Those parts are dropped.
 *
 * @module print
 */

import {
  KIND_TO_KEYWORD, KIND_TO_ARROW, ENV_KINDS, TRUST_LEVELS, SIDES, CONTEXT_KINDS,
  START_TRIGGERS, WAIT_TRIGGERS, END_OUTCOMES, ELEMENT_KINDS, isProfileKind, effectiveKind,
  CLAUSE_KEYWORDS,
} from './catalogue.js';

const IDENT = /^[A-Za-z][A-Za-z0-9_-]*$/;
const ELEMENT_ID = /^[A-Za-z][A-Za-z0-9_-]*(\.[A-Za-z][A-Za-z0-9_-]*)?$/;
const BARE_VALUE = /^[A-Za-z0-9_.:/@+%-]+$/;
const CLAUSE_KINDS = new Set(['runs-on', 'read', 'write', 'read-write', 'produces']);
const CLAUSE_WORD = { read: 'reads', write: 'writes', 'read-write': 'readwrites', produces: 'produces' };

/** Quote a string for AMN text. Line breaks cannot be written and become spaces. @param {string} s */
export function quote(s) {
  return `"${String(s).replace(/\r?\n/g, ' ').replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

/** Format an attribute value, or undefined if text cannot express it. @param {unknown} v */
function formatValue(v) {
  if (typeof v === 'boolean') return String(v);
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : undefined;
  if (typeof v !== 'string') return undefined;
  if (v !== 'true' && v !== 'false' && !/^-?\d+(\.\d+)?$/.test(v) && BARE_VALUE.test(v)) return v;
  return quote(v);
}

/** `key=value` pairs for an object's fields, skipping `skip` and unprintable values. @param {Record<string, any>} obj @param {Set<string>} skip */
function formatAttrs(obj, skip) {
  const out = [];
  for (const [k, v] of Object.entries(obj)) {
    if (skip.has(k) || !IDENT.test(k)) continue;
    const f = formatValue(v);
    if (f !== undefined) out.push(`${k}=${f}`);
  }
  return out;
}

/** A word that can be written as a bare identifier. @param {unknown} s */
const isWord = (s) => typeof s === 'string' && IDENT.test(s) && !CLAUSE_KEYWORDS.includes(s);

class Printer {
  /** @param {Record<string, any>} model */
  constructor(model) {
    this.model = model;
    /** @type {Record<string, any>[]} */
    this.els = Array.isArray(model.elements) ? model.elements.filter((e) => e && typeof e === 'object') : [];
    /** @type {Record<string, any>[]} */
    this.conns = Array.isArray(model.connectors) ? model.connectors.filter((c) => c && typeof c === 'object') : [];
    /** @type {Map<string, Record<string, any>>} */
    this.byId = new Map();
    /** @type {Map<string, number>} */
    this.index = new Map();
    this.els.forEach((e, i) => {
      if (!this.byId.has(e.id)) { this.byId.set(e.id, e); this.index.set(e.id, i); }
    });
    /** ids whose slot in the element order the text has created */
    this.mentioned = new Set();
    /** ids the text has fully written */
    this.done = new Set();
    /** ids the parser will consider declared at this point (for automatic ids) */
    this.taken = new Set();
    /** connector indexes already written */
    this.printed = new Set();
    this.p = 0; // first element index not yet mentioned
    this.j = 0; // first connector index not yet printed
    /** @type {string[]} open container ids */
    this.stack = [];
    /** @type {string[]} */
    this.lines = [];
    /** container id → ids of elements inside it at any depth */
    /** @type {Map<string, string[]>} */
    this.descendants = new Map();
    for (const e of this.els) {
      for (const c of this.chain(e.in)) {
        if (!this.descendants.has(c)) this.descendants.set(c, []);
        /** @type {string[]} */ (this.descendants.get(c)).push(e.id);
      }
    }
  }

  /** Container ids from `id` outwards (cycle-safe). @param {unknown} id */
  chain(id) {
    const out = [];
    let cur = id;
    while (typeof cur === 'string' && !out.includes(cur)) {
      out.push(cur);
      const el = this.byId.get(cur);
      cur = el && el.in;
    }
    return out;
  }

  get indent() { return '  '.repeat(this.stack.length + 1); }
  /** @param {string} text */
  emit(text) { this.lines.push(this.indent + text); }

  // -- element order bookkeeping --------------------------------------------

  advance() { while (this.p < this.els.length && this.mentioned.has(this.els[this.p].id)) this.p++; }

  /**
   * Can these ids be mentioned now, in this order, without changing the element order?
   * @param {string[]} ids @param {(id: string) => boolean} [allowNew] which new ids may be created here
   */
  canMention(ids, allowNew = () => true) {
    const seen = new Set();
    let p = this.p;
    for (const id of ids) {
      if (this.mentioned.has(id) || seen.has(id) || !this.byId.has(id)) continue;
      while (p < this.els.length && (this.mentioned.has(this.els[p].id) || seen.has(this.els[p].id))) p++;
      if (p >= this.els.length || this.els[p].id !== id || !allowNew(id)) return false;
      seen.add(id);
    }
    return true;
  }

  /** @param {string} id */
  mention(id) {
    if (!this.byId.has(id)) return;
    this.mentioned.add(id);
    this.advance();
  }

  // -- containers -----------------------------------------------------------

  /**
   * Make `target` the innermost open container if possible, closing blocks as
   * needed. Returns true when an explicit `in=` is needed instead.
   * @param {unknown} target
   */
  enter(target) {
    const chain = typeof target === 'string' ? this.chain(target) : [];
    while (this.stack.length && !chain.includes(this.stack[this.stack.length - 1])) this.close();
    const top = this.stack[this.stack.length - 1];
    return typeof target === 'string' ? top !== target : false;
  }

  close() {
    this.stack.pop();
    this.emit('}');
  }

  /** Close every open block whose contents have all been written. */
  closeFinished() {
    while (this.stack.length) {
      const top = this.stack[this.stack.length - 1];
      const inside = this.descendants.get(top) || [];
      if (!inside.every((id) => this.done.has(id))) break;
      this.close();
    }
  }

  // -- main loop ------------------------------------------------------------

  run() {
    const m = this.model;
    const view = Array.isArray(m.views) && m.views[0] && typeof m.views[0].type === 'string' ? m.views[0].type : 'structure';
    const title = m.meta && typeof m.meta.title === 'string' ? ` ${quote(m.meta.title)}` : '';
    this.lines.push(`amn ${view}${title}`);
    for (const pr of Array.isArray(m.profiles) ? m.profiles : []) {
      if (pr && isWord(pr.prefix)) this.emit(`profile ${pr.prefix}${pr.version !== undefined ? ` ${quote(String(pr.version))}` : ''}`);
    }

    for (;;) {
      while (this.j < this.conns.length && this.printed.has(this.j)) this.j++;
      const c = this.conns[this.j];
      if (c && this.flowReady(c)) { this.printFlow(this.j); continue; }
      const next = this.els.find((e) => !this.done.has(e.id));
      if (next) {
        if (next.kind === 'end') this.placeEnd(next);
        else this.declare(next);
        this.closeFinished();
        continue;
      }
      if (c) {
        // Only connectors to missing elements or without a text form are left.
        if (this.flowArrow(c)) this.printFlow(this.j);
        else this.printed.add(this.j);
        continue;
      }
      break;
    }
    while (this.stack.length) this.close();
    this.printSteps();
    return this.lines.join('\n') + '\n';
  }

  // -- flow statements ------------------------------------------------------

  /** The arrow for a connector written as a flow statement, if it has one. @param {Record<string, any>} c */
  flowArrow(c) {
    const arrow = /** @type {Record<string, string>} */ (KIND_TO_ARROW)[c.kind];
    if (!arrow) return undefined;
    if (c.kind === 'read' || c.kind === 'write') {
      const k = effectiveKind(this.byId.get(c.from));
      const fromContext = !!k && (CONTEXT_KINDS.has(k) || k === 'skill');
      if ((c.kind === 'read') !== fromContext) return undefined;
    }
    if (!ELEMENT_ID.test(String(c.from)) || !ELEMENT_ID.test(String(c.to))) return undefined;
    return arrow;
  }

  /** Ends as written left to right. @param {Record<string, any>} c */
  flowEnds(c) { return c.kind === 'return' ? [c.to, c.from] : [c.from, c.to]; }

  /** Can connector `c` be written now as a flow statement? @param {Record<string, any>} c */
  flowReady(c) {
    if (!this.flowArrow(c)) return false;
    if (CLAUSE_KINDS.has(c.kind) && this.isClauseFor(c, this.owner(c)) && !this.done.has(this.owner(c))) return false;
    return this.canMention(this.flowEnds(c), (id) => this.inlineEnd(id));
  }

  /** @param {string} id */
  inlineEnd(id) {
    const e = this.byId.get(id);
    return !!e && e.kind === 'end' && !this.done.has(id) && END_OUTCOMES.includes(e.outcome);
  }

  /** @param {number} index */
  printFlow(index) {
    const c = this.conns[index];
    const [left, right] = this.flowEnds(c);
    const arrow = this.flowArrow(c) || '->';
    const newEnds = [left, right].filter((id) => !this.mentioned.has(id) && this.inlineEnd(id));
    let needIn = false;
    if (newEnds.length) needIn = this.enter(/** @type {Record<string, any>} */ (this.byId.get(newEnds[0])).in);
    /** @param {string} id */
    const node = (id) => {
      if (this.mentioned.has(id) || !newEnds.includes(id)) { this.mention(id); return String(id); }
      const e = /** @type {Record<string, any>} */ (this.byId.get(id));
      const text = this.endText(e, needIn || (e.in !== undefined && e.in !== this.stack[this.stack.length - 1]));
      this.mention(id);
      this.done.add(id);
      this.taken.add(id);
      return text;
    };
    const l = node(left);
    let fan = '';
    if (c.cardinality !== undefined && (c.cardinality === '*' || (Number.isInteger(c.cardinality) && c.cardinality >= 1))) {
      fan = `[${c.cardinality}${c.mode === 'parallel' || c.mode === 'async' ? `, ${c.mode}` : ''}]`;
    }
    const r = node(right);
    let label = '';
    if (typeof c.label === 'string' && c.label !== '') {
      label = /^[^\s";#][^;#]*$/.test(c.label) && c.label.trim() === c.label ? ` : ${c.label}` : ` : ${quote(c.label)}`;
    }
    this.emit(`${l} ${arrow}${fan} ${r}${label}`);
    this.printed.add(index);
    this.closeFinished();
  }

  /** @param {Record<string, any>} e @param {boolean} withIn */
  endText(e, withIn) {
    const skip = new Set(['id', 'kind', 'label', 'in', 'outcome', 'loop']);
    const parts = ['end', e.outcome];
    if (typeof e.label === 'string') parts.push(quote(e.label));
    parts.push(...formatAttrs(e, skip));
    if (withIn && typeof e.in === 'string') parts.push(`in=${e.in}`);
    return parts.join(' ');
  }

  /** An `end` element is next: write it with the first flow statement that reaches it. @param {Record<string, any>} e */
  placeEnd(e) {
    if (!this.mentioned.has(e.id) && END_OUTCOMES.includes(e.outcome)) {
      for (let k = this.j; k < this.conns.length; k++) {
        if (this.printed.has(k)) continue;
        const c = this.conns[k];
        if ((c.from === e.id || c.to === e.id) && this.flowArrow(c)) {
          this.printFlow(k);
          if (this.done.has(e.id)) return;
          break;
        }
      }
    }
    this.mention(e.id);
    this.done.add(e.id);
    this.emit(`# end event '${e.id}' cannot be written in text: it has no flow connector or no valid outcome`);
  }

  // -- declarations ---------------------------------------------------------

  /** The element that owns a clause connector. @param {Record<string, any>} c */
  owner(c) { return c.kind === 'read' ? c.to : c.from; }

  /** Is `c` a plain clause connector of element `id`? @param {Record<string, any>} c @param {string} id */
  isClauseFor(c, id) {
    if (!CLAUSE_KINDS.has(c.kind) || this.owner(c) !== id) return false;
    const extra = Object.keys(c).filter((k) => !['from', 'to', 'kind', 'order'].includes(k));
    if (extra.length) return false;
    return c.kind === 'runs-on' || c.order === undefined;
  }

  /** Can element `ref` be created by a typed reference `k:id` from `owner`? @param {Record<string, any>} ref @param {Record<string, any>} owner */
  typedRefOk(ref, owner) {
    const kind = ref.kind;
    const info = ELEMENT_KINDS[kind];
    if (!info || info.container || info.family === 'event' || info.family === 'model') return false;
    if (ref.label !== ref.id || !IDENT.test(ref.id)) return false;
    if (ref.in !== owner.in) return false;
    return true;
  }

  /**
   * Take the clause connectors of `e` that come next in connector order, plus
   * any later ones that have no other text form. Returns clause strings and
   * the ids they create, in order.
   * @param {Record<string, any>} e
   */
  takeClauses(e) {
    /** @type {{ c: Record<string, any>, typed: boolean }[]} */
    const taken = [];
    const typedIds = new Set();
    let k = this.j;
    for (; k < this.conns.length; k++) {
      if (this.printed.has(k)) continue;
      const c = this.conns[k];
      if (!this.isClauseFor(c, e.id)) break;
      const other = c.kind === 'read' ? c.from : c.to;
      if (!this.canMention([other])) break;
      const ref = this.byId.get(other);
      const isNew = !!ref && !this.mentioned.has(other);
      this.mention(other);
      const typed = isNew && c.kind !== 'runs-on' && !!ref && this.typedRefOk(ref, e);
      if (typed) typedIds.add(other);
      taken.push({ c, typed });
      this.printed.add(k);
    }
    // Clause-only connectors of e further on can only be written here.
    for (; k < this.conns.length; k++) {
      if (this.printed.has(k)) continue;
      const c = this.conns[k];
      if (!CLAUSE_KINDS.has(c.kind) || this.owner(c) !== e.id || this.flowArrow(c)) continue;
      this.mention(c.kind === 'read' ? c.from : c.to);
      taken.push({ c, typed: false });
      this.printed.add(k);
    }

    /** @type {string[]} */
    const clauses = [];
    let i = 0;
    while (i < taken.length) {
      const { c } = taken[i];
      if (c.kind === 'runs-on') {
        const group = [c.to];
        i++;
        if (c.order === 1) {
          while (i < taken.length && taken[i].c.kind === 'runs-on' && taken[i].c.order === group.length + 1) group.push(taken[i++].c.to);
        }
        clauses.push(`on ${group.join(', ')}`);
        continue;
      }
      const word = /** @type {Record<string,string>} */ (CLAUSE_WORD)[c.kind];
      const refs = [];
      let attrs = /** @type {string[]} */ ([]);
      while (i < taken.length && taken[i].c.kind === c.kind) {
        const t = taken[i];
        const other = t.c.kind === 'read' ? t.c.from : t.c.to;
        const ref = this.byId.get(other);
        if (t.typed && ref) {
          const a = formatAttrs(ref, new Set(['id', 'kind', 'label', 'in']));
          if (a.length && refs.length) break; // a ref with attributes gets its own clause
          refs.push(`${KIND_TO_KEYWORD[ref.kind]}:${other}`);
          this.done.add(other);
          i++;
          if (a.length) { attrs = a; break; }
        } else {
          refs.push(String(other));
          i++;
        }
      }
      clauses.push([word, refs.join(', '), ...attrs].join(' '));
    }
    for (const id of typedIds) this.done.add(id);
    return clauses;
  }

  /** @param {Record<string, any>} e */
  declare(e) {
    const kind = e.kind;
    if (kind === 'model' || kind === 'model-router') return this.declareModels(e);
    const needIn = this.enter(e.in);
    this.mention(e.id);
    this.done.add(e.id);
    const head = this.headFor(e, needIn);
    if (head === undefined) {
      this.emit(`# element '${e.id}' (kind '${kind}') cannot be written in text`);
      return;
    }
    this.taken.add(e.id);
    const isContainer = !!ELEMENT_KINDS[kind] && !!ELEMENT_KINDS[kind].container;
    this.writeDeclaration(head, e, isContainer ? ' {' : '');
    if (isContainer) this.stack.push(e.id);
  }

  /**
   * Write `head`, the element's loop and tools, and its clauses. Runs-on clauses
   * stay on the first line; the others go on continuation lines.
   * @param {string} head @param {Record<string, any>} e @param {string} tail
   */
  writeDeclaration(head, e, tail) {
    const parts = [head];
    parts.push(...this.toolsClause(e));
    const clauses = this.takeClauses(e);
    while (clauses.length && clauses[0].startsWith('on ')) parts.push(/** @type {string} */ (clauses.shift()));
    if (e.loop && typeof e.loop === 'object' && !Array.isArray(e.loop)) {
      parts.push(['loop', ...formatAttrs(e.loop, new Set())].join(' '));
    }
    if (!clauses.length) { this.emit(parts.join(' ') + tail); return; }
    this.emit(parts.join(' '));
    clauses.forEach((cl, i) => this.emit(`  ${cl}${i === clauses.length - 1 ? tail : ''}`));
  }

  /** The `tools a(read), b(write)` clause for an MCP server's tools that follow it. @param {Record<string, any>} e */
  toolsClause(e) {
    if (effectiveKind(e) !== 'mcp-server') return [];
    const tools = [];
    for (let i = /** @type {number} */ (this.index.get(e.id)) + 1; i < this.els.length; i++) {
      const t = this.els[i];
      const extra = Object.keys(t).filter((k) => !['id', 'kind', 'label', 'in', 'side', 'server'].includes(k));
      if (t.kind !== 'tool' || t.server !== e.id || t.id !== `${e.id}.${t.label}` || !IDENT.test(t.label)
        || t.in !== e.in || extra.length || (t.side !== undefined && !SIDES.includes(t.side))
        || this.mentioned.has(t.id) || this.p !== i) break;
      this.mention(t.id);
      this.done.add(t.id);
      this.taken.add(t.id);
      tools.push(t.side ? `${t.label}(${t.side})` : t.label);
    }
    return tools.length ? [`tools ${tools.join(', ')}`] : [];
  }

  /** Models and routers that follow each other go in one `models { }` block. @param {Record<string, any>} first */
  declareModels(first) {
    const needIn = this.enter(first.in);
    const group = [first];
    for (let i = /** @type {number} */ (this.index.get(first.id)) + 1; i < this.els.length; i++) {
      const e = this.els[i];
      if ((e.kind !== 'model' && e.kind !== 'model-router') || e.in !== first.in || this.done.has(e.id)) break;
      group.push(e);
    }
    const start = this.lines.length;
    this.emit('models {');
    this.stack.push('\u0000models');
    for (const e of group) {
      this.mention(e.id);
      this.done.add(e.id);
      this.taken.add(e.id);
      const parts = [e.kind === 'model' ? 'model' : 'router', e.id];
      if (typeof e.label === 'string') parts.push(quote(e.label));
      parts.push(...formatAttrs(e, new Set(['id', 'kind', 'label', 'in', 'loop'])));
      if (needIn && typeof e.in === 'string') parts.push(`in=${e.in}`);
      this.writeDeclaration(parts.join(' '), e, '');
    }
    this.stack.pop();
    this.emit('}');
    const body = this.lines.slice(start + 1, -1);
    if (body.length === 1) {
      this.lines.splice(start, body.length + 2, `${this.indent}models { ${body[0].trim()} }`);
    }
  }

  /** The declaration head (keyword, id, label, attributes), or undefined for an unknown kind. @param {Record<string, any>} e @param {boolean} needIn */
  headFor(e, needIn) {
    const kind = e.kind;
    const skip = new Set(['id', 'kind', 'label', 'in', 'loop']);
    const parts = [];
    const label = typeof e.label === 'string' ? quote(e.label) : undefined;
    /** @param {string} base */
    const autoId = (base) => {
      if (!this.taken.has(base)) return base;
      let n = 2;
      while (this.taken.has(`${base}-${n}`)) n++;
      return `${base}-${n}`;
    };
    if (kind === 'start' || kind === 'intermediate') {
      const triggers = kind === 'start' ? START_TRIGGERS : WAIT_TRIGGERS;
      const kw = kind === 'start' ? 'start' : 'wait';
      if (!triggers.includes(e.trigger)) return undefined;
      parts.push(kw, e.trigger);
      if (e.id !== autoId(kw)) parts.push(e.id);
      if (label) parts.push(label);
      skip.add('trigger');
      if (isWord(e.channel)) { parts.push(`via ${e.channel}`); skip.add('channel'); }
    } else if (kind === 'error') {
      parts.push('error');
      if (e.id !== autoId('error')) parts.push(e.id);
      if (label) parts.push(label);
      if (typeof e.attachedTo === 'string' && this.mentioned.has(e.attachedTo) && ELEMENT_ID.test(e.attachedTo)) {
        parts.push(`at ${e.attachedTo}`);
        skip.add('attachedTo');
      }
    } else if (kind === 'environment') {
      if (!ENV_KINDS.includes(e.env)) return undefined;
      parts.push('env', e.env, e.id);
      if (label) parts.push(label);
      skip.add('env');
    } else if (kind === 'trust-boundary') {
      parts.push('boundary', e.id);
      if (label) parts.push(label);
      if (TRUST_LEVELS.includes(e.id) && e.level === e.id) skip.add('level');
    } else if (isProfileKind(kind)) {
      parts.push(kind, e.id);
      if (label) parts.push(label);
    } else if (ELEMENT_KINDS[kind]) {
      parts.push(KIND_TO_KEYWORD[kind], e.id);
      if (label) parts.push(label);
      if (kind === 'hook' && typeof e.attachedTo === 'string' && this.mentioned.has(e.attachedTo) && ELEMENT_ID.test(e.attachedTo)) {
        parts.push(`at ${e.attachedTo}`);
        skip.add('attachedTo');
      }
    } else {
      return undefined;
    }
    parts.push(...formatAttrs(e, skip));
    if (needIn && typeof e.in === 'string') parts.push(`in=${e.in}`);
    return parts.join(' ');
  }

  // -- run steps ------------------------------------------------------------

  printSteps() {
    const steps = this.model.run && Array.isArray(this.model.run.steps) ? this.model.run.steps : [];
    steps.forEach((s, i) => {
      if (!s || typeof s.from !== 'string') return;
      const skip = new Set(['from', 'summary']);
      if (s.n === i + 1) skip.add('n');
      const parts = ['step'];
      const arrow = /** @type {Record<string,string>} */ (KIND_TO_ARROW)[s.kind];
      let arrowOk = typeof s.to === 'string' && ELEMENT_ID.test(s.to) && !!arrow;
      if (arrowOk && arrow === '..>') {
        const k = effectiveKind(this.byId.get(s.from));
        arrowOk = (s.kind === 'read') === (!!k && (CONTEXT_KINDS.has(k) || k === 'skill'));
      }
      if (arrowOk) {
        parts.push(...(arrow === '<=' ? [s.to, arrow, s.from] : [s.from, arrow, s.to]));
        skip.add('to');
        skip.add('kind');
      } else {
        parts.push(s.from);
      }
      if (typeof s.summary === 'string') parts.push(quote(s.summary));
      parts.push(...formatAttrs(s, skip));
      this.emit(parts.join(' '));
    });
  }
}

/**
 * Print a JSON model as canonical AMN text. For any document produced by
 * {@link import('./parse.js').parse}, `parse(print(doc))` equals `doc`.
 *
 * @param {Record<string, any>} model
 * @returns {string}
 */
export function print(model) {
  if (!model || typeof model !== 'object') throw new TypeError('print() expects an AMN model object');
  return new Printer(model).run();
}
