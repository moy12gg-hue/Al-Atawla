import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Sliding-window rate limiter per IP (20 messages / 10 min)
const rateBuckets = new Map<string, number[]>();
const RATE_LIMIT = 20;
const RATE_WINDOW_MS = 10 * 60 * 1000;

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const recent = (rateBuckets.get(ip) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (recent.length >= RATE_LIMIT) {
    rateBuckets.set(ip, recent);
    return false;
  }
  recent.push(now);
  rateBuckets.set(ip, recent);
  return true;
}

const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

interface IncomingMessage {
  role: 'user' | 'assistant';
  text: string;
}

interface MenuContextItem {
  nameAr: string;
  nameEn: string;
  categoryAr: string;
  categoryEn: string;
  price: number;
  variants?: Array<{ labelAr: string; labelEn: string; price: number }>;
  available: boolean;
  descriptionAr?: string;
}

interface SettingsContext {
  nameAr: string;
  nameEn: string;
  taglineAr?: string;
  hoursAr?: string;
  hoursEn?: string;
  addressAr?: string;
  addressEn?: string;
  phone?: string;
  secondaryPhone?: string;
  deliveryFee?: number;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '512kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/chat', async (req: Request, res: Response) => {
    try {
      const ip = req.ip || req.socket.remoteAddress || 'unknown';
      if (!checkRateLimit(ip)) {
        res.status(429).json({
          error: 'rate_limited',
          message:
            req.body?.language === 'en'
              ? 'Too many messages sent. Please wait a few minutes before trying again.'
              : 'تم إرسال عدد كبير من الرسائل. يرجى الانتظار بضع دقائق ثم المحاولة مرة أخرى.',
        });
        return;
      }

      if (!ai) {
        res.status(503).json({
          error: 'missing_api_key',
          message:
            req.body?.language === 'en'
              ? 'AI assistant service is not configured yet. Please check Settings > Secrets.'
              : 'خدمة المساعد الذكي غير مهيأة حالياً. يرجى التأكد من إعداد مفتاح API في الإعدادات.',
        });
        return;
      }

      const rawMessage = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
      if (!rawMessage || rawMessage.length > 600) {
        res.status(400).json({
          error: 'invalid_message',
          message:
            req.body?.language === 'en'
              ? 'Please enter a message up to 600 characters.'
              : 'يرجى كتابة رسالة لا تتجاوز 600 حرف.',
        });
        return;
      }

      const language = req.body?.language === 'en' ? 'en' : 'ar';
      const history: IncomingMessage[] = Array.isArray(req.body?.history)
        ? req.body.history
            .slice(-6)
            .filter(
              (m: unknown): m is IncomingMessage =>
                typeof m === 'object' &&
                m !== null &&
                ((m as IncomingMessage).role === 'user' || (m as IncomingMessage).role === 'assistant') &&
                typeof (m as IncomingMessage).text === 'string'
            )
        : [];

      const menuItems: MenuContextItem[] = Array.isArray(req.body?.menuItems)
        ? req.body.menuItems.slice(0, 150)
        : [];

      const settings: SettingsContext = req.body?.settings ?? {
        nameAr: 'العتاولة',
        nameEn: 'Al Atawla',
        phone: '01028874809',
        secondaryPhone: '01105014791',
        hoursAr: 'خدمة التوصيل 24 ساعة',
        deliveryFee: 20,
      };

      const menuSummary = menuItems
        .map((item) => {
          const variantText =
            item.variants && item.variants.length > 0
              ? item.variants
                  .map((v) => `${v.labelAr}/${v.labelEn}: ${v.price} EGP`)
                  .join(' | ')
              : `${item.price} EGP`;
          const status = item.available ? 'متاح/Available' : 'غير متوفر/Unavailable';
          return `- [${item.categoryAr} / ${item.categoryEn}] ${item.nameAr} (${item.nameEn}) — ${variantText} — ${status}`;
        })
        .join('\n');

      const systemInstruction = `You are the official polite, warm digital waiter and menu assistant for "${settings.nameAr} (${settings.nameEn})" restaurant specializing in charcoal grills and Syrian food in Egypt (currency: EGP / ج.م).

STRICT RULES:
1. Answer ONLY questions related to the restaurant, its menu items, categories, prices, sizes/variants, availability, ingredients/descriptions, offers, working hours, address, phone numbers, delivery fee, and ordering via WhatsApp.
2. If the user asks about anything unrelated (coding, math, politics, news, homework, sports, weather, other restaurants, general trivia), politely decline in the user's language and invite them to ask about Al Atawla's menu.
3. Reply in the same language the user uses (Egyptian/modern Arabic or English). Default to ${language === 'en' ? 'English' : 'Arabic'} if ambiguous.
4. Be concise, accurate, and helpful. Never invent prices or items not listed below. Always mention EGP / ج.م accurately.
5. You may recommend popular items or combos from the menu when asked.

RESTAURANT INFO:
- Name: ${settings.nameAr} (${settings.nameEn})
- Tagline: ${settings.taglineAr || 'فكرتنا في أكلتنا'}
- Hours: ${settings.hoursAr || 'خدمة التوصيل 24 ساعة يومياً'} / ${settings.hoursEn || '24-Hour Delivery Daily'}
- Address: ${settings.addressAr || 'Egypt'} / ${settings.addressEn || 'Egypt'}
- Hotlines: ${settings.phone || '01028874809'} ${settings.secondaryPhone ? '/ ' + settings.secondaryPhone : ''}
- Delivery Fee: ${settings.deliveryFee ?? 20} EGP (ج.م)
- Ordering: Customers add items to the cart and send their order directly through WhatsApp.

LIVE MENU:
${menuSummary || 'Menu data is temporarily unavailable.'}`;

      const conversationInput = [
        ...history.map((m) =>
          m.role === 'user'
            ? { type: 'user_input' as const, content: [{ type: 'text' as const, text: m.text.slice(0, 600) }] }
            : { type: 'model_output' as const, content: [{ type: 'text' as const, text: m.text.slice(0, 1200) }] }
        ),
        { type: 'user_input' as const, content: [{ type: 'text' as const, text: rawMessage }] },
      ];

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: systemInstruction,
        input: conversationInput,
        generation_config: { thinking_level: 'low' },
        store: false,
      });

      const reply = interaction.output_text?.trim();
      if (!reply) {
        res.status(502).json({
          error: 'empty_response',
          message:
            language === 'en'
              ? 'No response received from the assistant. Please try again.'
              : 'لم يصل رد من المساعد. يرجى المحاولة مرة أخرى.',
        });
        return;
      }

      res.json({ reply });
    } catch (err) {
      console.error('[api/chat] error:', err);
      const language = req.body?.language === 'en' ? 'en' : 'ar';
      res.status(500).json({
        error: 'chat_failed',
        message:
          language === 'en'
            ? 'Unable to reach the assistant right now. Please try again shortly.'
            : 'تعذر الاتصال بالمساعد حالياً. يرجى المحاولة بعد قليل.',
      });
    }
  });

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Al Atawla server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
