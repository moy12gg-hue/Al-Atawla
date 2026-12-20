import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bot, MessageCircle, ShoppingBag } from 'lucide-react';
import type { Language, RestaurantSettings } from '../types';
import { buildWhatsAppGreetingUrl, formatCurrency, strings } from '../lib/i18n';

interface FloatingActionsProps {
  lang: Language;
  settings: RestaurantSettings;
  cartCount: number;
  cartSubtotal: number;
  chatOpen: boolean;
  onOpenCart: () => void;
  onOpenChat: () => void;
}

export const FloatingActions: React.FC<FloatingActionsProps> = ({
  lang,
  settings,
  cartCount,
  cartSubtotal,
  chatOpen,
  onOpenCart,
  onOpenChat,
}) => {
  const t = strings[lang];
  const waUrl = buildWhatsAppGreetingUrl(lang, settings);

  return (
    <>
      <AnimatePresence>
        {cartCount > 0 && !chatOpen && (
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="fixed bottom-4 inset-x-4 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:w-full sm:max-w-md z-30 pb-[env(safe-area-inset-bottom)]"
          >
            <button
              type="button"
              onClick={onOpenCart}
              className="flex w-full items-center justify-between gap-3 rounded-2xl gold-gradient-bg px-4 py-3 text-[#0A0A0A] shadow-2xl gold-glow cursor-pointer hover:brightness-105 active:scale-[0.99] transition-all min-h-[52px]"
            >
              <span className="inline-flex items-center gap-2.5 text-sm font-bold">
                <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-lg bg-[#0A0A0A] px-1.5 text-xs font-bold text-[#F2D675] tabular-nums">
                  {cartCount}
                </span>
                <ShoppingBag className="h-4 w-4" />
                <span>{t.viewCart}</span>
              </span>
              <span className="text-sm font-extrabold tabular-nums">
                {formatCurrency(cartSubtotal, lang, settings)}
              </span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {!chatOpen && (
        <div
          className={`fixed end-3.5 sm:end-4 z-30 flex flex-col gap-2.5 pb-[env(safe-area-inset-bottom)] transition-all ${
            cartCount > 0 ? 'bottom-20 sm:bottom-6' : 'bottom-4 sm:bottom-5'
          }`}
        >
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
      )}
    </>
  );
};
