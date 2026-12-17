import { describe, expect, it } from 'vitest';
import { ERROR_CODES, ERROR_MESSAGES } from './index';

describe('errors', () => {
  it('gives every error code a non-empty message', () => {
    for (const code of ERROR_CODES) {
      expect(ERROR_MESSAGES[code].trim().length).toBeGreaterThan(0);
    }
  });

  it('keeps the exact e-Campus messages from the spec', () => {
    expect(ERROR_MESSAGES.ECAMPUS_AUTH).toBe('CPF ou senha incorretos.');
    expect(ERROR_MESSAGES.ECAMPUS_LOCK_GUARD).toContain('5 erros');
    expect(ERROR_MESSAGES.ECAMPUS_LOCK_GUARD).toBe(
      'Muitas tentativas com este CPF. Aguarde 15 minutos: o e-Campus bloqueia a conta depois de 5 erros.',
    );
    expect(ERROR_MESSAGES.ECAMPUS_UNAVAILABLE).toBe('O e-Campus não respondeu. Tente de novo mais tarde.');
    expect(ERROR_MESSAGES.ECAMPUS_CHANGED).toBe(
      'O e-Campus mudou a página de notas e ainda não conseguimos lê-la.',
    );
    expect(ERROR_MESSAGES.PROFILE_CHOICE).toBe(
      'Seu CPF tem mais de um curso ativo. Escolha qual acompanhar.',
    );
    expect(ERROR_MESSAGES.CURRICULUM_NOT_FOUND).toBe(
      'A matriz do seu curso não está publicada no e-Campus. Escolha o curso manualmente.',
    );
    expect(ERROR_MESSAGES.INVALID_CPF).toBe('CPF inválido.');
  });
});
