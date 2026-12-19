import React, { Suspense, lazy } from 'react';
import type { InteractiveLocationMapProps } from './InteractiveLocationMap';

const DeferredInteractiveLocationMap = lazy(() =>
  import('./InteractiveLocationMap').then((mod) => ({ default: mod.InteractiveLocationMap }))
);

export function LazyInteractiveLocationMap(props: InteractiveLocationMapProps) {
  return (
    <Suspense
      fallback={
        <div className="flex h-80 w-full items-center justify-center rounded-2xl border border-slate-200 bg-slate-100 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-[#0B172A] dark:text-slate-400">
          در حال بارگذاری نقشه...
        </div>
      }
    >
      <DeferredInteractiveLocationMap {...props} />
    </Suspense>
  );
}
