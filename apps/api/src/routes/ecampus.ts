import { PassThrough } from 'node:stream';
import {
  ERROR_MESSAGES,
  ProfileOptionSchema,
  ProgramCodeSchema,
  SyncResultSchema,
  normalizeCpf,
  type Curriculum,
  type ErrorCode,
  type ProfileOption,
  type Semester,
  type SyncStage,
  type Transcript,
} from '@easy-grades/core';
import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import type { CurriculumService } from '../ecampus/curriculum-service';
import type { LoginGuard } from '../ecampus/login-guard';
import {
  EcampusAuthError,
  EcampusLayoutError,
  EcampusUnavailableError,
  type EcampusSessionLike,
  type SemesterPage,
} from '../ecampus/session';
import { ERROR_STATUS, ParseError } from '../errors';
import { SemesterLayoutError, parseProfileCourse, parseSemesterHtml } from '../parsers/semester';

export interface EcampusRouteOptions {
  curriculumService: CurriculumService;
  guard: LoginGuard;
  createSession: (signal: AbortSignal) => EcampusSessionLike;
  parseTranscript: (pdf: Uint8Array, timeoutMs: number) => Promise<Transcript>;
  syncTimeoutMs: number;
}

const SyncBodySchema = z
  .object({
    cpf: z.string().max(20),
    senha: z.string().min(1).max(128),
    perfilCurso: ProgramCodeSchema.optional(),
  })
  .strict();

function errorCode(error: unknown): ErrorCode {
  if (error instanceof ParseError) return error.code;
  if (error instanceof EcampusAuthError) return 'ECAMPUS_AUTH';
  if (error instanceof EcampusUnavailableError || error instanceof EcampusLayoutError) return 'ECAMPUS_UNAVAILABLE';
  if (error instanceof Error && (error.name === 'AbortError' || error.name === 'TimeoutError')) return 'ECAMPUS_UNAVAILABLE';
  return 'INTERNAL';
}

const isLayoutError = (error: unknown): boolean => error instanceof EcampusLayoutError || error instanceof SemesterLayoutError;

function untilAborted(signal: AbortSignal): Promise<never> {
  return new Promise((_, reject) => {
    if (signal.aborted) reject(signal.reason);
    else signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  });
}

/** `page` is the grades page already read while choosing, reused instead of asking the e-Campus again. */
type ProfileResolution = { kind: 'chosen'; page: SemesterPage | null } | { kind: 'choose'; options: ProfileOption[] };

async function resolveProfile(session: EcampusSessionLike, wanted: string | undefined): Promise<ProfileResolution> {
  const profiles = await session.listProfiles();
  const active = profiles.filter((profile) => profile.active);
  // Spec: with no active profile, follow the first one rather than asking.
  const candidates = active.length > 0 ? active : profiles.slice(0, 1);
  if (candidates.length <= 1) return { kind: 'chosen', page: null };

  const options: ProfileOption[] = [];
  for (const profile of candidates) {
    await session.selectProfile(profile.value);
    let page: SemesterPage;
    try {
      page = await session.fetchSemesterHtml();
    } catch (error) {
      if (isLayoutError(error)) continue;
      throw error;
    }
    const programme = ProfileOptionSchema.safeParse(parseProfileCourse(page.html));
    if (!programme.success) continue;
    if (programme.data.courseCode === wanted) return { kind: 'chosen', page };
    options.push(programme.data);
  }
  if (options.length > 0) return { kind: 'choose', options };
  // No profile page could be read: follow the first one and let the grades step report the layout change.
  await session.selectProfile(candidates[0]!.value);
  return { kind: 'chosen', page: null };
}

async function readSemester(session: EcampusSessionLike, page: SemesterPage | null): Promise<Semester | null> {
  try {
    const loaded = page ?? (await session.fetchSemesterHtml());
    return parseSemesterHtml(loaded.html, loaded);
  } catch (error) {
    if (isLayoutError(error)) return null;
    throw error;
  }
}

async function readCurriculum(service: CurriculumService, transcript: Transcript): Promise<Curriculum | null> {
  const ids = await service.findIds(transcript.courseCode, transcript.curriculumVersion);
  if (!ids) return null;
  try {
    return await service.getCurriculum(ids.courseId, ids.versionId);
  } catch {
    return null;
  }
}

export const ecampusRoute: FastifyPluginAsync<EcampusRouteOptions> = async (app, opts) => {
  app.post('/api/ecampus/sync', { bodyLimit: 4096 }, async (request, reply) => {
    const body = SyncBodySchema.safeParse(request.body);
    if (!body.success) throw new ParseError('INVALID_UPLOAD');
    const cpf = normalizeCpf(body.data.cpf);
    if (cpf === null) throw new ParseError('INVALID_CPF');

    const verdict = opts.guard.check(cpf, request.ip);
    if (verdict === 'cpf') throw new ParseError('ECAMPUS_LOCK_GUARD');
    if (verdict !== 'ok') throw new ParseError('RATE_LIMITED');
    opts.guard.startLogin(cpf, request.ip);

    const deadlineAt = Date.now() + opts.syncTimeoutMs;
    const controller = new AbortController();
    const deadline = setTimeout(() => controller.abort(new EcampusUnavailableError('sync deadline')), opts.syncTimeoutMs);
    reply.raw.on('close', () => {
      if (!reply.raw.writableFinished) controller.abort(new EcampusUnavailableError('client went away'));
    });
    const session = opts.createSession(controller.signal);
    const finish = async () => {
      clearTimeout(deadline);
      await session.logout();
    };

    let chosen: SemesterPage | null;
    try {
      try {
        await session.login(cpf, body.data.senha);
      } catch (error) {
        if (error instanceof EcampusAuthError) opts.guard.failLogin(request.ip);
        else opts.guard.abandonLogin(cpf);
        throw error;
      }
      opts.guard.passLogin(cpf);
      await session.activateStudentModule();
      const profile = await resolveProfile(session, body.data.perfilCurso);
      if (profile.kind === 'choose') {
        await finish();
        const code = 'PROFILE_CHOICE';
        return reply.code(ERROR_STATUS[code]).send({ error: { code, message: ERROR_MESSAGES[code], options: profile.options } });
      }
      chosen = profile.page;
    } catch (error) {
      await finish();
      throw new ParseError(errorCode(error));
    }

    const stream = new PassThrough();
    const write = (line: object) => stream.write(`${JSON.stringify(line)}\n`);
    const stage = (name: SyncStage) => write({ stage: name });

    void (async () => {
      try {
        stage('historico');
        const pdf = await session.fetchTranscriptPdf();
        const remainingMs = Math.max(1, deadlineAt - Date.now());
        const transcript = await Promise.race([opts.parseTranscript(pdf, remainingMs), untilAborted(controller.signal)]);

        stage('notas');
        const semester = await readSemester(session, chosen);
        controller.signal.throwIfAborted();

        stage('montando');
        const curriculum = await readCurriculum(opts.curriculumService, transcript);
        const result = SyncResultSchema.parse({
          curriculum,
          ...(curriculum ? {} : { curriculumError: 'CURRICULUM_NOT_FOUND' }),
          transcript,
          semester,
          ...(semester ? {} : { semesterError: 'ECAMPUS_CHANGED' }),
        });
        write({ result });
      } catch (error) {
        // Mapped to a fixed code only: the error may carry e-Campus HTML or student data, so it is never logged.
        const code = errorCode(controller.signal.aborted ? controller.signal.reason : error);
        write({ error: { code, message: ERROR_MESSAGES[code] } });
      } finally {
        // The student gets the answer first; the logout still runs before this request is done.
        stream.end();
        await finish();
      }
    })();

    return reply.type('application/x-ndjson').header('cache-control', 'no-store').send(stream);
  });
};
