import React from 'react';
import { cn } from '../../lib/utils';

const BLOCKED_TAGS = new Set(['script', 'style', 'iframe', 'object', 'embed', 'svg', 'form', 'input', 'button', 'meta', 'link']);

function sanitizeSafeLink(rawHref: string | null): string | null {
  if (!rawHref) return null;
  const trimmed = rawHref.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function renderNode(node: Node, key: string): React.ReactNode {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }
  const el = node as Element;
  const tag = el.tagName.toLowerCase();
  if (BLOCKED_TAGS.has(tag)) {
    return null;
  }

  const children = Array.from(el.childNodes).map((child, idx) =>
    renderNode(child, `${key}-${idx}`)
  );

  switch (tag) {
    case 'br':
      return <br key={key} />;
    case 'p':
      return (
        <p key={key} className="my-2 leading-7">
          {children}
        </p>
      );
    case 'h2':
      return (
        <h2 key={key} className="mt-4 mb-2 text-base font-bold text-slate-900 dark:text-white">
          {children}
        </h2>
      );
    case 'h3':
      return (
        <h3 key={key} className="mt-3 mb-1.5 text-sm font-bold text-slate-800 dark:text-slate-100">
          {children}
        </h3>
      );
    case 'strong':
    case 'b':
      return (
        <strong key={key} className="font-bold text-slate-900 dark:text-white">
          {children}
        </strong>
      );
    case 'em':
    case 'i':
      return (
        <em key={key} className="italic">
          {children}
        </em>
      );
    case 'u':
      return (
        <u key={key} className="underline underline-offset-4">
          {children}
        </u>
      );
    case 'ul':
      return (
        <ul key={key} className="my-2 list-disc space-y-1 pr-5">
          {children}
        </ul>
      );
    case 'ol':
      return (
        <ol key={key} className="my-2 list-decimal space-y-1 pr-5">
          {children}
        </ol>
      );
    case 'li':
      return <li key={key}>{children}</li>;
    case 'blockquote':
      return (
        <blockquote
          key={key}
          className="my-3 rounded-xl border-r-4 border-[#C59B27] bg-amber-50/50 px-4 py-2.5 text-slate-700 dark:bg-slate-800/60 dark:text-slate-200"
        >
          {children}
        </blockquote>
      );
    case 'a': {
      const safeHref = sanitizeSafeLink(el.getAttribute('href'));
      if (!safeHref) return <span key={key}>{children}</span>;
      const isExternal = safeHref.startsWith('http://') || safeHref.startsWith('https://');
      return (
        <a
          key={key}
          href={safeHref}
          target={isExternal ? '_blank' : undefined}
          rel={isExternal ? 'noopener noreferrer' : undefined}
          className="font-semibold text-[#0B1F3A] underline decoration-[#C59B27] underline-offset-4 hover:text-[#C59B27] dark:text-[#E2C265]"
        >
          {children}
        </a>
      );
    }
    case 'div':
    case 'span':
    case 'section':
    case 'article':
      return <React.Fragment key={key}>{children}</React.Fragment>;
    default:
      return <React.Fragment key={key}>{children}</React.Fragment>;
  }
}

export function stripHtmlToPlainText(content: string): string {
  if (!content) return '';
  if (typeof DOMParser === 'undefined') {
    return content.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
  const doc = new DOMParser().parseFromString(content, 'text/html');
  return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
}

export function SafeFormattedContent({
  content,
  className,
}: {
  content: string;
  className?: string;
}) {
  const raw = (content || '').trim();
  if (!raw) return null;

  const looksLikeHtml = /<[a-zA-Z][\s\S]*?>/.test(raw);
  if (!looksLikeHtml || typeof DOMParser === 'undefined') {
    const paragraphs = raw.split(/\n{2,}/).filter((p) => p.trim());
    return (
      <div className={cn('space-y-2.5 text-sm leading-7 text-slate-700 dark:text-slate-300', className)}>
        {paragraphs.map((para, idx) => (
          <p key={idx} className="whitespace-pre-line">
            {para.trim()}
          </p>
        ))}
      </div>
    );
  }

  const parsed = new DOMParser().parseFromString(raw, 'text/html');
  const rendered = Array.from(parsed.body.childNodes).map((child, idx) =>
    renderNode(child, `node-${idx}`)
  );

  return (
    <div className={cn('text-sm leading-7 text-slate-700 dark:text-slate-300', className)}>
      {rendered}
    </div>
  );
}
