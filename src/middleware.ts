import { defineMiddleware } from 'astro:middleware';

// Add Studio and Contenuti to the shared navigation when Astro renders the static HTML.
// Keep the layout's existing links and active-page logic intact.
export const onRequest = defineMiddleware(async (_context, next) => {
  const page = await next();
  if (!page.ok || !page.headers.get('content-type')?.includes('text/html')) return page;

  const html = await page.text();
  const output = html.replace(/<nav\b[^>]*\bid="site-nav"[^>]*>[\s\S]*?<\/nav>/, nav => {
    const after = (html: string, anchor: string, href: string, label: string) => {
      if (html.includes('href="' + href + '"')) return html;
      const link = new RegExp('<a\\b[^>]*href="' + anchor + '/?"[^>]*>[\\s\\S]*?</a>');
      return html.replace(link, '$&<a href="' + href + '">' + label + '</a>');
    };
    const studio = after(nav, '/about', '/studio', 'STUDIO');
    return after(studio, '/studio', '/contenuti', 'CONTENUTI');
  });
  const headers = new Headers(page.headers);
  headers.delete('content-length');
  return new Response(output, { status: page.status, statusText: page.statusText, headers });
});
