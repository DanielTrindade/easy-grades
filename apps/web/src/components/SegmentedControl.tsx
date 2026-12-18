import { useState } from 'react';
import { ChoiceGroup, type ChoiceItem } from '@/components/ChoiceGroup';
import { cn } from '@/lib/utils';

interface SegmentedControlProps<T extends string> {
  label: string;
  items: readonly ChoiceItem<T>[];
  value: T;
  onValueChange: (value: T) => void;
  className?: string;
}

export function SegmentedControl<T extends string>({ className, items, value, ...props }: SegmentedControlProps<T>) {
  const index = Math.max(0, items.findIndex((item) => item.value === value));
  // Arrow keys step through the segments many times in a row; the pill follows them at once, as keyboard moves never animate.
  const [byKeyboard, setByKeyboard] = useState(false);
  return (
    <div className="contents" onKeyDownCapture={() => setByKeyboard(true)} onPointerDownCapture={() => setByKeyboard(false)}>
      <ChoiceGroup
        {...props}
        items={items}
        value={value}
        className={cn('relative inline-flex rounded-full bg-muted p-0.5', className)}
        itemClassName="relative z-10 inline-flex min-h-11 flex-1 items-center justify-center rounded-full px-4 text-sm text-ink-muted outline-none transition-colors duration-150 ease-snap focus-visible:ring-3 focus-visible:ring-ring/50 aria-[checked=false]:hover:text-ink aria-checked:font-medium aria-checked:text-ink md:min-h-8 md:pointer-coarse:min-h-11"
      >
        {/* One raised pill slides between the segments: the segments are equal width, so its offset is its own width. */}
        <span
          aria-hidden
          data-slot="segment-indicator"
          data-instant={byKeyboard || undefined}
          className="segment-indicator absolute inset-y-0.5 left-0.5 rounded-full bg-surface shadow-sm ring-1 ring-field"
          style={{ width: `calc((100% - 0.25rem) / ${items.length})`, transform: `translateX(${index * 100}%)` }}
        />
      </ChoiceGroup>
    </div>
  );
}
