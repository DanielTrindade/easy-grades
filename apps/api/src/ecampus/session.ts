import { parse } from 'node-html-parser';
import { ECAMPUS_ORIGIN as ORIGIN, PDF_TIMEOUT_MS, REQUEST_TIMEOUT_MS, ecampusGate } from './client';

const USER_AGENT = 'EasyGrades/1.0 (+https://github.com/DanielTrindade/easy-grades)';
const LOGOUT_TIMEOUT_MS = 5_000;
const MAX_REDIRECTS = 3;
export const MAX_HTML_BYTES = 1024 * 1024;
const MAX_PDF_BYTES = 5 * 1024 * 1024;
const LOGIN_PATH = '/ecampus/home/login';
const HOME_PATH = '/ecampus/home/index';
const ENROLLMENT_PATH = '/ecampus/solicitacaoMatricula/index';
const LOGIN_MARKER = 'Acesso ecampus';

export const ECAMPUS_PATHS: ReadonlySet<string> = new Set([
  LOGIN_PATH,
  '/ecampus/home/loginValida',
  '/ecampus/home/setModulo/22',
  '/ecampus/home/setPerfil',
  HOME_PATH,
  '/ecampus/home/logout',
  '/ecampus/reportHistoricoEscolarAnalitico/index',
  '/ecampus/notasEFrequencia/index',
  '/ecampus/notasEFrequencia/getNotas',
  ENROLLMENT_PATH,
]);

export class EcampusAuthError extends Error {
  constructor() {
    super('e-Campus refused the credentials');
    this.name = 'EcampusAuthError';
  }
}

export class EcampusUnavailableError extends Error {
  constructor(reason: string) {
    super(reason);
    this.name = 'EcampusUnavailableError';
  }
}

export class EcampusLayoutError extends Error {
  constructor(reason: string) {
    super(reason);
    this.name = 'EcampusLayoutError';
  }
}

export class EcampusEnrollmentClosedError extends Error {
  constructor() {
    super('e-Campus enrollment is closed');
    this.name = 'EcampusEnrollmentClosedError';
  }
}

export interface Profile {
  /** The e-Campus option value; it carries the matrícula and never leaves the server. */
  value: string;
  label: string;
  active: boolean;
}

export interface SemesterPage {
  html: string;
  year: number;
  periodCode: string;
}

export interface EcampusSessionLike {
  login(cpf: string, senha: string): Promise<void>;
  activateStudentModule(): Promise<void>;
  listProfiles(): Promise<Profile[]>;
  selectProfile(value: string): Promise<void>;
  fetchTranscriptPdf(): Promise<Uint8Array>;
  fetchSemesterHtml(): Promise<SemesterPage>;
  fetchEnrollmentPage(): Promise<string>;
  logout(): Promise<void>;
}

export interface SessionOptions {
  signal: AbortSignal;
  fetch?: typeof fetch;
}

async function readLimited(response: Response, maxBytes: number): Promise<Uint8Array> {
  const declared = Number(response.headers.get('content-length'));
  if (declared > maxBytes) throw new EcampusUnavailableError('response too large');
  if (!response.body) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for await (const chunk of response.body) {
    total += chunk.byteLength;
    if (total > maxBytes) throw new EcampusUnavailableError('response too large');
    chunks.push(chunk);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

interface Page {
  path: string;
  response: Response;
}

class EcampusSession implements EcampusSessionLike {
  private readonly cookies = new Map<string, string>();
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly signal: AbortSignal, fetchImpl: typeof fetch) {
    this.fetchImpl = fetchImpl;
  }

  async login(cpf: string, senha: string): Promise<void> {
    const body = new URLSearchParams({ usuario: cpf, senha, enviar: 'Entrar' });
    const page = await this.request('/ecampus/home/loginValida', { method: 'POST', body });
    const text = await this.readHtml(page);
    if (page.path === LOGIN_PATH || text.includes(LOGIN_MARKER)) throw new EcampusAuthError();
  }

  async activateStudentModule(): Promise<void> {
    await this.readSignedInHtml(await this.request('/ecampus/home/setModulo/22'));
  }

  async listProfiles(): Promise<Profile[]> {
    const text = await this.readSignedInHtml(await this.request('/ecampus/home/index'));
    return parse(text)
      .querySelectorAll('#perfil option')
      .map((option) => {
        const label = option.text.trim();
        return { value: option.getAttribute('value') ?? '', label, active: label.startsWith('Aluno -') };
      })
      .filter((profile) => profile.value !== '');
  }

  async selectProfile(value: string): Promise<void> {
    await this.readSignedInHtml(await this.request('/ecampus/home/setPerfil', { method: 'POST', body: new URLSearchParams({ perfil: value }) }));
  }

  async fetchTranscriptPdf(): Promise<Uint8Array> {
    const page = await this.request(
      '/ecampus/reportHistoricoEscolarAnalitico/index',
      { method: 'POST', body: new URLSearchParams({ _action_report: 'Emitir Documento' }) },
      PDF_TIMEOUT_MS,
    );
    const type = page.response.headers.get('content-type') ?? '';
    const bytes = await readLimited(page.response, MAX_PDF_BYTES);
    const magic = new TextDecoder('latin1').decode(bytes.subarray(0, 5));
    if (!type.includes('application/pdf') || magic !== '%PDF-') throw new EcampusUnavailableError('transcript is not a PDF');
    return bytes;
  }

  async fetchEnrollmentPage(): Promise<string> {
    const page = await this.request(ENROLLMENT_PATH);
    if (page.path === HOME_PATH) {
      await page.response.body?.cancel();
      throw new EcampusEnrollmentClosedError();
    }
    return this.readSignedInHtml(page);
  }

  async fetchSemesterHtml(): Promise<SemesterPage> {
    const index = parse(await this.readSignedInHtml(await this.request('/ecampus/notasEFrequencia/index')));
    const ano = index.querySelector('#ano')?.getAttribute('value')?.trim() ?? '';
    const periodo = index.querySelector('#periodo option[selected]')?.getAttribute('value')?.trim() ?? '';
    if (!/^\d{4}$/.test(ano) || !/^\d{3}$/.test(periodo)) throw new EcampusLayoutError('grades page without the term form');

    const page = await this.request('/ecampus/notasEFrequencia/getNotas', {
      method: 'POST',
      body: new URLSearchParams({ ano, periodo }),
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
    });
    return { html: await this.readSignedInHtml(page), year: Number(ano), periodCode: periodo };
  }

  async logout(): Promise<void> {
    try {
      // Runs from a `finally`, often after the request was aborted, so it gets its own deadline; it skips the gate
      // so a busy queue never keeps a signed-in session alive.
      const response = await this.fetchImpl(`${ORIGIN}/ecampus/home/logout`, {
        method: 'GET',
        headers: this.headers(),
        redirect: 'manual',
        signal: AbortSignal.timeout(LOGOUT_TIMEOUT_MS),
      });
      await response.body?.cancel();
    } catch {
      // The session dies with the e-Campus timeout anyway; a failed logout must not fail the sync.
    } finally {
      this.cookies.clear();
    }
  }

  private headers(extra: Record<string, string> = {}): Record<string, string> {
    const headers: Record<string, string> = { 'User-Agent': USER_AGENT, ...extra };
    if (this.cookies.size > 0) headers.Cookie = [...this.cookies].map(([name, value]) => `${name}=${value}`).join('; ');
    return headers;
  }

  private storeCookies(response: Response): void {
    for (const header of response.headers.getSetCookie()) {
      const [pair = '', ...attributes] = header.split(';');
      const eq = pair.indexOf('=');
      if (eq <= 0) continue;
      const name = pair.slice(0, eq).trim();
      const expired = attributes.some((attribute) => /^\s*max-age\s*=\s*0\s*$/i.test(attribute));
      if (expired) this.cookies.delete(name);
      else this.cookies.set(name, pair.slice(eq + 1).trim());
    }
  }

  private async request(
    path: string,
    init: { method?: string; body?: URLSearchParams; headers?: Record<string, string> } = {},
    timeoutMs = REQUEST_TIMEOUT_MS,
  ): Promise<Page> {
    let current = new URL(`${ORIGIN}${path}`);
    let method = init.method ?? 'GET';
    let body: URLSearchParams | undefined = init.body;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (current.origin !== ORIGIN || !ECAMPUS_PATHS.has(current.pathname)) {
        throw new EcampusUnavailableError('address outside the allowlist');
      }
      const signal = AbortSignal.any([this.signal, AbortSignal.timeout(timeoutMs)]);
      const target = current.href;
      const response = await ecampusGate.run(() =>
        this.fetchImpl(target, { method, body, headers: this.headers(init.headers), redirect: 'manual', signal }),
      );
      this.signal.throwIfAborted();
      this.storeCookies(response);
      if (response.status < 300 || response.status >= 400) {
        if (!response.ok) throw new EcampusUnavailableError(`e-Campus answered ${response.status}`);
        return { path: current.pathname, response };
      }
      await response.body?.cancel();
      const location = response.headers.get('location')?.trim();
      if (!location) throw new EcampusUnavailableError('redirect without a location');
      current = new URL(location, current);
      // 307 and 308 repeat the same request; every other redirect is followed with a GET, as browsers do.
      if (response.status !== 307 && response.status !== 308) {
        method = 'GET';
        body = undefined;
      }
    }
    throw new EcampusUnavailableError('too many redirects');
  }

  private async readHtml(page: Page): Promise<string> {
    const charset = /charset\s*=\s*["']?([\w-]+)/i.exec(page.response.headers.get('content-type') ?? '')?.[1] ?? 'utf-8';
    const bytes = await readLimited(page.response, MAX_HTML_BYTES);
    try {
      return new TextDecoder(charset).decode(bytes);
    } catch {
      return new TextDecoder().decode(bytes);
    }
  }

  private async readSignedInHtml(page: Page): Promise<string> {
    if (page.path === LOGIN_PATH) throw new EcampusUnavailableError('session lost');
    const text = await this.readHtml(page);
    if (text.includes(LOGIN_MARKER)) throw new EcampusUnavailableError('session lost');
    return text;
  }
}

export function createEcampusSession(options: SessionOptions): EcampusSessionLike {
  return new EcampusSession(options.signal, options.fetch ?? fetch);
}
