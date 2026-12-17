import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app';
import type { EcampusReader } from '../src/ecampus/curriculum-service';
import { parseTrustProxy, type TrustProxy } from '../src/trust-proxy';

let app: FastifyInstance | undefined;
afterEach(async () => {
  await app?.close();
  app = undefined;
});

const trusts = (value: TrustProxy, hop: number): boolean => value !== false && value('10.0.0.1', hop);

const reader: EcampusReader = {
  listCourses: async () => [{ id: 2663, code: 'IE17', name: 'Engenharia de Software' }],
  listVersions: async () => [],
  fetchCurriculumPdf: async () => new Uint8Array(),
};

describe('parseTrustProxy', () => {
  it('turns a hop count into a rule that trusts exactly that many hops', () => {
    expect(trusts(parseTrustProxy('1'), 0)).toBe(true);
    expect(trusts(parseTrustProxy('1'), 1)).toBe(false);
    expect(trusts(parseTrustProxy('2'), 1)).toBe(true);
    for (const off of [undefined, '', 'false', '0']) expect(parseTrustProxy(off)).toBe(false);
  });

  it('reads the old "true" as one hop, never as trusting every hop', () => {
    expect(trusts(parseTrustProxy('true'), 0)).toBe(true);
    expect(trusts(parseTrustProxy('true'), 1)).toBe(false);
  });

  it('refuses typos instead of quietly trusting nothing', () => {
    for (const bad of ['TRUE', ' 1', '1 ', 'yes', '10', '-1']) expect(() => parseTrustProxy(bad)).toThrow(/TRUST_PROXY/);
  });
});

describe('client IP behind Cloud Run', () => {
  it('takes the address the Google front end appends, not one the caller wrote', async () => {
    app = await buildApp({ diagIp: true, trustProxy: parseTrustProxy('1') });
    const ip = async (forwarded?: string) =>
      (await app!.inject({ method: 'GET', url: '/api/_diag/ip', headers: forwarded ? { 'x-forwarded-for': forwarded } : {} })).json().ip;
    expect(await ip('201.0.0.5')).toBe('201.0.0.5');
    expect(await ip('203.0.113.7,201.0.0.5')).toBe('201.0.0.5');
    expect(await ip('203.0.113.7, 198.51.100.9,201.0.0.5')).toBe('201.0.0.5');
    expect(await ip()).toBe('127.0.0.1');
  });

  it('keeps one rate-limit bucket per client however the caller forges the header', async () => {
    app = await buildApp({ trustProxy: parseTrustProxy('1'), rateLimitMax: 1, ecampusClient: reader });
    const get = (forwarded: string) => app!.inject({ method: 'GET', url: '/api/courses', headers: { 'x-forwarded-for': forwarded } });
    expect((await get('203.0.113.7,201.0.0.5')).statusCode).toBe(200);
    expect((await get('198.51.100.9,201.0.0.5')).statusCode).toBe(429);
    expect((await get('198.51.100.9,201.0.0.6')).statusCode).toBe(200);
  });
});
