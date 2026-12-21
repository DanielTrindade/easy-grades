import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ECAMPUS_PATHS,
  EcampusAuthError,
  EcampusEnrollmentClosedError,
  EcampusLayoutError,
  EcampusUnavailableError,
  MAX_HTML_BYTES,
  createEcampusSession,
} from '../src/ecampus/session';

const fixture = (name: string): string => readFileSync(new URL(`./fixtures/ecampus/${name}`, import.meta.url), 'utf8');
const LOGIN = fixture('login.html');
const HOME = fixture('home-perfis.html');
const NOTAS_INDEX = fixture('notas-index.html');
const GET_NOTAS = fixture('getNotas.html');
const SOLICITACAO = fixture('solicitacao-matricula.html');
const ORIGIN = 'https://ecampus.ufam.edu.br';

interface Call {
  method: string;
  path: string;
  search: string;
  body: string;
  headers: Headers;
  redirect: RequestInit['redirect'];
}

type Route = (call: Call) => Response | Promise<Response>;

function fakeEcampus(routes: Record<string, Route>) {
  const calls: Call[] = [];
  const fetchImpl = (async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = new URL(String(input));
    const call: Call = {
      method: init.method ?? 'GET',
      path: url.pathname,
      search: url.search,
      body: init.body ? String(init.body) : '',
      headers: new Headers(init.headers),
      redirect: init.redirect,
    };
    calls.push(call);
    init.signal?.throwIfAborted();
    const route = routes[`${call.method} ${call.path}`];
    if (!route) return new Response('not found', { status: 404 });
    return route(call);
  }) as typeof fetch;
  return { calls, fetchImpl };
}

const html = (body: string, headers: Record<string, string> = {}): Response =>
  new Response(body, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', ...headers } });
const redirectTo = (location: string, setCookie?: string): Response => {
  const headers = new Headers({ location });
  if (setCookie) headers.append('set-cookie', setCookie);
  return new Response(null, { status: 302, headers });
};
const pdf = (bytes = '%PDF-1.4\n%fake'): Response => new Response(bytes, { status: 200, headers: { 'content-type': 'application/pdf' } });

function session(fetchImpl: typeof fetch, signal: AbortSignal = new AbortController().signal) {
  return createEcampusSession({ signal, fetch: fetchImpl });
}

describe('e-Campus session', () => {
  it('signs in with a form post, manual redirects and an honest user agent', async () => {
    const { calls, fetchImpl } = fakeEcampus({
      'POST /ecampus/home/loginValida': () => redirectTo('/ecampus/home/index', 'JSESSIONID=abc; Path=/ecampus; HttpOnly'),
      'GET /ecampus/home/index': () => html(HOME),
    });
    await session(fetchImpl).login('12345678909', 's3nh@');
    expect(calls[0]!.method).toBe('POST');
    expect(calls[0]!.path).toBe('/ecampus/home/loginValida');
    expect(calls[0]!.body).toBe('usuario=12345678909&senha=s3nh%40&enviar=Entrar');
    expect(calls[0]!.redirect).toBe('manual');
    expect(calls[0]!.headers.get('user-agent')).toMatch(/^EasyGrades\//);
    expect(calls[1]!.headers.get('cookie')).toBe('JSESSIONID=abc');
  });

  it('rejects a wrong password when the login page comes back', async () => {
    const { fetchImpl } = fakeEcampus({ 'POST /ecampus/home/loginValida': () => html(LOGIN) });
    await expect(session(fetchImpl).login('12345678909', 'errada')).rejects.toBeInstanceOf(EcampusAuthError);
  });

  it('keeps cookies inside one session', async () => {
    const first = fakeEcampus({
      'POST /ecampus/home/loginValida': () => html(HOME, { 'set-cookie': 'JSESSIONID=one; Path=/' }),
      'GET /ecampus/home/setModulo/22': () => html(HOME),
    });
    const a = session(first.fetchImpl);
    await a.login('12345678909', 'x');
    await a.activateStudentModule();
    expect(first.calls[1]!.headers.get('cookie')).toBe('JSESSIONID=one');

    const second = fakeEcampus({ 'GET /ecampus/home/setModulo/22': () => html(HOME) });
    await session(second.fetchImpl).activateStudentModule();
    expect(second.calls[0]!.headers.get('cookie')).toBeNull();
  });

  it('refuses redirects to another host or outside the allowlist', async () => {
    const offHost = fakeEcampus({ 'POST /ecampus/home/loginValida': () => redirectTo('https://evil.example/steal') });
    await expect(session(offHost.fetchImpl).login('12345678909', 'x')).rejects.toBeInstanceOf(EcampusUnavailableError);
    expect(offHost.calls).toHaveLength(1);

    const offPath = fakeEcampus({ 'POST /ecampus/home/loginValida': () => redirectTo('/ecampus/admin/usuarios') });
    await expect(session(offPath.fetchImpl).login('12345678909', 'x')).rejects.toBeInstanceOf(EcampusUnavailableError);
    expect(offPath.calls).toHaveLength(1);
  });

  it('refuses a redirect without a location instead of looping', async () => {
    const { calls, fetchImpl } = fakeEcampus({ 'GET /ecampus/home/setModulo/22': () => new Response(null, { status: 302 }) });
    await expect(session(fetchImpl).activateStudentModule()).rejects.toBeInstanceOf(EcampusUnavailableError);
    expect(calls).toHaveLength(1);
  });

  it('keeps the query string and repeats the method on 307 and 308', async () => {
    const { calls, fetchImpl } = fakeEcampus({
      'POST /ecampus/home/setPerfil': (call) =>
        call.search === '' ? new Response(null, { status: 307, headers: { location: '/ecampus/home/setPerfil?ok=1' } }) : redirectTo('/ecampus/home/index?aba=2'),
      'GET /ecampus/home/index': () => html(HOME),
    });
    await session(fetchImpl).selectProfile('22-00000000');
    expect(calls.map((call) => `${call.method} ${call.path}${call.search}`)).toEqual([
      'POST /ecampus/home/setPerfil',
      'POST /ecampus/home/setPerfil?ok=1',
      'GET /ecampus/home/index?aba=2',
    ]);
    expect(calls[1]!.body).toBe('perfil=22-00000000');
  });

  it('treats the login page in the middle of the flow as a lost session [RF-1]', async () => {
    const page = fakeEcampus({ 'GET /ecampus/notasEFrequencia/index': () => html(LOGIN) });
    await expect(session(page.fetchImpl).fetchSemesterHtml()).rejects.toBeInstanceOf(EcampusUnavailableError);

    const bounce = fakeEcampus({ 'GET /ecampus/home/setModulo/22': () => redirectTo('/ecampus/home/login') });
    await expect(session(bounce.fetchImpl).activateStudentModule()).rejects.toBeInstanceOf(EcampusUnavailableError);
  });

  it('refuses oversized answers', async () => {
    const big = 'x'.repeat(MAX_HTML_BYTES + 1);
    const { fetchImpl } = fakeEcampus({ 'GET /ecampus/home/setModulo/22': () => html(big) });
    await expect(session(fetchImpl).activateStudentModule()).rejects.toBeInstanceOf(EcampusUnavailableError);
  });

  it('downloads the transcript PDF and rejects anything else', async () => {
    const good = fakeEcampus({ 'POST /ecampus/reportHistoricoEscolarAnalitico/index': () => pdf() });
    const bytes = await session(good.fetchImpl).fetchTranscriptPdf();
    expect(good.calls[0]!.body).toBe('_action_report=Emitir+Documento');
    expect(new TextDecoder().decode(bytes.subarray(0, 5))).toBe('%PDF-');

    const notPdf = fakeEcampus({ 'POST /ecampus/reportHistoricoEscolarAnalitico/index': () => html(HOME) });
    await expect(session(notPdf.fetchImpl).fetchTranscriptPdf()).rejects.toBeInstanceOf(EcampusUnavailableError);
  });

  it('reads the default term from the grades page and posts it to getNotas', async () => {
    const { calls, fetchImpl } = fakeEcampus({
      'GET /ecampus/notasEFrequencia/index': () => html(NOTAS_INDEX),
      'POST /ecampus/notasEFrequencia/getNotas': () => html(GET_NOTAS),
    });
    const page = await session(fetchImpl).fetchSemesterHtml();
    expect(page).toEqual({ html: GET_NOTAS, year: 2026, periodCode: '202' });
    expect(calls[1]!.body).toBe('ano=2026&periodo=202');
    expect(calls[1]!.headers.get('x-requested-with')).toBe('XMLHttpRequest');
  });

  it('decodes pages in the charset the e-Campus declares', async () => {
    const latin1 = (text: string) =>
      new Response(Buffer.from(text, 'latin1'), { status: 200, headers: { 'content-type': 'text/html; charset="ISO-8859-1"' } });
    const { fetchImpl } = fakeEcampus({
      'GET /ecampus/notasEFrequencia/index': () => latin1(NOTAS_INDEX),
      'POST /ecampus/notasEFrequencia/getNotas': () => latin1(GET_NOTAS),
    });
    const page = await session(fetchImpl).fetchSemesterHtml();
    expect(page.html).toContain('Período');
    expect(page.html).toContain('Disciplina Fictícia 1');
  });

  it('reads the enrollment page when it is open and reports a bounce home as a closed period', async () => {
    const open = fakeEcampus({ 'GET /ecampus/solicitacaoMatricula/index': () => html(SOLICITACAO) });
    await expect(session(open.fetchImpl).fetchEnrollmentPage()).resolves.toBe(SOLICITACAO);
    expect(open.calls[0]).toMatchObject({ method: 'GET', path: '/ecampus/solicitacaoMatricula/index' });

    const closed = fakeEcampus({
      'GET /ecampus/solicitacaoMatricula/index': () => redirectTo('/ecampus/home/index'),
      'GET /ecampus/home/index': () => html(HOME),
    });
    await expect(session(closed.fetchImpl).fetchEnrollmentPage()).rejects.toBeInstanceOf(EcampusEnrollmentClosedError);
    expect(closed.calls.map((call) => call.path)).toEqual(['/ecampus/solicitacaoMatricula/index', '/ecampus/home/index']);
  });

  it('treats a login redirect on the enrollment page as a lost session', async () => {
    const expired = fakeEcampus({
      'GET /ecampus/solicitacaoMatricula/index': () => redirectTo('/ecampus/home/login'),
      'GET /ecampus/home/login': () => html(LOGIN),
    });
    await expect(session(expired.fetchImpl).fetchEnrollmentPage()).rejects.toBeInstanceOf(EcampusUnavailableError);
  });

  it('reports a grades page without the term form as a layout change', async () => {
    const { fetchImpl } = fakeEcampus({ 'GET /ecampus/notasEFrequencia/index': () => html(HOME) });
    await expect(session(fetchImpl).fetchSemesterHtml()).rejects.toBeInstanceOf(EcampusLayoutError);
  });

  it('lists the profiles and switches between them', async () => {
    const { calls, fetchImpl } = fakeEcampus({
      'GET /ecampus/home/index': () => html(HOME),
      'POST /ecampus/home/setPerfil': () => redirectTo('/ecampus/home/index'),
    });
    const s = session(fetchImpl);
    expect(await s.listProfiles()).toEqual([
      { value: '22-00000000', label: 'Aluno - 00000000', active: true },
      { value: '1407-00000001', label: 'Aluno Desistente - 00000001', active: false },
    ]);
    await s.selectProfile('1407-00000001');
    expect(calls.find((call) => call.path === '/ecampus/home/setPerfil')!.body).toBe('perfil=1407-00000001');
  });

  it('logs out without throwing, even when the e-Campus fails or the request was aborted', async () => {
    const failing = fakeEcampus({ 'GET /ecampus/home/logout': () => new Response('boom', { status: 500 }) });
    await expect(session(failing.fetchImpl).logout()).resolves.toBeUndefined();
    expect(failing.calls[0]!.path).toBe('/ecampus/home/logout');

    const controller = new AbortController();
    controller.abort();
    const aborted = fakeEcampus({ 'GET /ecampus/home/logout': () => redirectTo('/ecampus/home/login') });
    await expect(session(aborted.fetchImpl, controller.signal).logout()).resolves.toBeUndefined();
    expect(aborted.calls).toHaveLength(1);
  });

  it('rejects pending calls once the request is aborted', async () => {
    const controller = new AbortController();
    const { fetchImpl } = fakeEcampus({
      'GET /ecampus/home/setModulo/22': () => {
        controller.abort();
        return html(HOME);
      },
      'GET /ecampus/home/index': () => html(HOME),
    });
    const s = session(fetchImpl, controller.signal);
    await expect(s.activateStudentModule()).rejects.toThrow();
    await expect(s.listProfiles()).rejects.toThrow();
  });

  it('only allows the documented paths', () => {
    expect([...ECAMPUS_PATHS].every((path) => path.startsWith('/ecampus/'))).toBe(true);
    expect(ECAMPUS_PATHS.has('/ecampus/notasEFrequencia/getNotas')).toBe(true);
    expect(ECAMPUS_PATHS.has('/ecampus/solicitacaoMatricula/index')).toBe(true);
    expect(ECAMPUS_PATHS.size).toBe(10);
    expect(ORIGIN).toBe('https://ecampus.ufam.edu.br');
  });
});
