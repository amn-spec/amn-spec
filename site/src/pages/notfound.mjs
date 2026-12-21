export function pages() {
  return [{ file: '404.html', urlPath: '/404', title: 'Not found', body: `
<section class="wrap hero">
  <span class="eyebrow">404</span>
  <h1>This page ended silently.</h1>
  <p class="lead">Like an end event with no marker: nothing came back. Try one of these instead.</p>
  <div class="btn-row"><a class="btn primary" href="/">Home</a><a class="btn" href="/play">Playground</a><a class="btn" href="/examples/">Examples</a></div>
</section>` }];
}
