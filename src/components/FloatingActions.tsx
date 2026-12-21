import React from 'react';
import { Bot, MessageCircle } from 'lucide-react';
import type { Language, RestaurantSettings } from '../types';
import { buildWhatsAppGreetingUrl, strings } from '../lib/i18n';

interface FloatingActionsProps {
  lang: Language;
  settings: RestaurantSettings;
  chatOpen: boolean;
  onOpenChat: () => void;
}

export const FloatingActions: React.FC<FloatingActionsProps> = ({
  lang,
  settings,
  chatOpen,
  onOpenChat,
}) => {
  const t = strings[lang];
  const waUrl = buildWhatsAppGreetingUrl(lang, settings);

  if (chatOpen) return null;

  return (
    <div className="fixed bottom-4 sm:bottom-5 end-3.5 sm:end-4 z-30 flex flex-col items-center gap-2.5 pb-[env(safe-area-inset-bottom)]">
      <button
        type="button"
        onClick={onOpenChat}
        aria-label={t.chatTitle}
        title={t.chatTitle}
        className="flex h-12 w-12 items-center justify-center rounded-full border gold-border-strong bg-[#141310] text-[#F2D675] shadow-xl hover:bg-[#1E1B14] active:scale-95 transition-all cursor-pointer"
      >
        <Bot className="h-5 w-5" />
      </button>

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
