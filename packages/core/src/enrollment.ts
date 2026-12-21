import { z } from 'zod';
import { CodeSchema, NameSchema, ProgramCodeSchema } from './schemas';

export const EnrollmentClassIdSchema = z.string().regex(/^[A-Za-z0-9_-]{1,24}$/);
export type EnrollmentClassId = z.infer<typeof EnrollmentClassIdSchema>;

export const EnrollmentClassSchema = z.object({
  /** Value posted as the option of `#solicitacoes` and sent to `loadDetalhesTurma`; not the printed code. */
  id: EnrollmentClassIdSchema,
  classGroup: z.string().min(1).max(20),
  vacancies: z.number().int().min(0).max(99999).nullable(),
  requests: z.number().int().min(0).max(99999).nullable(),
});
export type EnrollmentClass = z.infer<typeof EnrollmentClassSchema>;

export const EnrollmentDisciplineSchema = z.object({
  code: CodeSchema,
  name: NameSchema,
  classes: z.array(EnrollmentClassSchema).max(200),
});
export type EnrollmentDiscipline = z.infer<typeof EnrollmentDisciplineSchema>;

export const EnrollmentOfferSchema = z.object({
  courseCode: ProgramCodeSchema,
  period: z.string().min(1).max(80),
  disciplines: z.array(EnrollmentDisciplineSchema).max(400),
});
export type EnrollmentOffer = z.infer<typeof EnrollmentOfferSchema>;

export const EnrollmentSolicitationSchema = z.object({
  classes: z
    .array(EnrollmentClassIdSchema)
    .min(1)
    .max(30)
    .refine((ids) => new Set(ids).size === ids.length, { message: 'duplicate class' }),
  validationCode: z.string().trim().min(1).max(32),
});
export type EnrollmentSolicitation = z.infer<typeof EnrollmentSolicitationSchema>;

export function toggleEnrollmentClass(selected: readonly string[], id: string): string[] {
  return selected.includes(id) ? selected.filter((current) => current !== id) : [...selected, id];
}

export function moveEnrollmentClass(selected: readonly string[], id: string, direction: 'up' | 'down'): string[] {
  const index = selected.indexOf(id);
  const target = direction === 'up' ? index - 1 : index + 1;
  if (index < 0 || target < 0 || target >= selected.length) return [...selected];
  const next = [...selected];
  [next[index], next[target]] = [next[target]!, next[index]!];
  return next;
}

export function removeEnrollmentClasses(selected: readonly string[], ids: readonly string[]): string[] {
  const remove = new Set(ids);
  return selected.filter((id) => !remove.has(id));
}

export function findOfferedClass(
  offer: EnrollmentOffer,
  id: string,
): { discipline: EnrollmentDiscipline; enrollmentClass: EnrollmentClass } | null {
  for (const discipline of offer.disciplines) {
    const enrollmentClass = discipline.classes.find((current) => current.id === id);
    if (enrollmentClass) return { discipline, enrollmentClass };
  }
  return null;
}

export function offeredDisciplinesForPlan(offer: EnrollmentOffer, plannedCodes: readonly string[]): EnrollmentDiscipline[] {
  const planned = new Set(plannedCodes);
  return offer.disciplines.filter((discipline) => planned.has(discipline.code));
}
