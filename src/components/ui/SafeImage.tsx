import React, { useState } from 'react';
import { Building2 } from 'lucide-react';
import { cn } from '../../lib/utils';

interface SafeImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  fallbackTitle?: string;
}

export function SafeImage({
  src,
  alt,
  className,
  fallbackTitle,
  loading = 'lazy',
  ...props
}: SafeImageProps) {
  const [hasError, setHasError] = useState(false);

  if (!src || hasError) {
    return (
      <div
        role="img"
        aria-label={alt || fallbackTitle || 'تصویر ملک'}
        className={cn(
          'flex h-full w-full flex-col items-center justify-center gap-2 bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
          className
        )}
      >
        <Building2 className="h-8 w-8 text-teal-700/70 dark:text-teal-400/70" />
        <span className="max-w-[80%] truncate px-3 text-xs font-medium">
          {fallbackTitle || alt || 'کاشانه'}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={loading}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={cn('h-full w-full object-cover', className)}
      {...props}
    />
  );
}
