import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';

let app: FastifyInstance;

beforeAll(async () => {
  app = await buildApp();
});

afterAll(async () => {
  await app.close();
});

describe('canonical host', () => {
  it.each(['www.easygrades.com.br', 'WWW.EasyGrades.com.br', 'www.easygrades.com.br:443'])(
    'redirects %s to the bare domain, keeping the path and the query',
    async (host) => {
      const res = await app.inject({ method: 'GET', url: '/api/health?a=1', headers: { host } });
      expect(res.statusCode).toBe(308);
      expect(res.headers.location).toBe('https://easygrades.com.br/api/health?a=1');
    },
  );

  it('redirects paths that match no route', async () => {
    const res = await app.inject({ method: 'GET', url: '/visao-geral', headers: { host: 'www.easygrades.com.br' } });
    expect(res.statusCode).toBe(308);
    expect(res.headers.location).toBe('https://easygrades.com.br/visao-geral');
  });

  it.each(['easygrades.com.br', 'easy-grades-951677258273.us-central1.run.app', 'localhost:3001'])(
    'answers %s directly',
    async (host) => {
      const res = await app.inject({ method: 'GET', url: '/api/health', headers: { host } });
      expect(res.statusCode).toBe(200);
    },
  );
});
