/**
 * Public signup endpoint. The Brevo key and IDs stay in Worker secrets;
 * the only list addition is the provider's double-opt-in confirmation flow.
 */
const API = 'https://api.brevo.com/v3';
const CONFIRM_URL = 'https://studioorma.it/newsletter/conferma/';
const CONFIRM_MESSAGE = 'Controlla la tua casella di posta: se l’indirizzo è idoneo, riceverai un’email per confermare l’iscrizione. Se è già iscritto, non devi fare nulla.';
const unavailable = 'Le iscrizioni non sono ancora disponibili.';
const invalid = 'Inserisci un indirizzo email valido e conferma il consenso.';
const upstreamError = 'Non siamo riusciti a completare la richiesta. Riprova più tardi.';
const limited = 'Troppe richieste. Attendi un minuto e riprova.';
const json = (body, status = 200, extra = {}) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...extra },
});
const accepted = () => json({ ok: true, message: CONFIRM_MESSAGE }, 202);
const fail = (message, status, extra) => json({ ok: false, message }, status, extra);
const int = value => /^[1-9][0-9]*$/.test(String(value ?? '')) && Number.isSafeInteger(Number(value));
export const configured = env => typeof env.BREVO_API_KEY === 'string' && !!env.BREVO_API_KEY.trim()
  && int(env.BREVO_LIST_ID) && int(env.BREVO_DOI_TEMPLATE_ID) && !!env.NEWSLETTER_RATE_LIMITER?.limit;
function validEmail(value) {
  return typeof value === 'string' && value.length <= 254
    && /^[^\s@<>]+@[^\s@<>.]+(?:\.[^\s@<>.]+)+$/.test(value);
}
async function limitedBody(request) {
  const size = Number(request.headers.get('content-length'));
  if (size > 4096) return null;
  if (!request.body) return null;
  const reader = request.body.getReader();
  let length = 0, value = '';
  const decoder = new TextDecoder();
  while (true) {
    const part = await reader.read();
    if (part.done) break;
    length += part.value.byteLength;
    if (length > 4096) { await reader.cancel(); return null; }
    value += decoder.decode(part.value, { stream: true });
  }
  value += decoder.decode();
  try { return JSON.parse(value); } catch { return null; }
}
async function hashed(value) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(buf), x => x.toString(16).padStart(2, '0')).join('');
}
async function requestBrevo(env, path, init = {}) {
  return fetch(API + path, {
    ...init,
    headers: { accept: 'application/json', 'api-key': env.BREVO_API_KEY, ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(10000),
  });
}
export async function newsletter(request, env) {
  if (request.method === 'GET') return json({ available: configured(env) });
  if (request.method !== 'POST') return fail('Metodo non consentito.', 405, { allow: 'GET, POST' });
  if (!configured(env)) return fail(unavailable, 503);
  // Only accept requests from the same web origin, not cross-site forms.
  const origin = request.headers.get('origin');
  if (origin !== new URL(request.url).origin || request.headers.get('sec-fetch-site') === 'cross-site') return fail('Richiesta non consentita.', 403);
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) return fail(invalid, 415);
  const body = await limitedBody(request);
  if (!body || typeof body !== 'object' || Array.isArray(body)) return fail(invalid, 400);
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!validEmail(email) || body.consent !== true) return fail(invalid, 400);
  if (body.website) return accepted(); // hidden trap: no email is sent
  try {
    const ip = request.headers.get('cf-connecting-ip') || 'unknown';
    const [ipKey, addressKey] = await Promise.all([hashed(ip), hashed(email)]);
    const [perIp, perEmail] = await Promise.all([
      env.NEWSLETTER_RATE_LIMITER.limit({ key: 'studio-orma:ip:' + ipKey }),
      env.NEWSLETTER_RATE_LIMITER.limit({ key: 'studio-orma:email:' + addressKey }),
    ]);
    if (!perIp.success || !perEmail.success) return fail(limited, 429, { 'retry-after': '60' });
    // Avoid needless confirmation emails for already subscribed contacts.
    // Never reveal whether an address exists or reactivate a blocked contact.
    const existing = await requestBrevo(env, '/contacts/' + encodeURIComponent(email));
    if (existing.ok) {
      const contact = await existing.json();
      const listId = Number(env.BREVO_LIST_ID);
      if (contact.emailBlacklisted === true ||
          (contact.listIds?.includes(listId) && !contact.listUnsubscribed?.includes(listId))) return accepted();
    } else if (existing.status !== 404) {
      return fail(existing.status === 429 ? limited : upstreamError, existing.status === 429 ? 429 : 502);
    }
    const result = await requestBrevo(env, '/contacts/doubleOptinConfirmation', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email,
        includeListIds: [Number(env.BREVO_LIST_ID)],
        templateId: Number(env.BREVO_DOI_TEMPLATE_ID),
        redirectionUrl: CONFIRM_URL,
        contactPixelTrackingConsent: false,
      }),
    });
    if (result.ok) return accepted();
    return fail(result.status === 429 ? limited : upstreamError, result.status === 429 ? 429 : 502);
  } catch {
    // Don't log addresses, provider response bodies, or API keys.
    return fail(upstreamError, 502);
  }
}
