import test from 'node:test';
import assert from 'node:assert/strict';
import { newsletter } from '../worker/newsletter.js';

const origin = 'https://studioorma.it';
const valid = { email: ' reader@example.com ', consent: true, website: '' };
const env = { BREVO_API_KEY: 'test-secret', BREVO_LIST_ID: '42', BREVO_DOI_TEMPLATE_ID: '7',
  NEWSLETTER_RATE_LIMITER: { limit: async () => ({ success: true }) } };
function request(body = valid, headers = {}) {
  return new Request(origin + '/api/newsletter', {
    method: 'POST', headers: { origin, 'content-type': 'application/json', 'cf-connecting-ip': '192.0.2.1', ...headers },
    body: JSON.stringify(body),
  });
}
function mockFetch(t, responses) {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    calls.push({ url, opts });
    if (!responses.length) throw new Error('unexpected upstream call');
    return responses.shift();
  });
  return calls;
}
const response = (status, data) => new Response(data === undefined ? null : JSON.stringify(data), { status });
test('unconfigured service reports closed; never accepts a subscription', async () => {
  assert.deepEqual(await (await newsletter(new Request(origin + '/api/newsletter'), {})).json(), { available: false });
  assert.equal((await newsletter(request(), {})).status, 503);
});
test('configured health response exposes no keys', async () => {
  const r = await newsletter(new Request(origin + '/api/newsletter'), env);
  assert.deepEqual(await r.json(), { available: true });
});
test('methods, origins, media type, email, consent and payload size validated', async () => {
  assert.equal((await newsletter(new Request(origin + '/api/newsletter', { method: 'DELETE' }), env)).status, 405);
  assert.equal((await newsletter(request(valid, { origin: 'https://example.com' }), env)).status, 403);
  assert.equal((await newsletter(request(valid, { 'content-type': 'text/plain' }), env)).status, 415);
  assert.equal((await newsletter(request({ ...valid, email: 'not-an-email' }), env)).status, 400);
  assert.equal((await newsletter(request({ ...valid, consent: false }), env)).status, 400);
  assert.equal((await newsletter(request({ ...valid, website: 'a'.repeat(5000) }), env)).status, 400);
});
test('honeypot sends no message', async (t) => {
  const calls = mockFetch(t, []);
  assert.equal((await newsletter(request({ ...valid, website: 'spam' }), env)).status, 202);
  assert.equal(calls.length, 0);
});
test('rate limit blocks provider calls', async (t) => {
  const calls = mockFetch(t, []);
  const r = await newsletter(request(), { ...env, NEWSLETTER_RATE_LIMITER: { limit: async () => ({ success: false }) } });
  assert.equal(r.status, 429);
  assert.equal(calls.length, 0);
});
test('new subscriber uses DOI endpoint, validated list and template', async (t) => {
  const calls = mockFetch(t, [response(404), response(201)]);
  const r = await newsletter(request(), env);
  assert.equal(r.status, 202);
  assert.equal((await r.json()).ok, true);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].url, 'https://api.brevo.com/v3/contacts/doubleOptinConfirmation');
  assert.equal(calls[1].opts.headers['api-key'], 'test-secret');
  assert.deepEqual(JSON.parse(calls[1].opts.body), { email: 'reader@example.com', includeListIds: [42], templateId: 7,
    redirectionUrl: 'https://studioorma.it/newsletter/conferma/', contactPixelTrackingConsent: false });
});
test('already subscribed or blacklisted contacts receive generic response without a new email', async (t) => {
  const calls = mockFetch(t, [response(200, { listIds: [42] }), response(200, { emailBlacklisted: true })]);
  assert.equal((await newsletter(request(), env)).status, 202);
  assert.equal((await newsletter(request(), env)).status, 202);
  assert.equal(calls.length, 2);
});
test('provider failures report errors and do not claim a successful signup', async (t) => {
  mockFetch(t, [response(404), response(400), response(429)]);
  assert.equal((await newsletter(request(), env)).status, 502);
  const r = await newsletter(request(), env);
  assert.equal(r.status, 429);
  assert.equal((await r.json()).ok, false);
});
