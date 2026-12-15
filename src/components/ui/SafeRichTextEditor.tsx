import React, { useRef, useState } from 'react';
import {
  Bold,
  Eye,
  Heading2,
  Heading3,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  Quote,
  Underline,
} from 'lucide-react';
import { SafeFormattedContent } from './SafeFormattedContent';

interface SafeRichTextEditorProps {
  value: string;
  onChange: (nextValue: string) => void;
  placeholder?: string;
  rows?: number;
  label?: string;
  helperText?: string;
}

export function SafeRichTextEditor({
  value,
  onChange,
  placeholder = 'متن خود را بنویسید...',
  rows = 6,
  label,
  helperText,
}: SafeRichTextEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [previewMode, setPreviewMode] = useState(false);
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [linkLabel, setLinkLabel] = useState('');
  const [linkUrl, setLinkUrl] = useState('https://');
  const [linkError, setLinkError] = useState('');

  const wrapSelection = (before: string, after: string, defaultText: string) => {
    const el = textareaRef.current;
    if (!el) {
      onChange(`${value}${before}${defaultText}${after}`);
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const selected = value.slice(start, end) || defaultText;
    const updated = `${value.slice(0, start)}${before}${selected}${after}${value.slice(end)}`;
    onChange(updated);
    window.requestAnimationFrame(() => {
      el.focus();
      const cursorEnd = start + before.length + selected.length;
      el.setSelectionRange(start + before.length, cursorEnd);
    });
  };

  const insertList = (ordered: boolean) => {
    const tag = ordered ? 'ol' : 'ul';
    const el = textareaRef.current;
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    const selected = value.slice(start, end).trim();
    const lines = selected
      ? selected
          .split(/\n+/)
          .map((l) => l.trim())
          .filter(Boolean)
      : ['مورد اول', 'مورد دوم'];
    const block = `<${tag}>\n${lines.map((l) => `  <li>${l}</li>`).join('\n')}\n</${tag}>`;
    const updated = `${value.slice(0, start)}${block}${value.slice(end)}`;
    onChange(updated);
  };

  const handleInsertLink = () => {
    const trimmedUrl = linkUrl.trim();
    if (!/^https?:\/\/[^\s]+$/i.test(trimmedUrl) && !trimmedUrl.startsWith('/')) {
      setLinkError('آدرس لینک باید با https:// یا http:// یا / شروع شود.');
      return;
    }
    const text = linkLabel.trim() || trimmedUrl;
    const snippet = `<a href="${trimmedUrl.replace(/"/g, '')}">${text}</a>`;
    onChange(value ? `${value} ${snippet}` : snippet);
    setLinkError('');
    setLinkLabel('');
    setLinkUrl('https://');
    setLinkModalOpen(false);
  };

  return (
    <div className="space-y-2">
      {label ? (
        <div className="flex items-center justify-between gap-2">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            {label}
          </label>
          <button
            type="button"
            onClick={() => setPreviewMode((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-[#0B1F3A] transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Eye className="h-3.5 w-3.5" />
            {previewMode ? 'بازگشت به ویرایشگر' : 'پیش نمایش ایمن'}
          </button>
        </div>
      ) : null}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
        {!previewMode && (
          <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 bg-slate-50/90 px-2.5 py-2 dark:border-slate-800 dark:bg-slate-950/60">
            <button
              type="button"
              title="عنوان فرعی (H2)"
              onClick={() => wrapSelection('<h2>', '</h2>', 'عنوان بخش')}
              className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium text-slate-700 hover:bg-white hover:shadow-xs dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Heading2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title="زیرعنوان (H3)"
              onClick={() => wrapSelection('<h3>', '</h3>', 'زیرعنوان')}
              className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium text-slate-700 hover:bg-white hover:shadow-xs dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Heading3 className="h-3.5 w-3.5" />
            </button>
            <span className="mx-1 h-4 w-px bg-slate-200 dark:bg-slate-700" />
            <button
              type="button"
              title="متن ضخیم"
              onClick={() => wrapSelection('<strong>', '</strong>', 'متن مهم')}
              className="inline-flex h-8 items-center rounded-lg px-2 text-xs text-slate-700 hover:bg-white dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Bold className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title="متن کج"
              onClick={() => wrapSelection('<em>', '</em>', 'متن تاکیدی')}
              className="inline-flex h-8 items-center rounded-lg px-2 text-xs text-slate-700 hover:bg-white dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Italic className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title="زیرخط"
              onClick={() => wrapSelection('<u>', '</u>', 'متن زیرخط دار')}
              className="inline-flex h-8 items-center rounded-lg px-2 text-xs text-slate-700 hover:bg-white dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Underline className="h-3.5 w-3.5" />
            </button>
            <span className="mx-1 h-4 w-px bg-slate-200 dark:bg-slate-700" />
            <button
              type="button"
              title="فهرست بولت دار"
              onClick={() => insertList(false)}
              className="inline-flex h-8 items-center rounded-lg px-2 text-xs text-slate-700 hover:bg-white dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <List className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title="فهرست عددی"
              onClick={() => insertList(true)}
              className="inline-flex h-8 items-center rounded-lg px-2 text-xs text-slate-700 hover:bg-white dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ListOrdered className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title="نقل قول"
              onClick={() => wrapSelection('<blockquote>', '</blockquote>', 'نکته مهم حقوقی')}
              className="inline-flex h-8 items-center rounded-lg px-2 text-xs text-slate-700 hover:bg-white dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Quote className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title="افزودن لینک ایمن"
              onClick={() => {
                setLinkError('');
                setLinkModalOpen((v) => !v);
              }}
              className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs text-slate-700 hover:bg-white dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <LinkIcon className="h-3.5 w-3.5" />
              <span>لینک</span>
            </button>
          </div>
        )}

        {linkModalOpen && !previewMode && (
          <div className="border-b border-slate-200 bg-amber-50/40 p-3 dark:border-slate-800 dark:bg-slate-800/40">
            <div className="grid gap-2 sm:grid-cols-3">
              <input
                type="text"
                value={linkLabel}
                onChange={(e) => setLinkLabel(e.target.value)}
                placeholder="عنوان لینک (مثلا راهنمای ثبت آگهی)"
                className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                dir="ltr"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://example.com"
                className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleInsertLink}
                  className="h-9 rounded-lg bg-[#0B1F3A] px-3 text-xs font-semibold text-white hover:bg-[#13325A]"
                >
                  درج لینک
                </button>
                <button
                  type="button"
                  onClick={() => setLinkModalOpen(false)}
                  className="h-9 rounded-lg border border-slate-200 px-2.5 text-xs text-slate-600 dark:border-slate-700 dark:text-slate-300"
                >
                  انصراف
                </button>
              </div>
            </div>
            {linkError && <p className="mt-1.5 text-[11px] font-medium text-rose-600">{linkError}</p>}
          </div>
        )}

        {previewMode ? (
          <div className="min-h-[140px] p-4">
            {value.trim() ? (
              <SafeFormattedContent content={value} />
            ) : (
              <p className="text-xs text-slate-400">متنی برای پیش نمایش وارد نشده است.</p>
            )}
          </div>
        ) : (
          <textarea
            ref={textareaRef}
            rows={rows}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            className="w-full resize-y bg-transparent p-3 text-sm leading-7 text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
          />
        )}
      </div>

      {helperText ? (
        <p className="text-[11px] text-slate-500 dark:text-slate-400">{helperText}</p>
      ) : null}
    </div>
  );
}
