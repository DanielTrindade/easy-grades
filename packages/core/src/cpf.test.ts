import { describe, expect, it } from 'vitest';
import { isValidCpf, normalizeCpf } from './index';

describe('cpf', () => {
  it('accepts a valid CPF with or without mask', () => {
    expect(isValidCpf('123.456.789-09')).toBe(true);
    expect(isValidCpf('12345678909')).toBe(true);
  });

  it('rejects repeated digits, wrong check digits and short input', () => {
    expect(isValidCpf('11111111111')).toBe(false);
    expect(isValidCpf('123.456.789-00')).toBe(false);
    expect(isValidCpf('1234567890')).toBe(false);
  });

  it('rejects a CPF whose second check digit is wrong', () => {
    expect(isValidCpf('123.456.789-01')).toBe(false);
    expect(normalizeCpf('12345678901')).toBeNull();
  });

  it('normalizes to the eleven digits', () => {
    expect(normalizeCpf(' 123.456.789-09 ')).toBe('12345678909');
  });

  it('returns null for input without a valid CPF', () => {
    expect(normalizeCpf('abc')).toBeNull();
  });
});
