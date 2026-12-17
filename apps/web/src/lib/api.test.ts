import { sampleCurriculum, sampleTranscript } from '@easy-grades/core/fixtures';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, OFFLINE_MESSAGE, fetchCurriculum, syncEcampus, uploadDocuments } from './api';

const pdf = (name: string) => new File(['%PDF-1.7'], name, { type: 'application/pdf' });
const respond = (status: number, body: unknown) =>
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));

afterEach(() => {
  vi.restoreAllMocks();
});

describe('uploadDocuments', () => {
  it('posts both files and returns the validated response', async () => {
    const fetchSpy = respond(200, { curriculum: sampleCurriculum, transcript: sampleTranscript });
    const result = await uploadDocuments(pdf('c.pdf'), pdf('h.pdf'));
    expect(result.transcript.officialCr).toBe(7.757);
    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(url).toBe('/api/parse');
    const body = init!.body as FormData;
    expect(body.get('curriculo')).toBeInstanceOf(File);
    expect(body.get('historico')).toBeInstanceOf(File);
  });

  it('surfaces the server error code and message', async () => {
    respond(422, { error: { code: 'NOT_CURRICULUM', message: 'Arquivo errado.' } });
    await expect(uploadDocuments(pdf('c.pdf'), pdf('h.pdf'))).rejects.toMatchObject({ code: 'NOT_CURRICULUM', message: 'Arquivo errado.' });
  });

  it('maps network failures to an offline message', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(uploadDocuments(pdf('c.pdf'), pdf('h.pdf'))).rejects.toMatchObject({ code: 'INTERNAL', message: OFFLINE_MESSAGE });
  });

  it('rejects responses that do not match the schema', async () => {
    respond(200, { curriculum: {}, transcript: {} });
    await expect(uploadDocuments(pdf('c.pdf'), pdf('h.pdf'))).rejects.toBeInstanceOf(ApiError);
  });
});

const ndjson = (lines: unknown[]) =>
  new Response(lines.map((line) => JSON.stringify(line)).join('\n'), { status: 200, headers: { 'content-type': 'application/x-ndjson' } });
const result = { curriculum: sampleCurriculum, transcript: sampleTranscript, semester: null, semesterError: 'ECAMPUS_CHANGED' };

describe('syncEcampus', () => {
  it('posts the credentials as JSON, reports each stage and resolves with the result', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      ndjson([{ stage: 'historico' }, { stage: 'notas' }, { stage: 'montando' }, { result }]),
    );
    const stages: string[] = [];
    const synced = await syncEcampus({ cpf: '123.456.789-09', senha: 'x', perfilCurso: 'IE17' }, (stage) => stages.push(stage));
    expect(stages).toEqual(['historico', 'notas', 'montando']);
    expect(synced.transcript.courseCode).toBe(sampleTranscript.courseCode);
    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(url).toBe('/api/ecampus/sync');
    expect(init!.method).toBe('POST');
    expect(JSON.parse(String(init!.body))).toEqual({ cpf: '123.456.789-09', senha: 'x', perfilCurso: 'IE17' });
  });

  it('carries the profile options of a PROFILE_CHOICE answer', async () => {
    respond(409, {
      error: { code: 'PROFILE_CHOICE', message: 'Escolha.', options: [{ courseCode: 'IE17', courseName: 'Engenharia de Software' }] },
    });
    await expect(syncEcampus({ cpf: '1', senha: 'x' }, () => undefined)).rejects.toMatchObject({
      code: 'PROFILE_CHOICE',
      options: [{ courseCode: 'IE17', courseName: 'Engenharia de Software' }],
    });
  });

  it('rejects with the code of an error line in the middle of the stream', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      ndjson([{ stage: 'historico' }, { error: { code: 'ECAMPUS_UNAVAILABLE', message: 'O e-Campus não respondeu.' } }]),
    );
    await expect(syncEcampus({ cpf: '1', senha: 'x' }, () => undefined)).rejects.toMatchObject({ code: 'ECAMPUS_UNAVAILABLE' });
  });

  it('treats a stream that ends without a result as an internal error', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(ndjson([{ stage: 'historico' }]));
    await expect(syncEcampus({ cpf: '1', senha: 'x' }, () => undefined)).rejects.toMatchObject({ code: 'INTERNAL' });
  });
});

describe('fetchCurriculum', () => {
  it('reads one published matrix', async () => {
    const fetchSpy = respond(200, { curriculum: sampleCurriculum });
    expect((await fetchCurriculum(2663, 11572)).courseCode).toBe(sampleCurriculum.courseCode);
    expect(fetchSpy.mock.calls[0]![0]).toBe('/api/curriculum?curso=2663&versao=11572');
  });
});
