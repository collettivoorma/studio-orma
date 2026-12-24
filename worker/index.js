/**
 * Cloudflare Worker for www.studioorma.it.
 * The site's files (dist/) are served directly by Cloudflare; this script only runs for
 * addresses that are not a file, and answers /api/instagram (latest Instagram posts).
 */
import { onRequestGet as instagram } from '../functions/api/instagram.js';
import { newsletter } from './newsletter.js';

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/newsletter' || pathname === '/api/newsletter/') return newsletter(request, env);
    if (pathname === '/api/instagram' || pathname === '/api/instagram/') {
      if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405 });
      return instagram({ request, env, waitUntil: (p) => ctx.waitUntil(p) });
    }
    return env.ASSETS.fetch(request);                 // everything else: the static site, as before
  },
};
