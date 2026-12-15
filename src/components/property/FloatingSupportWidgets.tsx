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
    <div className="no-print fixed bottom-[4.5rem] left-3 z-40 flex flex-col items-start gap-2.5 md:bottom-5 md:left-5">
      {showCompare && (
        <Link
          to="/compare"
          className={`inline-flex h-11 items-center gap-2 rounded-2xl border border-[#C59B27]/50 bg-[#0B1F3A] px-4 text-xs font-semibold text-white shadow-lg transition-transform hover:-translate-y-0.5 dark:bg-[#11223D] ${getResponsiveVisibilityClass(
            'widget_floating_compare'
          )}`}
        >
          <GitCompareArrows className="h-4 w-4 text-[#D4AF37]" />
          <span>مقایسه ({formatNumberFa(compareIds.length)})</span>
        </Link>
      )}

      {showContact && (
        <Link
          to="/contact"
          aria-label="تماس با املاک کاشانه"
          className={`inline-flex h-12 items-center gap-2 rounded-2xl bg-[#C59B27] px-4 text-xs font-bold text-[#060F1D] shadow-xl transition-transform hover:-translate-y-0.5 hover:bg-[#D4AF37] ${getResponsiveVisibilityClass(
            'widget_floating_contact'
          )}`}
        >
          <PhoneCall className="h-4 w-4" />
          <span>تماس با کاشانه</span>
        </Link>
      )}
    </div>
  );
}
