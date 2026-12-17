import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app';
import { parseTrustProxy } from '../src/trust-proxy';

let app: FastifyInstance | undefined;
afterEach(async () => {
  await app?.close();
  app = undefined;
});

describe('parseTrustProxy', () => {
  it('reads a hop count, "true" or nothing', () => {
    const one = parseTrustProxy('1');
    expect(typeof one).toBe('function');
    expect((one as (a: string, hop: number) => boolean)('10.0.0.1', 0)).toBe(true);
    expect((one as (a: string, hop: number) => boolean)('10.0.0.1', 1)).toBe(false);
    expect((parseTrustProxy('2') as (a: string, hop: number) => boolean)('10.0.0.1', 1)).toBe(true);
    expect(parseTrustProxy('true')).toBe(true);
    expect(parseTrustProxy(undefined)).toBe(false);
    expect(parseTrustProxy('false')).toBe(false);
    expect(parseTrustProxy('0')).toBe(false);
    expect(parseTrustProxy('yes')).toBe(false);
  });
});

describe('client IP behind Cloud Run', () => {
  it('takes the address the Google front end appends, not one the caller wrote', async () => {
    app = await buildApp({ diagIp: true, trustProxy: parseTrustProxy('1') });
    const response = await app.inject({
      method: 'GET',
      url: '/api/_diag/ip',
      headers: { 'x-forwarded-for': '203.0.113.7, 198.51.100.9,201.0.0.5' },
    });
    expect(response.json()).toMatchObject({ ip: '201.0.0.5' });
  });
});
