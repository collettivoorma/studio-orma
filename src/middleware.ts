import { defineMiddleware } from 'astro:middleware';

// Add Studio to the shared navigation when Astro renders the static HTML.
// Keep the layout's existing links and active-page logic intact.
export const onRequest = defineMiddleware(async (_context, next) => {
  const page = await next();
  if (!page.ok || !page.headers.get('content-type')?.includes('text/html')) return page;

  const html = await page.text();
  const output = html.replace(/<nav\b[^>]*\bid="site-nav"[^>]*>[\s\S]*?<\/nav>/, nav => {
    if (nav.includes('href="/studio"')) return nav;
    return nav.replace(/<a\b[^>]*href="\/about\/?"[^>]*>[\s\S]*?<\/a>/, '$&<a href="/studio">STUDIO</a>');
  });
  const headers = new Headers(page.headers);
  headers.delete('content-length');
  return new Response(output, { status: page.status, statusText: page.statusText, headers });
});
