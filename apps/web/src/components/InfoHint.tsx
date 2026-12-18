import { useState, type ReactNode } from 'react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

export function InfoHint({ text, children }: { text: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <TooltipProvider delayDuration={300}>
      <Tooltip open={open} onOpenChange={setOpen}>
        <TooltipTrigger asChild>
          <button
            type="button"
            className="relative cursor-help rounded-full outline-none before:absolute before:-inset-y-2 before:inset-x-0 focus-visible:ring-3 focus-visible:ring-ring/50"
            onClick={(event) => {
              event.preventDefault();
              setOpen(true);
            }}
          >
            {children}
          </button>
        </TooltipTrigger>
        <TooltipContent
          sideOffset={6}
          collisionPadding={12}
          className="max-w-[min(18rem,85vw)] rounded-xl py-2 wrap-anywhere motion-reduce:animate-none"
        >
          {text}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
