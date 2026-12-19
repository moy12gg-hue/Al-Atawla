import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { ORIGINAL_MENU_POSTERS } from '../data/seedMenu';
import type { Language } from '../types';
import { strings } from '../lib/i18n';

interface PrintedMenuModalProps {
  isOpen: boolean;
  lang: Language;
  onClose: () => void;
}

export const PrintedMenuModal: React.FC<PrintedMenuModalProps> = ({ isOpen, lang, onClose }) => {
  const [activeIdx, setActiveIdx] = useState(0);
  const t = strings[lang];

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-md p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.2 }}
            className="flex max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border gold-border bg-[#121212]"
          >
            <div className="flex items-center justify-between gap-4 border-b border-white/10 px-4 sm:px-6 py-3.5">
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                {ORIGINAL_MENU_POSTERS.map((poster, i) => (
                  <button
                    key={poster.src}
                    type="button"
                    onClick={() => setActiveIdx(i)}
                    className={`rounded-lg px-3 py-1.5 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer min-h-[38px] ${
                      i === activeIdx
                        ? 'gold-gradient-bg text-[#0A0A0A] font-bold'
                        : 'bg-[#1B1915] text-[#F5F2EA]/75 hover:text-[#F2D675]'
                    }`}
                  >
                    {lang === 'ar' ? poster.labelAr : poster.labelEn}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={t.close}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#F5F2EA]/75 hover:bg-white/5 hover:text-[#F2D675] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-auto bg-[#0A0A0A] p-3 sm:p-5 flex items-center justify-center">
              <img
                src={ORIGINAL_MENU_POSTERS[activeIdx].src}
                alt={lang === 'ar' ? ORIGINAL_MENU_POSTERS[activeIdx].labelAr : ORIGINAL_MENU_POSTERS[activeIdx].labelEn}
                className="max-h-[76dvh] w-auto rounded-xl object-contain"
              />
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
