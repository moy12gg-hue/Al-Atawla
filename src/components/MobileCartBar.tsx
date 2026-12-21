import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ShoppingBag } from 'lucide-react';
import type { Language, RestaurantSettings } from '../types';
import { formatCurrency, strings } from '../lib/i18n';

interface MobileCartBarProps {
  itemCount: number;
  subtotal: number;
  lang: Language;
  settings: RestaurantSettings;
  onOpenCart: () => void;
}

export const MobileCartBar: React.FC<MobileCartBarProps> = ({
  itemCount,
  subtotal,
  lang,
  settings,
  onOpenCart,
}) => {
  const t = strings[lang];

  return (
    <AnimatePresence>
      {itemCount > 0 && (
        <motion.div
          key="mobile-cart-bar"
          initial={{ y: 80, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 80, opacity: 0 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-x-0 bottom-0 z-30 md:hidden px-3.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 pointer-events-none"
        >
          <button
            type="button"
            onClick={onOpenCart}
            className="pointer-events-auto flex w-full items-center justify-between gap-3 rounded-2xl gold-gradient-bg px-4 py-3 text-[#0A0A0A] shadow-[0_14px_32px_-8px_rgba(212,175,55,0.45)] active:scale-[0.985] transition-transform cursor-pointer min-h-[52px]"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <ShoppingBag className="h-5 w-5 shrink-0 stroke-[2.25]" />
              <span className="text-sm font-bold whitespace-nowrap">{t.mobileCartView}</span>
              <span className="text-xs font-semibold opacity-75 tabular-nums whitespace-nowrap">
                · {itemCount}
              </span>
            </div>
            <span className="text-sm font-extrabold tabular-nums whitespace-nowrap">
              {formatCurrency(subtotal, lang, settings)}
            </span>
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
