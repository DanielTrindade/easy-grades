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
import type { FastifyPluginAsync, FastifyReply } from 'fastify';
import { z } from 'zod';
import { findCurriculumIds } from '../ecampus/curriculum-lookup';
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
  parseTranscript: (pdf: Uint8Array) => Promise<Transcript>;
  syncTimeoutMs: number;
}

export const SYNC_BODY_LIMIT = 4096;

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

interface ChosenProfile {
  /** The grades page already fetched while choosing, reused instead of asking the e-Campus again. */
  page: SemesterPage | null;
}

/** Picks the student profile, or returns the options when the student has to choose. */
async function resolveProfile(session: EcampusSessionLike, wanted: string | undefined): Promise<ChosenProfile | ProfileOption[]> {
  const profiles = await session.listProfiles();
  const active = profiles.filter((profile) => profile.active);
  const candidates = active.length > 0 ? active : profiles;
  if (candidates.length <= 1) return { page: null };

  const options: ProfileOption[] = [];
  for (const profile of candidates) {
    await session.selectProfile(profile.value);
    const page = await session.fetchSemesterHtml();
    const programme = ProfileOptionSchema.safeParse(parseProfileCourse(page.html));
    if (!programme.success) continue;
    if (programme.data.courseCode === wanted) return { page };
    options.push(programme.data);
  }
  return options;
}

function readSemester(page: SemesterPage): Semester | null {
  try {
    return parseSemesterHtml(page.html, page);
  } catch (error) {
    if (error instanceof SemesterLayoutError) return null;
    throw error;
  }
}

async function readCurriculum(service: CurriculumService, transcript: Transcript): Promise<Curriculum | null> {
  const ids = await findCurriculumIds(service, transcript.courseCode, transcript.curriculumVersion);
  if (!ids) return null;
  try {
    return await service.getCurriculum(ids.courseId, ids.versionId);
  } catch {
    return null;
  }
}

function sendError(reply: FastifyReply, code: ErrorCode, options?: ProfileOption[]): FastifyReply {
  return reply.code(ERROR_STATUS[code]).send({ error: { code, message: ERROR_MESSAGES[code], ...(options ? { options } : {}) } });
}

export const ecampusRoute: FastifyPluginAsync<EcampusRouteOptions> = async (app, opts) => {
  app.post('/api/ecampus/sync', { bodyLimit: SYNC_BODY_LIMIT }, async (request, reply) => {
    const body = SyncBodySchema.safeParse(request.body);
    if (!body.success) return sendError(reply, 'INVALID_UPLOAD');
    const cpf = normalizeCpf(body.data.cpf);
    if (cpf === null) return sendError(reply, 'INVALID_CPF');

    const ip = request.ip ?? null;
    const verdict = opts.guard.check(cpf, ip);
    if (verdict === 'cpf') return sendError(reply, 'ECAMPUS_LOCK_GUARD');
    if (verdict !== 'ok') return sendError(reply, 'RATE_LIMITED');
    opts.guard.recordAttempt(ip);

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

    let chosen: ChosenProfile;
    try {
      try {
        await session.login(cpf, body.data.senha);
      } catch (error) {
        if (error instanceof EcampusAuthError) opts.guard.recordFailure(cpf, ip);
        throw error;
      }
      opts.guard.recordSuccess(cpf);
      await session.activateStudentModule();
      const profile = await resolveProfile(session, body.data.perfilCurso);
      if (Array.isArray(profile)) {
        await finish();
        return sendError(reply, 'PROFILE_CHOICE', profile);
      }
      chosen = profile;
    } catch (error) {
      await finish();
      return sendError(reply, errorCode(error));
    }

    const stream = new PassThrough();
    const write = (line: object) => stream.write(`${JSON.stringify(line)}\n`);
    const stage = (name: SyncStage) => write({ stage: name });

    void (async () => {
      try {
        stage('historico');
        const transcript = await opts.parseTranscript(await session.fetchTranscriptPdf());
        controller.signal.throwIfAborted();

        stage('notas');
        let semester: Semester | null;
        try {
          semester = readSemester(chosen.page ?? (await session.fetchSemesterHtml()));
        } catch (error) {
          if (!(error instanceof EcampusLayoutError)) throw error;
          semester = null;
        }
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
        await finish();
        stream.end();
      }
    })();

    return reply.type('application/x-ndjson').header('cache-control', 'no-store').send(stream);
  });
};
