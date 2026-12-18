import React from 'react';
import { Link } from 'react-router-dom';
import { GitCompareArrows, PhoneCall } from 'lucide-react';
import { useCompare } from '../../contexts/CompareContext';
import { useSiteExperience } from '../../contexts/SiteExperienceContext';
import { formatNumberFa } from '../../lib/formatters';

export function FloatingSupportWidgets() {
  const { compareIds } = useCompare();
  const { isVisibleAnyDevice, getResponsiveVisibilityClass } = useSiteExperience();

  const showCompare = compareIds.length > 0 && isVisibleAnyDevice('widget_floating_compare');
  const showContact = isVisibleAnyDevice('widget_floating_contact');

  if (!showCompare && !showContact) return null;

  return (
    <div className="no-print fixed bottom-[4.75rem] left-3 z-40 flex flex-col items-start gap-2 md:bottom-5 md:left-5 md:gap-2.5">
      {showCompare && (
        <Link
          to="/compare"
          className={`inline-flex h-9 items-center gap-1.5 rounded-full border border-[#C59B27]/50 bg-[#0B1F3A] px-3 text-[11px] font-semibold text-white shadow-lg transition-transform hover:-translate-y-0.5 md:h-11 md:gap-2 md:rounded-2xl md:px-4 md:text-xs dark:bg-[#11223D] ${getResponsiveVisibilityClass(
            'widget_floating_compare'
          )}`}
        >
          <GitCompareArrows className="h-3.5 w-3.5 text-[#D4AF37] md:h-4 md:w-4" />
          <span>مقایسه ({formatNumberFa(compareIds.length)})</span>
        </Link>
      )}

      {showContact && (
        <Link
          to="/contact"
          aria-label="تماس با املاک کاشانه"
          className={`inline-flex h-9 items-center gap-1.5 rounded-full bg-[#C59B27] px-3 text-[11px] font-bold text-[#060F1D] shadow-xl transition-transform hover:-translate-y-0.5 hover:bg-[#D4AF37] md:h-12 md:gap-2 md:rounded-2xl md:px-4 md:text-xs ${getResponsiveVisibilityClass(
            'widget_floating_contact'
          )}`}
        >
          <PhoneCall className="h-3.5 w-3.5 md:h-4 md:w-4" />
          <span className="md:hidden">تماس</span>
          <span className="hidden md:inline">تماس با کاشانه</span>
        </Link>
      )}
    </div>
  );
}
