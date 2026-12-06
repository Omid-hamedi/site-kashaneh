import React, { useId } from 'react';

export function getSafeHttpUrl(raw?: string): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';
  if (/[\s\u0000-\u001f\u007f<>"'`]/.test(trimmed)) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    if (!parsed.hostname) return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

export function InstagramBrandIcon({ className = 'h-7 w-7' }: { className?: string }) {
  const uid = useId().replace(/:/g, '');
  const gradId = `ig-grad-${uid}`;
  return (
    <svg
      viewBox="0 0 48 48"
      className={className}
      role="img"
      aria-label="لوگوی رسمی اینستاگرام"
    >
      <defs>
        <radialGradient id={gradId} cx="30%" cy="107%" r="150%">
          <stop offset="0%" stopColor="#FDF497" />
          <stop offset="5%" stopColor="#FDF497" />
          <stop offset="45%" stopColor="#FD5949" />
          <stop offset="60%" stopColor="#D6249F" />
          <stop offset="90%" stopColor="#285AEB" />
        </radialGradient>
      </defs>
      <rect x="4" y="4" width="40" height="40" rx="11" fill={`url(#${gradId})`} />
      <rect
        x="12"
        y="12"
        width="24"
        height="24"
        rx="7"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="2.8"
      />
      <circle
        cx="24"
        cy="24"
        r="5.8"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="2.8"
      />
      <circle cx="31.5" cy="16.5" r="1.7" fill="#FFFFFF" />
    </svg>
  );
}

export function TelegramBrandIcon({ className = 'h-7 w-7' }: { className?: string }) {
  const uid = useId().replace(/:/g, '');
  const gradId = `tg-grad-${uid}`;
  return (
    <svg
      viewBox="0 0 48 48"
      className={className}
      role="img"
      aria-label="لوگوی رسمی تلگرام"
    >
      <defs>
        <linearGradient id={gradId} x1="50%" y1="0%" x2="50%" y2="100%">
          <stop offset="0%" stopColor="#2AABEE" />
          <stop offset="100%" stopColor="#229ED9" />
        </linearGradient>
      </defs>
      <circle cx="24" cy="24" r="21" fill={`url(#${gradId})`} />
      <path
        fill="#FFFFFF"
        d="M34.25 14.95L11.78 23.62c-1.53.61-1.52 1.47-.28 1.85l5.76 1.8 13.34-8.41c.63-.38 1.21-.18.73.25l-10.8 9.75-.4 5.93c.59 0 .85-.27 1.18-.59l2.83-2.75 5.88 4.35c1.08.6 1.86.29 2.13-1l3.85-18.14c.4-1.59-.61-2.31-1.75-1.71z"
      />
    </svg>
  );
}

export function WhatsAppBrandIcon({ className = 'h-7 w-7' }: { className?: string }) {
  const uid = useId().replace(/:/g, '');
  const gradId = `wa-grad-${uid}`;
  return (
    <svg
      viewBox="0 0 48 48"
      className={className}
      role="img"
      aria-label="لوگوی رسمی واتساپ"
    >
      <defs>
        <linearGradient id={gradId} x1="50%" y1="0%" x2="50%" y2="100%">
          <stop offset="0%" stopColor="#5FFC7B" />
          <stop offset="100%" stopColor="#28D146" />
        </linearGradient>
      </defs>
      <circle cx="24" cy="24" r="21" fill={`url(#${gradId})`} />
      <path
        fill="#FFFFFF"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M24 11.2c-7.06 0-12.8 5.71-12.8 12.74 0 2.41.68 4.77 1.96 6.81l-1.99 5.97 6.17-1.94a12.82 12.82 0 006.66 1.89c7.06 0 12.8-5.72 12.8-12.74 0-7.03-5.74-12.73-12.8-12.73zm0 2.58c5.64 0 10.22 4.56 10.22 10.16 0 5.61-4.58 10.17-10.22 10.17-1.93 0-3.82-.54-5.44-1.56l-.39-.25-3.66 1.15 1.18-3.54-.26-.41a10.08 10.08 0 01-1.65-5.57c0-5.6 4.58-10.15 10.22-10.15zm-4.18 4.78c-.26-.57-.53-.58-.78-.59l-.67-.01c-.23 0-.61.09-.93.44-.32.35-1.22 1.19-1.22 2.9 0 1.71 1.25 3.36 1.42 3.59.17.23 2.42 3.86 5.97 5.26 2.95 1.16 3.55.93 4.19.87.64-.06 2.07-.84 2.36-1.66.29-.82.29-1.52.2-1.66-.08-.14-.32-.23-.67-.4-.35-.17-2.06-1.01-2.38-1.13-.32-.12-.55-.17-.78.18-.23.35-.9 1.13-1.1 1.36-.2.23-.4.26-.75.09-.35-.17-1.47-.54-2.8-1.72-1.04-.92-1.74-2.06-1.94-2.41-.2-.35-.02-.54.15-.71.16-.16.35-.41.52-.61.17-.2.23-.35.35-.58.12-.23.06-.43-.03-.61-.09-.17-.76-1.88-1.06-2.55z"
      />
    </svg>
  );
}

export function RubikaBrandIcon({ className = 'h-7 w-7' }: { className?: string }) {
  const uid = useId().replace(/:/g, '');
  const bgId = `rb-bg-${uid}`;
  const petalAId = `rb-pa-${uid}`;
  const petalBId = `rb-pb-${uid}`;
  return (
    <svg
      viewBox="0 0 48 48"
      className={className}
      role="img"
      aria-label="لوگوی رسمی روبیکا"
    >
      <defs>
        <linearGradient id={bgId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#6D28D9" />
          <stop offset="52%" stopColor="#C026D3" />
          <stop offset="100%" stopColor="#F97316" />
        </linearGradient>
        <linearGradient id={petalAId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#FDE68A" />
        </linearGradient>
        <linearGradient id={petalBId} x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#67E8F9" />
          <stop offset="100%" stopColor="#FFFFFF" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="40" height="40" rx="12" fill={`url(#${bgId})`} />
      {/* Official stylized Rubika geometric ribbon prism */}
      <path
        fill="#FFFFFF"
        d="M24 10.5c1.5 0 2.9.8 3.6 2.1l6.4 11c.8 1.3.8 2.9 0 4.2l-6.4 11c-.7 1.3-2.1 2.1-3.6 2.1s-2.9-.8-3.6-2.1l-6.4-11c-.8-1.3-.8-2.9 0-4.2l6.4-11c.7-1.3 2.1-2.1 3.6-2.1z"
        opacity="0.18"
      />
      <path
        fill={`url(#${petalAId})`}
        d="M24 11.8l8.6 5.2v9.9L24 32l-8.6-5.1V17L24 11.8zm0 4.1l-5 3v6l5 3 5-3v-6l-5-3z"
      />
      <path
        fill={`url(#${petalBId})`}
        d="M24 19.5c2.5 0 4.5 2 4.5 4.5s-2 4.5-4.5 4.5-4.5-2-4.5-4.5 2-4.5 4.5-4.5z"
      />
      <path
        fill="#FFFFFF"
        d="M24 27.8l7.5 4.4c-1.8 2.4-4.5 4-7.5 4s-5.7-1.6-7.5-4l7.5-4.4z"
      />
    </svg>
  );
}
