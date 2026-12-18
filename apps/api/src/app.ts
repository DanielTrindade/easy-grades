import { ERROR_MESSAGES, type ErrorCode, type Transcript } from '@easy-grades/core';
import helmet from '@fastify/helmet';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyError, type FastifyInstance, type FastifyReply } from 'fastify';
import { basename } from 'node:path';
import { ERROR_STATUS, ParseError } from './errors';
import { CurriculumService, type EcampusReader } from './ecampus/curriculum-service';
import { LoginGuard } from './ecampus/login-guard';
import { createEcampusSession, type EcampusSessionLike } from './ecampus/session';
import { parseTranscriptInWorker } from './parser-worker-client';
import { curriculumRoute } from './routes/curriculum';
import { ecampusRoute } from './routes/ecampus';
import { MAX_FILE_BYTES, parseRoute } from './routes/parse';
import type { TrustProxy } from './trust-proxy';

export interface AppOptions {
  staticDir?: string;
  rateLimitMax?: number;
  parseTimeoutMs?: number;
  logger?: boolean;
  trustProxy?: TrustProxy;
  /** Injected in tests so the e-Campus is never called. */
  ecampusClient?: EcampusReader;
  /** Injected in tests: the signed-in e-Campus session used by the sync. */
  createEcampusSession?: (signal: AbortSignal) => EcampusSessionLike;
  /** Injected in tests to read the transcript in process instead of booting the worker. */
  parseTranscript?: (pdf: Uint8Array, timeoutMs: number) => Promise<Transcript>;
  ipLimits?: boolean;
  syncTimeoutMs?: number;
  /** Temporary: echoes X-Forwarded-For to the caller so the owner can confirm Cloud Run's format. */
  diagIp?: boolean;
}

const MULTIPART_ERRORS: Record<string, ErrorCode> = {
  FST_REQ_FILE_TOO_LARGE: 'TOO_LARGE',
  FST_FILES_LIMIT: 'INVALID_UPLOAD',
  FST_PARTS_LIMIT: 'INVALID_UPLOAD',
  FST_FIELDS_LIMIT: 'INVALID_UPLOAD',
  FST_INVALID_MULTIPART_CONTENT_TYPE: 'INVALID_UPLOAD',
  FST_PROTO_VIOLATION: 'INVALID_UPLOAD',
};

// The service worker, its Workbox runtime and the manifest must be revalidated on every load, or a stale worker
// keeps serving an old build after a deploy.
const NO_CACHE_FILE = /^(sw\.js|workbox-[\w-]+\.js|manifest\.webmanifest)$/;

function setStaticHeaders(reply: FastifyReply, filePath: string): void {
  const name = basename(filePath);
  if (!NO_CACHE_FILE.test(name)) return;
  reply.header('cache-control', 'no-cache');
  if (name.endsWith('.webmanifest')) reply.header('content-type', 'application/manifest+json');
}

const CANONICAL_HOST = 'easygrades.com.br';
const WWW_HOST = `www.${CANONICAL_HOST}`;

const SAFE_ROUTE_IDS: Record<string, string> = {
  '/api/health': 'api.health',
  '/api/parse': 'api.parse',
  '/api/courses': 'api.courses',
  '/api/courses/:id/versions': 'api.courses.versions',
  '/api/curriculum': 'api.curriculum',
  '/api/ecampus/sync': 'api.ecampus.sync',
  '/api/_diag/ip': 'api.diag.ip',
};

function safeRouteId(route: string | undefined): string {
  return route ? (SAFE_ROUTE_IDS[route] ?? 'unmatched') : 'unmatched';
}

function sendError(reply: FastifyReply, code: ErrorCode): FastifyReply {
  return reply.code(ERROR_STATUS[code]).send({ error: { code, message: ERROR_MESSAGES[code] } });
}

export async function buildApp(opts: AppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({
    // Allowlist route identifiers; request paths and query strings may contain PII.
    logger: opts.logger
      ? {
          level: 'info',
          // The serializers already drop bodies; this is the second lock for the sign-in credentials.
          redact: { paths: ['req.body.cpf', 'req.body.senha', 'body.cpf', 'body.senha'], remove: true },
          serializers: {
            req: (req) => ({ method: req.method, route: safeRouteId(req.routeOptions?.url) }),
            res: (res) => ({ statusCode: res.statusCode }),
          },
        }
      : false,
    trustProxy: opts.trustProxy ?? false,
    bodyLimit: 1024 * 1024,
  });

  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'blob:'],
        fontSrc: ["'self'"],
        connectSrc: ["'self'"],
        // Explicit so the PWA's worker and manifest do not depend on how helmet inherits default-src.
        workerSrc: ["'self'"],
        manifestSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        upgradeInsecureRequests: null,
      },
    },
    crossOriginEmbedderPolicy: false,
  });
  // IndexedDB is per origin: serving both hosts would split the student's saved data between them.
  app.addHook('onRequest', async (request, reply) => {
    const host = request.headers.host?.toLowerCase().replace(/:\d+$/, '');
    if (host === WWW_HOST) return reply.redirect(`https://${CANONICAL_HOST}${request.url}`, 308);
  });
  await app.register(rateLimit, { global: false });
  await app.register(multipart, {
    limits: { fileSize: MAX_FILE_BYTES, files: 2, fields: 0, parts: 2, fieldNameSize: 32, headerPairs: 50 },
  });

  app.setErrorHandler((err: FastifyError, request, reply) => {
    if (err instanceof ParseError) return sendError(reply, err.code);
    if (err.statusCode === 429) {
      request.log.warn({ method: request.method, route: safeRouteId(request.routeOptions.url) }, 'rate limit exceeded');
      return sendError(reply, 'RATE_LIMITED');
    }
    const mapped = err.code ? MULTIPART_ERRORS[err.code] : undefined;
    if (mapped) return sendError(reply, mapped);
    if (err.statusCode && err.statusCode >= 400 && err.statusCode < 500) return sendError(reply, 'INVALID_UPLOAD');
    // Error metadata may echo user content; keep only safe request context.
    request.log.error({ method: request.method, route: safeRouteId(request.routeOptions.url) }, 'unhandled error');
    return sendError(reply, 'INTERNAL');
  });

  app.get('/api/health', async () => ({ ok: true }));
  if (opts.diagIp) {
    app.get('/api/_diag/ip', async (request, reply) => {
      const forwarded = request.headers['x-forwarded-for'];
      reply.header('cache-control', 'no-store');
      return { forwardedFor: Array.isArray(forwarded) ? forwarded.join(', ') : (forwarded ?? null), ip: request.ip };
    });
  }
  const curriculumService = new CurriculumService(opts.ecampusClient);
  await app.register(parseRoute, {
    rateLimitMax: opts.rateLimitMax ?? 10,
    parseTimeoutMs: opts.parseTimeoutMs ?? 10_000,
    curriculumService,
  });
  await app.register(ecampusRoute, {
    curriculumService,
    guard: new LoginGuard({ ipLimits: opts.ipLimits ?? false }),
    createSession: opts.createEcampusSession ?? ((signal) => createEcampusSession({ signal })),
    parseTranscript:
      opts.parseTranscript ??
      ((pdf, timeoutMs) => parseTranscriptInWorker(pdf, { timeoutMs: Math.min(timeoutMs, opts.parseTimeoutMs ?? 10_000) })),
    syncTimeoutMs: opts.syncTimeoutMs ?? 30_000,
  });
  await app.register(curriculumRoute, {
    rateLimitMax: opts.rateLimitMax ?? 30,
    service: curriculumService,
  });

  if (opts.staticDir) {
    await app.register(fastifyStatic, { root: opts.staticDir, wildcard: false, setHeaders: setStaticHeaders });
    app.setNotFoundHandler((request, reply) => {
      if (request.method !== 'GET' || request.url.startsWith('/api/')) return sendError(reply, 'NOT_FOUND');
      return reply.sendFile('index.html');
    });
  } else {
    app.setNotFoundHandler((_request, reply) => sendError(reply, 'NOT_FOUND'));
  }
  return app;
}
