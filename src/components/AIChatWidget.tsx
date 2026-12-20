import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bot, Send, X } from 'lucide-react';
import type { Category, ChatMessage, Language, MenuItem, RestaurantSettings } from '../types';
import { strings } from '../lib/i18n';

interface AIChatWidgetProps {
  isOpen: boolean;
  lang: Language;
  categories: Category[];
  items: MenuItem[];
  settings: RestaurantSettings;
  onClose: () => void;
}

const STARTER_PROMPTS = {
  ar: ['إيه أسعار المشويات؟', 'أرخص ساندوتش سوري إيه؟', 'عندكم عروض عائلية؟', 'رسوم التوصيل كام؟'],
  en: ['What are the grill prices?', 'Cheapest Syrian wrap?', 'Any family offers?', 'Delivery fee?'],
};

export const AIChatWidget: React.FC<AIChatWidgetProps> = ({
  isOpen,
  lang,
  categories,
  items,
  settings,
  onClose,
}) => {
  const t = strings[lang];
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: 'welcome',
      role: 'assistant',
      text: strings[lang].chatWelcome,
      timestamp: new Date().toISOString(),
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [mobileViewport, setMobileViewport] = useState<{ height: number; offsetTop: number } | null>(
    null
  );
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMessages((prev) =>
      prev.length === 1 && prev[0].id === 'welcome'
        ? [{ ...prev[0], text: strings[lang].chatWelcome }]
        : prev
    );
  }, [lang]);

  useEffect(() => {
    if (!isOpen) {
      setMobileViewport(null);
      return;
    }

    const isMobile = () => window.innerWidth < 640;
    const prevOverflow = document.body.style.overflow;
    if (isMobile()) {
      document.body.style.overflow = 'hidden';
    }

    const updateViewport = () => {
      if (!isMobile()) {
        setMobileViewport(null);
        return;
      }
      const vv = window.visualViewport;
      if (vv) {
        setMobileViewport({ height: Math.round(vv.height), offsetTop: Math.round(vv.offsetTop) });
      } else {
        setMobileViewport({ height: window.innerHeight, offsetTop: 0 });
      }
    };

    updateViewport();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', updateViewport);
    vv?.addEventListener('scroll', updateViewport);
    window.addEventListener('resize', updateViewport);

    return () => {
      document.body.style.overflow = prevOverflow;
      vv?.removeEventListener('resize', updateViewport);
      vv?.removeEventListener('scroll', updateViewport);
      window.removeEventListener('resize', updateViewport);
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, loading, isOpen]);

  const sendMessage = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || loading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text,
      timestamp: new Date().toISOString(),
    };
    const nextHistory = [...messages.filter((m) => m.id !== 'welcome' && !m.isError), userMsg];
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const catMap = new Map(categories.map((c) => [c.id, c]));
      const menuPayload = items.map((item) => {
        const cat = catMap.get(item.categoryId);
        return {
          nameAr: item.nameAr,
          nameEn: item.nameEn,
          categoryAr: cat?.nameAr ?? '',
          categoryEn: cat?.nameEn ?? '',
          price: item.price,
          variants: item.variants,
          available: item.available,
        };
      });

      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          language: lang,
          history: nextHistory.slice(-6).map((m) => ({ role: m.role, text: m.text })),
          menuItems: menuPayload,
          settings: {
            nameAr: settings.nameAr,
            nameEn: settings.nameEn,
            taglineAr: settings.taglineAr,
            hoursAr: settings.hoursAr,
            hoursEn: settings.hoursEn,
            addressAr: settings.addressAr,
            addressEn: settings.addressEn,
            phone: settings.phone,
            secondaryPhone: settings.secondaryPhone,
            deliveryFee: settings.deliveryFee,
          },
        }),
      });

      const data = await response.json();
      if (!response.ok || !data?.reply) {
        throw new Error(data?.message || t.chatError);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: String(data.reply),
          timestamp: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: err instanceof Error ? err.message : t.chatError,
          timestamp: new Date().toISOString(),
          isError: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-end sm:p-5 pointer-events-none"
          role="dialog"
          aria-modal="true"
          aria-label={t.chatTitle}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="sm:hidden pointer-events-auto absolute inset-0 bg-black/75"
          />

          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.98 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            style={
              mobileViewport
                ? {
                    height: `${mobileViewport.height}px`,
                    top: `${mobileViewport.offsetTop}px`,
                  }
                : undefined
            }
            className="pointer-events-auto fixed inset-x-0 top-0 sm:static sm:inset-auto z-10 flex h-dvh sm:h-[540px] w-full sm:w-[390px] flex-col overflow-hidden rounded-none sm:rounded-2xl border-0 sm:border gold-border bg-[#11110F] text-[#F5F2EA] shadow-2xl"
          >
            <div className="shrink-0 flex items-center justify-between gap-3 border-b border-[#D4AF37]/20 bg-[#151411] px-4 pt-[max(0.875rem,env(safe-area-inset-top))] pb-3.5 sm:py-3.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl gold-gradient-bg text-[#0A0A0A]">
                  <Bot className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-[#F2D675] truncate">{t.chatTitle}</h2>
                  <p className="text-[11px] text-[#F5F2EA]/60 truncate">{t.chatSubtitle}</p>
                </div>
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

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 space-y-3">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words ${
                      msg.role === 'user'
                        ? 'gold-gradient-bg text-[#0A0A0A] font-medium rounded-ee-sm'
                        : msg.isError
                        ? 'border border-red-400/30 bg-[#1F1111] text-red-200 rounded-es-sm'
                        : 'border border-white/10 bg-[#191815] text-[#F5F2EA]/90 rounded-es-sm'
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              ))}

              {loading && (
                <div className="flex justify-start">
                  <div className="inline-flex items-center gap-1.5 rounded-2xl border border-white/10 bg-[#191815] px-4 py-3 text-xs text-[#F2D675]/80">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#D4AF37] animate-bounce" />
                    <span className="h-1.5 w-1.5 rounded-full bg-[#D4AF37] animate-bounce [animation-delay:120ms]" />
                    <span className="h-1.5 w-1.5 rounded-full bg-[#D4AF37] animate-bounce [animation-delay:240ms]" />
                  </div>
                </div>
              )}

              {messages.length === 1 && !loading && (
                <div className="flex flex-wrap gap-1.5 pt-2">
                  {STARTER_PROMPTS[lang].map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void sendMessage(prompt)}
                      className="rounded-lg border gold-border bg-[#171612] px-2.5 py-1.5 text-xs text-[#F2D675] hover:bg-[#D4AF37]/15 transition-colors cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              )}

              <div ref={bottomRef} />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage(input);
              }}
              className="shrink-0 border-t border-white/10 bg-[#131210] px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex items-center gap-2"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={t.chatPlaceholder}
                disabled={loading}
                maxLength={600}
                className="flex-1 min-w-0 rounded-xl border border-white/10 bg-[#1B1A17] px-3.5 py-2.5 text-base sm:text-sm text-[#F5F2EA] placeholder:text-[#F5F2EA]/40 focus:border-[#D4AF37]/60 focus:outline-none min-h-[44px]"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                aria-label={t.chatSend}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl gold-gradient-bg text-[#0A0A0A] disabled:opacity-40 cursor-pointer transition-opacity"
              >
                <Send className={`h-4 w-4 ${lang === 'ar' ? '-scale-x-100' : ''}`} />
              </button>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
