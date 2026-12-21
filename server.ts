import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { requireAdminAuth } from './server/whatsappAuth.ts';
import { whatsappService, type WaRecipient } from './server/whatsappService.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '512kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // Optional explicit CORS allowlist for connecting a separately hosted frontend (e.g. Cloudflare Pages)
  const allowedOrigins = new Set(
    (process.env.ALLOWED_ORIGINS ?? '')
      .split(',')
      .map((s) => s.trim().replace(/\/+$/, ''))
      .filter(Boolean)
  );
  if (allowedOrigins.size > 0) {
    app.use('/api/whatsapp', (req: Request, res: Response, next) => {
      const origin = typeof req.headers.origin === 'string' ? req.headers.origin.replace(/\/+$/, '') : '';
      if (origin && allowedOrigins.has(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,DELETE,OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Authorization,Content-Type');
        if (req.method === 'OPTIONS') {
          res.status(204).end();
          return;
        }
      }
      next();
    });
  }

  // ------------------------------------------------------------------
  // Automated WhatsApp (Baileys) API — Admin Only (Firebase ID Token)
  // ------------------------------------------------------------------
  app.get('/api/whatsapp/status', requireAdminAuth, (_req: Request, res: Response) => {
    res.json(whatsappService.getStatus());
  });

  app.post('/api/whatsapp/connect', requireAdminAuth, async (req: Request, res: Response) => {
    try {
      const resetSession = req.body?.resetSession === true;
      const status = await whatsappService.connect({ resetSession });
      res.json(status);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'تعذر بدء اتصال واتساب.';
      res.status(500).json({ error: 'connect_failed', message });
    }
  });

  app.post('/api/whatsapp/disconnect', requireAdminAuth, async (req: Request, res: Response) => {
    try {
      const logout = req.body?.logout === true;
      const status = await whatsappService.disconnect(logout);
      res.json(status);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'تعذر قطع اتصال واتساب.';
      res.status(500).json({ error: 'disconnect_failed', message });
    }
  });

  app.post('/api/whatsapp/send', requireAdminAuth, async (req: Request, res: Response) => {
    try {
      const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
      const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 80) : undefined;
      const templateName =
        typeof req.body?.templateName === 'string'
          ? req.body.templateName.trim().slice(0, 80)
          : undefined;
      const source =
        req.body?.source === 'order_update' || req.body?.source === 'single'
          ? req.body.source
          : 'single';

      if (!phone || phone.length > 32) {
        res.status(400).json({ error: 'invalid_phone', message: 'يرجى إدخال رقم هاتف صحيح.' });
        return;
      }
      if (!text || text.length > 2000) {
        res.status(400).json({
          error: 'invalid_text',
          message: 'يرجى كتابة نص الرسالة (حتى 2000 حرف).',
        });
        return;
      }

      const log = await whatsappService.sendSingleMessage({
        phone,
        name,
        text,
        templateName,
        source,
      });
      res.status(log.status === 'sent' ? 200 : 400).json({
        log,
        message: log.status === 'sent' ? 'تم إرسال الرسالة بنجاح.' : log.error || 'فشل الإرسال.',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'تعذر إرسال الرسالة.';
      res.status(500).json({ error: 'send_failed', message });
    }
  });

  app.post('/api/whatsapp/campaign/start', requireAdminAuth, (req: Request, res: Response) => {
    try {
      const rawRecipients = Array.isArray(req.body?.recipients) ? req.body.recipients : [];
      const messageTemplate =
        typeof req.body?.messageTemplate === 'string' ? req.body.messageTemplate.trim() : '';
      const templateName =
        typeof req.body?.templateName === 'string'
          ? req.body.templateName.trim().slice(0, 80)
          : undefined;
      const rawDelay = Number(req.body?.delayMs);
      const delayMs = Number.isFinite(rawDelay)
        ? Math.max(2000, Math.min(20000, Math.round(rawDelay)))
        : undefined;

      if (rawRecipients.length === 0 || rawRecipients.length > 500) {
        res.status(400).json({
          error: 'invalid_recipients',
          message: 'اختر من 1 إلى 500 رقم للإرسال الجماعي.',
        });
        return;
      }
      if (!messageTemplate || messageTemplate.length > 2000) {
        res.status(400).json({
          error: 'invalid_template',
          message: 'يرجى كتابة نص الرسالة (حتى 2000 حرف).',
        });
        return;
      }

      const recipients: WaRecipient[] = rawRecipients
        .filter((r: unknown): r is Record<string, unknown> => typeof r === 'object' && r !== null)
        .map((r: Record<string, unknown>) => ({
          phone: typeof r.phone === 'string' ? r.phone.trim().slice(0, 32) : '',
          name: typeof r.name === 'string' ? r.name.trim().slice(0, 80) : undefined,
          ref: typeof r.ref === 'string' ? r.ref.trim().slice(0, 40) : undefined,
          total: typeof r.total === 'string' ? r.total.trim().slice(0, 40) : undefined,
        }))
        .filter((r: WaRecipient) => r.phone.length > 0);

      const campaign = whatsappService.startCampaign({
        recipients,
        messageTemplate,
        templateName,
        delayMs,
      });
      res.json({ campaign });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'تعذر بدء الحملة.';
      res.status(400).json({ error: 'campaign_start_failed', message });
    }
  });

  app.post('/api/whatsapp/campaign/pause', requireAdminAuth, (_req: Request, res: Response) => {
    res.json({ campaign: whatsappService.pauseCampaign() });
  });

  app.post('/api/whatsapp/campaign/resume', requireAdminAuth, (_req: Request, res: Response) => {
    try {
      res.json({ campaign: whatsappService.resumeCampaign() });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'تعذر استئناف الحملة.';
      res.status(400).json({ error: 'campaign_resume_failed', message });
    }
  });

  app.post('/api/whatsapp/campaign/cancel', requireAdminAuth, (_req: Request, res: Response) => {
    res.json({ campaign: whatsappService.cancelCampaign() });
  });

  app.post(
    '/api/whatsapp/campaign/retry-failed',
    requireAdminAuth,
    async (req: Request, res: Response) => {
      try {
        const rawDelay = Number(req.body?.delayMs);
        const delayMs = Number.isFinite(rawDelay)
          ? Math.max(2000, Math.min(20000, Math.round(rawDelay)))
          : undefined;
        const campaign = await whatsappService.retryFailedMessages(delayMs);
        res.json({ campaign });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'تعذر إعادة إرسال الرسائل الفاشلة.';
        res.status(400).json({ error: 'retry_failed_error', message });
      }
    }
  );

  app.get('/api/whatsapp/logs', requireAdminAuth, (req: Request, res: Response) => {
    const rawLimit = Number(req.query.limit);
    const limit = Number.isFinite(rawLimit) ? rawLimit : 150;
    res.json({ logs: whatsappService.getLogs(limit) });
  });

  app.delete('/api/whatsapp/logs', requireAdminAuth, (_req: Request, res: Response) => {
    whatsappService.clearLogs();
    res.json({ ok: true });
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
    app.use('/api', (_req: Request, res: Response) => {
      res.status(404).json({ error: 'not_found', message: 'المسار المطلوب غير موجود.' });
    });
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
    whatsappService.initOnBoot();
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
