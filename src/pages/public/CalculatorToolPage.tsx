import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Calculator, Delete, History, Trash2 } from 'lucide-react';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { SeoHead } from '../../components/seo/SeoHead';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/FormControls';
import { formatNumberFa, formatToman, toPersianDigits } from '../../lib/formatters';

interface CalcHistoryItem {
  id: string;
  expr: string;
  result: string;
}

const KEYPAD = [
  ['C', '(', ')', '/'],
  ['7', '8', '9', '*'],
  ['4', '5', '6', '-'],
  ['1', '2', '3', '+'],
  ['0', '000', '.', '='],
];

function safeEvaluate(expression: string): number | null {
  const sanitized = expression.replace(/[^0-9+\-*/().\s]/g, '');
  if (!sanitized.trim()) return null;
  try {
    // Evaluate pure arithmetic tokens strictly validated above
    const fn = new Function(`"use strict"; return (${sanitized});`);
    const val = fn();
    return typeof val === 'number' && Number.isFinite(val) ? val : null;
  } catch {
    return null;
  }
}

export function CalculatorToolPage() {
  const [expression, setExpression] = useState('');
  const [resultText, setResultText] = useState('۰');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [history, setHistory] = useState<CalcHistoryItem[]>([]);

  // Quick Price Per Meter Helper
  const [totalPrice, setTotalPrice] = useState('');
  const [areaMeters, setAreaMeters] = useState('');

  const perMeterValue =
    Number(totalPrice) > 0 && Number(areaMeters) > 0
      ? Math.round(Number(totalPrice) / Number(areaMeters))
      : 0;

  const handleKeyPress = (key: string) => {
    setErrorMsg(null);
    if (key === 'C') {
      setExpression('');
      setResultText('۰');
      return;
    }
    if (key === '=') {
      const val = safeEvaluate(expression);
      if (val === null) {
        setErrorMsg('عبارت وارد شده نامعتبر است.');
        return;
      }
      const formatted = formatNumberFa(val);
      setResultText(formatted);
      setHistory((prev) => [
        { id: `h-${Date.now()}`, expr: expression, result: formatted },
        ...prev.slice(0, 9),
      ]);
      return;
    }
    setExpression((prev) => `${prev}${key}`);
  };

  return (
    <PublicLayout>
      <SeoHead
        title="ماشین حساب معاملات | ابزارهای کاشانه"
        description="ماشین حساب آنلاین با سابقه محاسبات و تبدیل سریع قیمت متری ملک."
        canonicalPath="/tools/calculator"
      />

      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link
              to="/tools"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C59B27] hover:underline"
            >
              <ArrowRight className="h-3.5 w-3.5" />
              بازگشت به ابزارها
            </Link>
            <h1 className="mt-2 flex items-center gap-2 text-2xl font-extrabold text-[#0B1F3A] dark:text-white">
              <Calculator className="h-6 w-6 text-[#C59B27]" />
              ماشین حساب معاملات
            </h1>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Interactive Calculator */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-7 dark:border-slate-800 dark:bg-[#0B172A]">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#060F1D]">
              <input
                type="text"
                dir="ltr"
                aria-label="عبارت محاسبه"
                value={expression}
                onChange={(e) => {
                  setErrorMsg(null);
                  setExpression(e.target.value.replace(/[^0-9+\-*/().\s]/g, ''));
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleKeyPress('=');
                  }
                }}
                placeholder="0"
                className="w-full bg-transparent text-left font-mono text-lg font-semibold text-slate-700 focus:outline-none dark:text-slate-300"
              />
              <div className="mt-2 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setExpression((p) => p.slice(0, -1))}
                  aria-label="پاک کردن آخرین رقم"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-800 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Delete className="h-4 w-4" />
                </button>
                <p className="text-2xl font-extrabold text-[#0B1F3A] tabular-nums dark:text-[#D4AF37]">
                  {resultText}
                </p>
              </div>
              {errorMsg && <p className="mt-2 text-xs text-rose-600">{errorMsg}</p>}
            </div>

            <div className="mt-4 grid grid-cols-4 gap-2.5" dir="ltr">
              {KEYPAD.flat().map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleKeyPress(key)}
                  className={`h-12 rounded-xl font-bold transition-colors cursor-pointer ${
                    key === '.' ? 'text-xs sm:text-sm' : 'font-mono text-base'
                  } ${
                    key === '='
                      ? 'bg-[#C59B27] text-[#060F1D] hover:bg-[#B4881E]'
                      : key === 'C'
                      ? 'bg-rose-100 text-rose-700 hover:bg-rose-200 dark:bg-rose-950/50 dark:text-rose-300'
                      : ['+', '-', '*', '/'].includes(key)
                      ? 'bg-[#0B1F3A] text-white hover:bg-[#13294B]'
                      : 'border border-slate-200 bg-slate-50 text-slate-900 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#060F1D] dark:text-white dark:hover:bg-[#11223D]'
                  }`}
                >
                  {key === '.' ? 'ممیز' : toPersianDigits(key)}
                </button>
              ))}
            </div>
          </div>

          {/* Right Column: Price/m2 helper + History */}
          <div className="space-y-6 lg:col-span-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4 dark:border-slate-800 dark:bg-[#0B172A]">
              <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                محاسبه سریع قیمت هر متر مربع
              </h2>
              <Input
                label="مبلغ کل (تومان)"
                type="number"
                dir="ltr"
                placeholder="مثال: 8500000000"
                value={totalPrice}
                onChange={(e) => setTotalPrice(e.target.value)}
              />
              <Input
                label="متراژ (متر مربع)"
                type="number"
                dir="ltr"
                placeholder="مثال: 135"
                value={areaMeters}
                onChange={(e) => setAreaMeters(e.target.value)}
              />
              <div className="rounded-xl bg-[#0B1F3A]/5 p-4 dark:bg-[#060F1D]">
                <p className="text-xs text-slate-500 dark:text-slate-400">قیمت هر متر مربع</p>
                <p className="mt-1 text-lg font-extrabold text-[#0B1F3A] tabular-nums dark:text-[#D4AF37]">
                  {perMeterValue > 0 ? formatToman(perMeterValue) : '—'}
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B172A]">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-bold text-[#0B1F3A] dark:text-white">
                  <History className="h-4 w-4 text-[#C59B27]" />
                  تاریخچه محاسبات
                </h2>
                {history.length > 0 && (
                  <Button size="sm" variant="ghost" onClick={() => setHistory([])}>
                    <Trash2 className="h-3.5 w-3.5" />
                    پاک کردن
                  </Button>
                )}
              </div>

              {history.length === 0 ? (
                <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
                  هنوز محاسبه ای ثبت نشده است.
                </p>
              ) : (
                <div className="mt-4 space-y-2 max-h-56 overflow-y-auto">
                  {history.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-[#060F1D]"
                    >
                      <span dir="ltr" className="font-mono text-slate-500">
                        {item.expr}
                      </span>
                      <span className="font-bold text-[#0B1F3A] tabular-nums dark:text-[#D4AF37]">
                        = {item.result}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}
