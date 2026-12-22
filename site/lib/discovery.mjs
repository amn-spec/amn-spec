// Files that help search engines and AI tools find and read the site.

export const robotsTxt = (origin) => `User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`;

export function sitemapXml(origin, pages) {
  const urls = pages.map((p) => p.urlPath).sort().map((u) => `  <url><loc>${origin}${u}</loc></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

/** Rewrite a repo Markdown file's links so they work from anywhere. Code blocks are left alone. */
export function absoluteMarkdown(text, link, origin) {
  return text.split(/(^```[\s\S]*?^```)/m).map((part, i) => (i % 2 ? part : part.replace(/(!?)\[([^\]]*)\]\(([^)\s]+)\)/g, (m, bang, label, href) => {
    const to = link(href, !!bang);
    return `${bang}[${label}](${to.startsWith('/') ? origin + to : to})`;
  }))).join('');
}

/** Tells search engines the site's name, and that "AMN" here means this one. */
export function websiteJsonLd(origin, name, repo) {
  const data = {
    '@context': 'https://schema.org', '@type': 'WebSite', name, alternateName: ['Agent Modelling Notation', 'AMN'],
    url: origin + '/', description: 'An open visual notation for AI agent systems.', sameAs: [repo],
  };
  return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
}

/** An index of the site for AI tools, in the llmstxt.org layout. */
export function llmsTxt({ origin, repo, branch, name, version, examples }) {
  const skill = (s) => `${repo}/tree/${branch}/skills/${s}`;
  return `# ${name}

> An open visual notation for AI agent systems. A diagram is a small text file of boxes and arrows that also states six facts: how a run starts, how it ends, which model each step uses, where it runs, what each tool does and who provides it, and where something must say yes.

AMN here always means Agent Modelling Notation. This is version ${version}, a draft. To write a diagram, read the cheatsheet first, then copy the shape of an example. Diagrams are plain text (\`.amn\`) or JSON, and can be checked and drawn with the tools in the repository or in the playground.

## Write a diagram

- [Cheatsheet](${origin}/cheatsheet.md): all the syntax on one page
- [Playground](${origin}/play): write AMN text in a browser, with a live diagram and lint results
- [design-with-amn skill](${skill('design-with-amn')}): for agents helping a person design an agent system
- [document-my-process skill](${skill('document-my-process')}): for agents drawing their own setup or run

## Reference

- [Language specification](${origin}/spec.md): what every symbol and connector means
- [Model reference](${origin}/reference.md): the JSON model, the text syntax mapping and the lint rules
- [JSON Schema](${repo}/blob/${branch}/spec/schema/amn-${version}.schema.json): the shape of the JSON model
- [Source code](${repo}): JavaScript and Python tools, icons and editor libraries

## Examples

${examples.map((e) => `- [${e.title}](${origin}/examples/${e.slug}.amn)${e.blurb ? `: ${e.blurb}` : ''}`).join('\n')}
`;
}
