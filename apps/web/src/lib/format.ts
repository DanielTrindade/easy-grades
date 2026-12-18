const decimals = (n: number) => new Intl.NumberFormat('pt-BR', { minimumFractionDigits: n, maximumFractionDigits: n });
const integer = new Intl.NumberFormat('pt-BR');

export const formatCr = (value: number | null): string => (value === null ? 'sem nota' : decimals(3).format(value));
export const formatGrade = (value: number | null): string => (value === null ? '—' : decimals(2).format(value));
export const formatOneDecimal = (value: number): string => decimals(1).format(value);
export const formatPercent = (value: number): string => `${decimals(2).format(value)}%`;
export const formatHours = (value: number): string => `${integer.format(value)} h`;
export const formatCount = (value: number): string => integer.format(value);

/** "1 crédito", "14 créditos": the count is written as is, the noun follows it. */
export const pluralize = (count: number, singular: string, plural: string): string => `${count} ${count === 1 ? singular : plural}`;

const LOWERCASE_WORDS = new Set(['a', 'à', 'ao', 'as', 'da', 'das', 'de', 'do', 'dos', 'e', 'em', 'na', 'no', 'o', 'os', 'para', 'por']);
const ROMAN = /^(?=[IVXLC]+$)C{0,3}(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/;

/** "ALGORITMOS E ESTRUTURA DE DADOS II" → "Algoritmos e Estrutura de Dados II" */
export function toTitleCase(name: string): string {
  const words = name.split(/\s+/);
  return words
    .map((word, index) => {
      if (ROMAN.test(word)) return word;
      const lower = word.toLocaleLowerCase('pt-BR');
      if (index > 0 && index < words.length - 1 && LOWERCASE_WORDS.has(lower)) return lower;
      return lower.charAt(0).toLocaleUpperCase('pt-BR') + lower.slice(1);
    })
    .join(' ');
}

export const listNames = (names: readonly string[]): string =>
  names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`;

/** "2027.1" → "27/1", for axis labels. */
export const formatShortTerm = (term: string): string => term.slice(2).replace('.', '/');

const time = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });
const dayMonth = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' });

export const formatShortDate = (iso: string): string => dayMonth.format(new Date(iso));

export function formatUpdatedAt(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  const startOfDay = (value: Date) => new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
  const days = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
  const day = days === 0 ? 'hoje' : days === 1 ? 'ontem' : dayMonth.format(date);
  return `${day}, ${time.format(date)}`;
}
