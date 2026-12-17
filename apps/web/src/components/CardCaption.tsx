import type { LucideIcon } from 'lucide-react';

interface CardCaptionProps {
  id: string;
  icon: LucideIcon;
  children: string;
}

export function CardCaption({ id, icon: Icon, children }: CardCaptionProps) {
  return (
    <h2 id={id} className="flex items-center gap-1.5 font-sans text-caption font-semibold tracking-normal font-stretch-normal text-pen-ink">
      <Icon aria-hidden className="size-4 shrink-0" />
      {children}
    </h2>
  );
}
