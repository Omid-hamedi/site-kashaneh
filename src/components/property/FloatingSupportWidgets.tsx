import React from 'react';
import { Link } from 'react-router-dom';
import { GitCompareArrows, PhoneCall } from 'lucide-react';
import { useCompare } from '../../contexts/CompareContext';
import { formatNumberFa } from '../../lib/formatters';

export function FloatingSupportWidgets() {
  const { compareIds } = useCompare();

  return (
    <div className="no-print fixed bottom-5 left-5 z-40 flex flex-col items-start gap-2.5">
      {compareIds.length > 0 && (
        <Link
          to="/compare"
          className="inline-flex h-11 items-center gap-2 rounded-2xl border border-[#C59B27]/50 bg-[#0B1F3A] px-4 text-xs font-semibold text-white shadow-lg transition-transform hover:-translate-y-0.5 dark:bg-[#11223D]"
        >
          <GitCompareArrows className="h-4 w-4 text-[#D4AF37]" />
          <span>مقایسه ({formatNumberFa(compareIds.length)})</span>
        </Link>
      )}

      <Link
        to="/contact"
        aria-label="تماس با املاک کاشانه"
        className="inline-flex h-12 items-center gap-2 rounded-2xl bg-[#C59B27] px-4 text-xs font-bold text-[#060F1D] shadow-xl transition-transform hover:-translate-y-0.5 hover:bg-[#D4AF37]"
      >
        <PhoneCall className="h-4 w-4" />
        <span>تماس با کاشانه</span>
      </Link>
    </div>
  );
}
