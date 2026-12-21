import React from 'react';
import { MessageCircle } from 'lucide-react';
import type { Language, RestaurantSettings } from '../types';
import { buildWhatsAppGreetingUrl } from '../lib/i18n';

interface FloatingActionsProps {
  lang: Language;
  settings: RestaurantSettings;
  hasMobileCartBar?: boolean;
}

export const FloatingActions: React.FC<FloatingActionsProps> = ({
  lang,
  settings,
  hasMobileCartBar = false,
}) => {
  const waUrl = buildWhatsAppGreetingUrl(lang, settings);

  return (
    <div
      className={`fixed end-3.5 sm:end-4 z-30 flex flex-col items-center gap-2.5 pb-[env(safe-area-inset-bottom)] transition-all duration-200 ${
        hasMobileCartBar ? 'bottom-[78px] md:bottom-5' : 'bottom-4 sm:bottom-5'
      }`}
    >
      <a
        href={waUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="WhatsApp"
        title="WhatsApp"
        className="flex h-12 w-12 items-center justify-center rounded-full bg-[#25D366] text-[#071A0E] shadow-xl hover:bg-[#20bd5a] active:scale-95 transition-all"
      >
        <MessageCircle className="h-5 w-5" />
      </a>
    </div>
  );
};
