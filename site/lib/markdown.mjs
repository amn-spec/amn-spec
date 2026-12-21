// A small Markdown to HTML converter for the documents this site publishes
// (the spec, the model reference and the cheatsheet). It covers what those
// files use: ATX headings, paragraphs, block quotes, fenced code, bullet and
// numbered lists, pipe tables, horizontal rules, images, links, inline code,
// bold and italics. Raw HTML in the source is escaped, never passed through.

export function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** GitHub-style heading anchor. */
export function slugify(text) {
  return String(text).toLowerCase().replace(/<[^>]+>/g, '').replace(/`/g, '')
    .replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s/g, '-');
}

/**
 * Render inline Markdown.
 * @param {string} s
 * @param {{link?: (href: string, isImage: boolean) => string}} opts
 */
export function inline(s, opts = {}) {
  const link = opts.link || ((h) => h);
  const codes = [];
  let out = s.replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
  out = escapeHtml(out);
  out = out.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, href) => `<img src="${escapeHtml(link(unescapeAttr(href), true))}" alt="${alt}" loading="lazy">`);
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, text, href) => {
    const h = link(unescapeAttr(href), false);
    const ext = /^https?:/.test(h) ? ' rel="noopener"' : '';
    return `<a href="${escapeHtml(h)}"${ext}>${text}</a>`;
  });
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
  out = out.replace(/(^|[\s(])_([^_\s][^_]*)_(?=[\s.,;:)]|$)/g, '$1<em>$2</em>');
  out = out.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${escapeHtml(codes[Number(i)])}</code>`);
  return out;
}

function unescapeAttr(s) { return s.replace(/&amp;/g, '&'); }

function splitRow(line) {
  let t = line.trim();
  if (t.startsWith('|')) t = t.slice(1);
  if (t.endsWith('|') && !t.endsWith('\\|')) t = t.slice(0, -1);
  const cells = [];
  let cur = '', inCode = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (ch === '`') inCode = !inCode;
    if (ch === '\\' && t[i + 1] === '|') { cur += '|'; i++; continue; }
    if (ch === '|' && !inCode) { cells.push(cur.trim()); cur = ''; continue; }
    cur += ch;
  }
  cells.push(cur.trim());
  return cells;
}

/**
 * Parse Markdown into blocks. Returns an array of
 * {type:'h', level, text, id} | {type:'p', text} | {type:'code', lang, text} |
 * {type:'list', ordered, items} | {type:'table', head, rows} | {type:'quote', blocks} | {type:'hr'}
 */
export function parseBlocks(md) {
  const lines = md.replace(/\r\n?/g, '\n').split('\n');
  const blocks = [];
  const seen = new Map();
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    let m;
    if ((m = line.match(/^```\s*([\w-]*)/))) {
      const buf = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]);
      i++;
      blocks.push({ type: 'code', lang: m[1] || '', text: buf.join('\n') });
      continue;
    }
    if ((m = line.match(/^(#{1,6})\s+(.*?)\s*#*$/))) {
      let id = slugify(m[2]);
      const n = seen.get(id) || 0;
      seen.set(id, n + 1);
      if (n) id += '-' + n;
      blocks.push({ type: 'h', level: m[1].length, text: m[2], id });
      i++;
      continue;
    }
    if (/^(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) { blocks.push({ type: 'hr' }); i++; continue; }
    if (/^>/.test(line)) {
      const buf = [];
      while (i < lines.length && /^>/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, ''));
      blocks.push({ type: 'quote', blocks: parseBlocks(buf.join('\n')) });
      continue;
    }
    if (/^\s*\|/.test(line) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) {
      const head = splitRow(line);
      i += 2;
      const rows = [];
      while (i < lines.length && /^\s*\|/.test(lines[i])) rows.push(splitRow(lines[i++]));
      blocks.push({ type: 'table', head, rows });
      continue;
    }
    if ((m = line.match(/^(\s*)([-*+]|\d+[.)])\s+/))) {
      const ordered = /\d/.test(m[2]);
      const items = [];
      while (i < lines.length) {
        const l = lines[i];
        const im = l.match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
        if (im && im[1].length < 2) { items.push(im[3]); i++; continue; }
        if (l.trim() && /^\s+/.test(l) && items.length) { items[items.length - 1] += ' ' + l.trim(); i++; continue; }
        break;
      }
      blocks.push({ type: 'list', ordered, items });
      continue;
    }
    const buf = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|```|>|\s*\|)/.test(lines[i]) && !/^\s*([-*+]|\d+[.)])\s+/.test(lines[i])) buf.push(lines[i++].trim());
    if (!buf.length) { buf.push(lines[i++].trim()); }
    blocks.push({ type: 'p', text: buf.join(' ') });
  }
  return blocks;
}

/** Render blocks to HTML. */
export function renderBlocks(blocks, opts = {}) {
  const il = (s) => inline(s, opts);
  return blocks.map((b) => {
    switch (b.type) {
      case 'h': return `<h${b.level} id="${b.id}"><a class="anchor" href="#${b.id}" aria-hidden="true">#</a>${il(b.text)}</h${b.level}>`;
      case 'p': return `<p>${il(b.text)}</p>`;
      case 'hr': return '<hr>';
      case 'code': return `<pre class="code"${b.lang ? ` data-lang="${escapeHtml(b.lang)}"` : ''}><code>${escapeHtml(b.text)}</code></pre>`;
      case 'quote': return `<blockquote>${renderBlocks(b.blocks, opts)}</blockquote>`;
      case 'list': {
        const tag = b.ordered ? 'ol' : 'ul';
        return `<${tag}>${b.items.map((it) => `<li>${il(it)}</li>`).join('')}</${tag}>`;
      }
      case 'table':
        return `<div class="table-wrap"><table><thead><tr>${b.head.map((h) => `<th>${il(h)}</th>`).join('')}</tr></thead><tbody>${
          b.rows.map((r) => `<tr>${r.map((c) => `<td>${il(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
      default: return '';
    }
  }).join('\n');
}

export function markdown(md, opts = {}) {
  return renderBlocks(parseBlocks(md), opts);
}
