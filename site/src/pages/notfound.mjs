export function pages() {
  return [{ file: '404.html', urlPath: '/404', title: 'Not found', noindex: true, body: `
<section class="wrap hero">
  <span class="eyebrow">404</span>
  <h1>This page ended silently.</h1>
  <p class="lead">There is nothing at this address.</p>
  <div class="btn-row"><a class="btn primary" href="/">Home</a><a class="btn" href="/play">Playground</a><a class="btn" href="/examples/">Examples</a></div>
</section>` }];
}
