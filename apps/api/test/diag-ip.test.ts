import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app';
import { parseTrustProxy } from '../src/trust-proxy';

let app: FastifyInstance | undefined;
afterEach(async () => {
  await app?.close();
  app = undefined;
});

describe('GET /api/_diag/ip', () => {
  it('does not exist unless explicitly turned on', async () => {
    app = await buildApp();
    const response = await app.inject({ method: 'GET', url: '/api/_diag/ip', headers: { 'x-forwarded-for': '203.0.113.9' } });
    expect(response.statusCode).toBe(404);
  });

  it('echoes what the server sees back to the caller only', async () => {
    app = await buildApp({ diagIp: true, trustProxy: parseTrustProxy('1') });
    const response = await app.inject({
      method: 'GET',
      url: '/api/_diag/ip',
      headers: { 'x-forwarded-for': '203.0.113.9, 10.0.0.1' },
    });
    expect(response.statusCode).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.json()).toEqual({ forwardedFor: '203.0.113.9, 10.0.0.1', ip: '10.0.0.1' });
  });
});
