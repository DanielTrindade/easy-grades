import { readFileSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { SyncLineSchema, type SyncResult, type Transcript } from '@easy-grades/core';
import { buildApp, type AppOptions } from '../src/app';
import type { EcampusReader } from '../src/ecampus/curriculum-service';
import {
  EcampusAuthError,
  EcampusLayoutError,
  EcampusUnavailableError,
  type EcampusSessionLike,
  type Profile,
  type SemesterPage,
} from '../src/ecampus/session';
import { parseTranscriptDocument } from '../src/parsers/documents';
import { buildPdf } from './fixtures/build-pdf';
import { curriculumPages } from './fixtures/curriculum-fixture';
import { transcriptPages } from './fixtures/transcript-fixture';

const GET_NOTAS = readFileSync(new URL('./fixtures/ecampus/getNotas.html', import.meta.url), 'utf8');
const OTHER_PROGRAMME = GET_NOTAS.replace('XX01 - Curso Fictício (Integral)', 'XX02 - Outro Curso');
const CPF = '123.456.789-09';

let curriculumPdf: Uint8Array;
let transcriptPdf: Uint8Array;

beforeAll(async () => {
  curriculumPdf = await buildPdf(curriculumPages());
  transcriptPdf = await buildPdf(transcriptPages());
});

const reader = (overrides: Partial<EcampusReader> = {}): EcampusReader => ({
  listCourses: async () => [{ id: 2663, code: 'IE17', name: 'Engenharia de Software' }],
  listVersions: async () => [{ id: 11572, version: '2025/2', situation: 'corrente' }],
  fetchCurriculumPdf: async () => curriculumPdf,
  ...overrides,
});

const untilAborted = (signal: AbortSignal): Promise<never> =>
  new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));

interface FakeOptions {
  profiles?: Profile[];
  pages?: Record<string, string>;
  login?: () => Promise<void>;
  transcript?: (signal: AbortSignal) => Promise<Uint8Array>;
  semester?: () => Promise<SemesterPage>;
}

class FakeSession implements EcampusSessionLike {
  readonly calls: string[] = [];
  private selected: string | null = null;
  readonly loggedOut: Promise<void>;
  private markLoggedOut!: () => void;

  constructor(
    private readonly signal: AbortSignal,
    private readonly options: FakeOptions,
  ) {
    this.loggedOut = new Promise((resolve) => (this.markLoggedOut = resolve));
  }

  async login(): Promise<void> {
    this.calls.push('login');
    await this.options.login?.();
  }
  async activateStudentModule(): Promise<void> {
    this.calls.push('activateStudentModule');
  }
  async listProfiles(): Promise<Profile[]> {
    this.calls.push('listProfiles');
    return this.options.profiles ?? [{ value: '22-00000000', label: 'Aluno - 00000000', active: true }];
  }
  async selectProfile(value: string): Promise<void> {
    this.calls.push(`selectProfile:${value}`);
    this.selected = value;
  }
  async fetchTranscriptPdf(): Promise<Uint8Array> {
    this.calls.push('fetchTranscriptPdf');
    return this.options.transcript ? this.options.transcript(this.signal) : transcriptPdf;
  }
  async fetchSemesterHtml(): Promise<SemesterPage> {
    this.calls.push('fetchSemesterHtml');
    if (this.options.semester) return this.options.semester();
    const html = (this.selected && this.options.pages?.[this.selected]) || GET_NOTAS;
    return { html, year: 2025, periodCode: '202' };
  }
  async fetchEnrollmentPage(): Promise<string> {
    this.calls.push('fetchEnrollmentPage');
    return '<html><body></body></html>';
  }
  async logout(): Promise<void> {
    this.calls.push('logout');
    this.markLoggedOut();
  }
}

let apps: FastifyInstance[] = [];
afterEach(async () => {
  await Promise.all(apps.map((app) => app.close()));
  apps = [];
});

function setup(fake: FakeOptions = {}, opts: AppOptions = {}) {
  const sessions: FakeSession[] = [];
  const signals: AbortSignal[] = [];
  const parseTranscript = (pdf: Uint8Array): Promise<Transcript> => parseTranscriptDocument(pdf);
  const appPromise = buildApp({
    ecampusClient: reader(),
    parseTranscript,
    createEcampusSession: (signal) => {
      signals.push(signal);
      const session = new FakeSession(signal, fake);
      sessions.push(session);
      return session;
    },
    ...opts,
  }).then((app) => {
    apps.push(app);
    return app;
  });
  return { appPromise, sessions, signals };
}

const sync = (app: FastifyInstance, payload: Record<string, unknown>) =>
  app.inject({ method: 'POST', url: '/api/ecampus/sync', payload });

const lines = (body: string): unknown[] =>
  body
    .split('\n')
    .filter(Boolean)
    .map((line) => SyncLineSchema.parse(JSON.parse(line)));

describe('POST /api/ecampus/sync', () => {
  it('streams the stages, then the result, and always logs out', async () => {
    const { appPromise, sessions } = setup();
    const response = await sync(await appPromise, { cpf: CPF, senha: 's3nha' });
    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toContain('application/x-ndjson');
    const [historico, notas, montando, last] = lines(response.body) as [unknown, unknown, unknown, { result: SyncResult }];
    expect([historico, notas, montando]).toEqual([{ stage: 'historico' }, { stage: 'notas' }, { stage: 'montando' }]);
    expect(last.result.transcript.courseCode).toBe('IE17');
    expect(last.result.curriculum).not.toBeNull();
    expect(last.result.semester!.courses).toHaveLength(6);
    expect(sessions[0]!.calls).toEqual(['login', 'activateStudentModule', 'listProfiles', 'fetchTranscriptPdf', 'fetchSemesterHtml', 'logout']);
  });

  it('answers a wrong password and stops reaching the e-Campus after two failures', async () => {
    const { appPromise, sessions } = setup({ login: async () => Promise.reject(new EcampusAuthError()) });
    const app = await appPromise;
    for (let attempt = 0; attempt < 2; attempt++) {
      const response = await sync(app, { cpf: CPF, senha: 'errada' });
      expect(response.statusCode).toBe(401);
      expect(response.json().error.code).toBe('ECAMPUS_AUTH');
    }
    expect(sessions.every((session) => session.calls.includes('logout'))).toBe(true);
    const blocked = await sync(app, { cpf: '12345678909', senha: 'errada' });
    expect(blocked.statusCode).toBe(429);
    expect(blocked.json().error.code).toBe('ECAMPUS_LOCK_GUARD');
    expect(sessions).toHaveLength(2);
  });

  it('lets at most two simultaneous wrong-password logins reach the e-Campus', async () => {
    const slowWrong = async () => {
      await new Promise((resolve) => setTimeout(resolve, 30));
      throw new EcampusAuthError();
    };
    const { appPromise, sessions } = setup({ login: slowWrong });
    const app = await appPromise;
    const responses = await Promise.all(Array.from({ length: 5 }, () => sync(app, { cpf: CPF, senha: 'errada' })));
    expect(sessions.filter((session) => session.calls.includes('login'))).toHaveLength(2);
    expect(responses.map((response) => response.statusCode).sort()).toEqual([401, 401, 429, 429, 429]);
  });

  it('does not count an e-Campus outage as a wrong password', async () => {
    const { appPromise } = setup({ login: async () => Promise.reject(new EcampusUnavailableError('down')) });
    const app = await appPromise;
    for (let attempt = 0; attempt < 3; attempt++) {
      expect((await sync(app, { cpf: CPF, senha: 'x' })).statusCode).toBe(503);
    }
  });

  it('refuses an invalid CPF without touching the e-Campus', async () => {
    const { appPromise, sessions } = setup();
    const response = await sync(await appPromise, { cpf: '123.456.789-00', senha: 'x' });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe('INVALID_CPF');
    expect(sessions).toHaveLength(0);
  });

  it('asks which programme to follow when two student profiles are active', async () => {
    const twoProfiles: FakeOptions = {
      profiles: [
        { value: '22-00000000', label: 'Aluno - 00000000', active: true },
        { value: '22-00000002', label: 'Aluno - 00000002', active: true },
      ],
      pages: { '22-00000000': GET_NOTAS, '22-00000002': OTHER_PROGRAMME },
    };
    const { appPromise, sessions } = setup(twoProfiles);
    const app = await appPromise;
    const choice = await sync(app, { cpf: CPF, senha: 'x' });
    expect(choice.statusCode).toBe(409);
    expect(choice.json().error).toMatchObject({
      code: 'PROFILE_CHOICE',
      options: [
        { courseCode: 'XX01', courseName: 'Curso Fictício (Integral)' },
        { courseCode: 'XX02', courseName: 'Outro Curso' },
      ],
    });
    expect(choice.body).not.toContain('00000000');
    expect(sessions[0]!.calls.at(-1)).toBe('logout');

    const chosen = await sync(app, { cpf: CPF, senha: 'x', perfilCurso: 'XX02' });
    expect(chosen.statusCode).toBe(200);
    const result = (lines(chosen.body).at(-1) as { result: SyncResult }).result;
    expect(result.semester!.courseCode).toBe('XX02');
    expect(sessions[1]!.calls).toContain('selectProfile:22-00000002');
  });

  it('follows the first profile when none is active', async () => {
    const { appPromise, sessions } = setup({
      profiles: [
        { value: '1407-00000001', label: 'Aluno Desistente - 00000001', active: false },
        { value: '1408-00000003', label: 'Aluno Egresso - 00000003', active: false },
      ],
    });
    const response = await sync(await appPromise, { cpf: CPF, senha: 'x' });
    expect(response.statusCode).toBe(200);
    expect(sessions[0]!.calls.some((call) => call.startsWith('selectProfile'))).toBe(false);
  });

  it('keeps going with the transcript when the grades page changed during the profile choice', async () => {
    const { appPromise, sessions } = setup({
      profiles: [
        { value: '22-00000000', label: 'Aluno - 00000000', active: true },
        { value: '22-00000002', label: 'Aluno - 00000002', active: true },
      ],
      semester: async () => Promise.reject(new EcampusLayoutError('form changed')),
    });
    const response = await sync(await appPromise, { cpf: CPF, senha: 'x' });
    expect(response.statusCode).toBe(200);
    const result = (lines(response.body).at(-1) as { result: SyncResult }).result;
    expect(result.semester).toBeNull();
    expect(result.semesterError).toBe('ECAMPUS_CHANGED');
    expect(sessions[0]!.calls.filter((call) => call.startsWith('selectProfile')).at(-1)).toBe('selectProfile:22-00000000');
  });

  it('still returns the transcript when the grades page changed', async () => {
    for (const semester of [
      async () => ({ html: '<p>nada</p>', year: 2025, periodCode: '202' }),
      async () => Promise.reject(new EcampusLayoutError('form changed')),
    ]) {
      const { appPromise } = setup({ semester });
      const response = await sync(await appPromise, { cpf: CPF, senha: 'x' });
      const result = (lines(response.body).at(-1) as { result: SyncResult }).result;
      expect(result.semester).toBeNull();
      expect(result.semesterError).toBe('ECAMPUS_CHANGED');
      expect(result.transcript.courseCode).toBe('IE17');
    }
  });

  it('returns no curriculum when the matrix is not published', async () => {
    const { appPromise } = setup({}, { ecampusClient: reader({ listCourses: async () => [] }) });
    const response = await sync(await appPromise, { cpf: CPF, senha: 'x' });
    const result = (lines(response.body).at(-1) as { result: SyncResult }).result;
    expect(result.curriculum).toBeNull();
    expect(result.curriculumError).toBe('CURRICULUM_NOT_FOUND');
  });

  it('reports the e-Campus as unavailable and logs out', async () => {
    const { appPromise, sessions } = setup({ login: async () => Promise.reject(new EcampusUnavailableError('down')) });
    const response = await sync(await appPromise, { cpf: CPF, senha: 'x' });
    expect(response.statusCode).toBe(503);
    expect(response.json().error.code).toBe('ECAMPUS_UNAVAILABLE');
    expect(sessions[0]!.calls).toContain('logout');
  });

  it('gives up at the deadline with an error line and logs out', async () => {
    const { appPromise, sessions } = setup({ transcript: untilAborted }, { syncTimeoutMs: 50 });
    const response = await sync(await appPromise, { cpf: CPF, senha: 'x' });
    expect(lines(response.body)).toEqual([
      { stage: 'historico' },
      { error: { code: 'ECAMPUS_UNAVAILABLE', message: expect.any(String) } },
    ]);
    expect(sessions[0]!.calls.at(-1)).toBe('logout');
  });

  it('aborts the e-Campus calls and logs out when the client goes away [RF-2]', async () => {
    const { appPromise, sessions, signals } = setup({ transcript: untilAborted });
    const app = await appPromise;
    await app.listen({ port: 0, host: '127.0.0.1' });
    const { port } = app.server.address() as AddressInfo;
    await new Promise<void>((resolve, reject) => {
      const request = httpRequest(
        { host: '127.0.0.1', port, path: '/api/ecampus/sync', method: 'POST', headers: { 'content-type': 'application/json' } },
        (response) => {
          response.once('data', () => {
            request.destroy();
            resolve();
          });
        },
      );
      request.on('error', () => undefined);
      request.end(JSON.stringify({ cpf: CPF, senha: 'x' }));
      setTimeout(() => reject(new Error('no stage line')), 5000);
    });
    await sessions[0]!.loggedOut;
    expect(signals[0]!.aborted).toBe(true);
  });

  it('refuses unexpected fields and oversized bodies', async () => {
    const { appPromise } = setup();
    const app = await appPromise;
    expect((await sync(app, { cpf: CPF, senha: 'x', extra: 1 })).statusCode).toBe(400);
    expect((await sync(app, { cpf: CPF, senha: 'x'.repeat(5000) })).statusCode).toBeGreaterThanOrEqual(400);
  });
});
