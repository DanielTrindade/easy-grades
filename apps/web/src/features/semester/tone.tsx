import { CircleX, TriangleAlert } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { SummaryTone } from './projection-copy';

export const TONE_TEXT: Record<SummaryTone, string> = {
  ok: 'text-ink',
  pen: 'text-pen-ink',
  warning: 'text-warning',
  danger: 'text-danger',
};

/** Color never carries the risk alone: amber and red lines lead with their icon. */
export function ToneIcon({ tone, className }: { tone: SummaryTone; className?: string }) {
  if (tone === 'warning') return <TriangleAlert aria-hidden className={cn('size-3.5 shrink-0', className)} />;
  if (tone === 'danger') return <CircleX aria-hidden className={cn('size-3.5 shrink-0', className)} />;
  return null;
}
