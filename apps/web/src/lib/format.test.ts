import { describe, expect, it } from 'vitest';
import { formatCr, formatHours, formatOneDecimal, formatPercent, pluralize, toTitleCase } from './format';
import { viewFromHash } from './use-hash-view';

describe('format', () => {
  it('formats numbers the Brazilian way', () => {
    expect(formatCr(7.456)).toBe('7,456');
    expect(formatCr(null)).toBe('sem nota');
    expect(formatPercent(64.69)).toBe('64,69%');
    expect(formatHours(3200)).toBe('3.200 h');
    expect(formatOneDecimal(0.29)).toBe('0,3');
    expect(formatOneDecimal(2)).toBe('2,0');
  });

  it('title-cases course names keeping roman numerals and connectives', () => {
    expect(toTitleCase('ALGORITMOS E ESTRUTURAS DE DADOS II')).toBe('Algoritmos e Estruturas de Dados II');
    expect(toTitleCase('INTRODUÇÃO À COMPUTAÇÃO')).toBe('Introdução à Computação');
    expect(toTitleCase('LABORATÓRIO DE PROGRAMAÇÃO A')).toBe('Laboratório de Programação A');
  });
});

describe('viewFromHash', () => {
  it('reads known views and falls back to the overview', () => {
    expect(viewFromHash('#/fluxograma')).toBe('fluxograma');
    expect(viewFromHash('#/qualquer')).toBe('visao-geral');
    expect(viewFromHash('')).toBe('visao-geral');
  });

  it('opens on the fallback the caller picks when there is no hash', () => {
    expect(viewFromHash('#/semestre')).toBe('semestre');
    expect(viewFromHash('', 'semestre')).toBe('semestre');
    expect(viewFromHash('#/qualquer', 'semestre')).toBe('semestre');
  });
});

describe('pluralize', () => {
  it('uses the singular only for exactly one', () => {
    expect(pluralize(1, 'crédito', 'créditos')).toBe('1 crédito');
    expect(pluralize(0, 'disciplina', 'disciplinas')).toBe('0 disciplinas');
    expect(pluralize(14, 'crédito', 'créditos')).toBe('14 créditos');
  });
});
