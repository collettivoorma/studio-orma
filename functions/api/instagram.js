/**
 * GET /api/instagram — latest posts of @studioorma, as JSON for the Press page.
 *
 * Runs as a Cloudflare Pages Function (the `functions/` folder is picked up automatically).
 *
 * Source 1 (used when set): a Behold JSON feed (behold.so). Paste the feed URL in BEHOLD_FEED_URL
 * below, or set a BEHOLD_FEED_URL variable in Cloudflare. Free plan: 6 posts, updated daily,
 * 1,200 requests/month, so the result is cached for BEHOLD_CACHE_SECONDS.
 *
 * Source 2 (fallback): Instagram's own API with a token.
 * Setup (Cloudflare dashboard → this Pages project → Settings):
 *   1. Variables and Secrets → add a *Secret* named INSTAGRAM_TOKEN
 *      = a long-lived Instagram User access token (Instagram API with Instagram Login,
 *        permission instagram_business_basic). Redeploy after adding it.
 *   2. (optional but recommended) Bindings → KV namespace → variable name INSTAGRAM_KV.
 *      With it, the token is renewed automatically every week and never expires.
 *      Without it, the token lasts 60 days and must then be replaced by hand.
 *
 * Instagram is asked at most once every CACHE_SECONDS; visitors get the cached copy.
 */

const BEHOLD_FEED_URL = 'https://feeds.behold.so/UbFxK3tfWl92So2rQbiu';                 // e.g. https://feeds.behold.so/AbCdEf123
const BEHOLD_CACHE_SECONDS = 6 * 3600;        // Behold refreshes once a day on the free plan
const FIELDS = 'id,caption,media_type,media_url,thumbnail_url,permalink,timestamp';
const LIMIT = 12;
const CACHE_SECONDS = 30 * 60;
const REFRESH_AFTER_MS = 7 * 24 * 3600 * 1000;

const json = (body, status = 200, maxAge = 0) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': maxAge ? `public, max-age=${maxAge}` : 'no-store',
    },
  });

/** Current token. With KV bound, keeps a self-renewing copy seeded from INSTAGRAM_TOKEN. */
async function getToken(env, waitUntil) {
  const seed = env.INSTAGRAM_TOKEN;
  const kv = env.INSTAGRAM_KV;
  if (!kv) return seed || null;

  let rec = await kv.get('token', { type: 'json' });
  // a new token pasted in the dashboard replaces the stored one
  if (seed && (!rec || rec.seed !== seed.slice(-16))) rec = { token: seed, seed: seed.slice(-16), refreshedAt: 0 };
  if (!rec?.token) return null;

  if (Date.now() - (rec.refreshedAt || 0) > REFRESH_AFTER_MS) {
    waitUntil((async () => {
      try {
        const r = await fetch('https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=' + encodeURIComponent(rec.token));
        const j = await r.json();
        if (r.ok && j.access_token) await kv.put('token', JSON.stringify({ ...rec, token: j.access_token, refreshedAt: Date.now() }));
      } catch { /* try again on the next cache miss */ }
    })());
  }
  return rec.token;
}

/** Behold feed → the same post shape the page expects. */
async function fromBehold(feedUrl) {
  const r = await fetch(feedUrl, { headers: { accept: 'application/json' } });
  const data = await r.json();
  if (!r.ok || !Array.isArray(data.posts)) throw new Error(data?.message || `Behold HTTP ${r.status}`);
  return data.posts
    .map((p) => ({
      id: p.id,
      url: p.permalink,
      type: p.mediaType,                                        // IMAGE | VIDEO | CAROUSEL_ALBUM
      image: p.sizes?.large?.mediaUrl || p.sizes?.medium?.mediaUrl || p.thumbnailUrl || (p.mediaType !== 'VIDEO' ? p.mediaUrl : null),
      caption: (p.prunedCaption || p.caption || '').slice(0, 300),
      date: p.timestamp,
    }))
    .filter((p) => p.image && p.url);
}

export async function onRequestGet({ request, env, waitUntil }) {
  const cache = caches.default;
  const cacheKey = new Request(new URL('/api/instagram?v=2', request.url).toString());
  const hit = await cache.match(cacheKey);
  if (hit) return hit;

  const beholdUrl = env.BEHOLD_FEED_URL || BEHOLD_FEED_URL;
  if (beholdUrl) {
    try {
      const posts = await fromBehold(beholdUrl);
      const res = json({ configured: true, source: 'behold', posts }, 200, BEHOLD_CACHE_SECONDS);
      waitUntil(cache.put(cacheKey, res.clone()));
      return res;
    } catch (err) {
      console.log('behold feed error:', String(err));
      return json({ configured: true, posts: [] }, 502);
    }
  }

  const token = await getToken(env, waitUntil);
  if (!token) return json({ configured: false, posts: [] }, 503);

  let data;
  try {
    const r = await fetch(`https://graph.instagram.com/me/media?fields=${FIELDS}&limit=${LIMIT}&access_token=${encodeURIComponent(token)}`);
    data = await r.json();
    if (!r.ok || !Array.isArray(data.data)) throw new Error(data?.error?.message || `HTTP ${r.status}`);
  } catch (err) {
    console.log('instagram feed error:', String(err));
    return json({ configured: true, posts: [] }, 502);
  }

  const posts = data.data
    .map((p) => ({
      id: p.id,
      url: p.permalink,
      type: p.media_type,                                       // IMAGE | VIDEO | CAROUSEL_ALBUM
      image: p.media_type === 'VIDEO' ? p.thumbnail_url : p.media_url,
      caption: (p.caption || '').slice(0, 300),
      date: p.timestamp,
    }))
    .filter((p) => p.image && p.url);

  const res = json({ configured: true, posts }, 200, CACHE_SECONDS);
  waitUntil(cache.put(cacheKey, res.clone()));
  return res;
}
