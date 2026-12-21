import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import makeWASocket, {
  Browsers,
  DisconnectReason,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
  useMultiFileAuthState,
  type WASocket,
} from '@whiskeysockets/baileys';
import pino from 'pino';
import QRCode from 'qrcode';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const SESSION_DIR = path.resolve(ROOT_DIR, '.wa-session');
const META_PATH = path.resolve(SESSION_DIR, 'meta.json');
const LOG_PATH = path.resolve(SESSION_DIR, 'messages-log.json');

const MAX_RECONNECT_ATTEMPTS = 4;
const RECONNECT_BACKOFF_MS = [2000, 5000, 12000, 25000] as const;
const MAX_LOG_ENTRIES = 500;
const MAX_CAMPAIGN_RECIPIENTS = 500;
const DEFAULT_DELAY_MS = 3500;

export type WaConnectionState =
  | 'disconnected'
  | 'connecting'
  | 'qr'
  | 'connected'
  | 'stopped_error';

export type WaErrorReason =
  | 'connectionReplaced'
  | 'badSession'
  | 'loggedOut'
  | 'certificateExpired'
  | 'maxRetries'
  | 'multideviceMismatch'
  | 'forbidden'
  | 'unknown'
  | null;

export interface WaMessageLog {
  id: string;
  campaignId?: string;
  phone: string;
  name?: string;
  text: string;
  status: 'sent' | 'failed';
  error?: string;
  templateName?: string;
  source: 'campaign' | 'single' | 'order_update';
  timestamp: string;
}

export interface WaRecipient {
  phone: string;
  name?: string;
  ref?: string;
  total?: string;
}

export interface WaCampaignState {
  id: string | null;
  status: 'idle' | 'running' | 'paused' | 'completed' | 'cancelled';
  templateName: string;
  total: number;
  processed: number;
  sent: number;
  failed: number;
  currentPhone: string | null;
  currentName: string | null;
  delayMs: number;
  startedAt: string | null;
  finishedAt: string | null;
  lastError: string | null;
}

interface PersistedMeta {
  systemPhone: string | null;
  connectedAt: string | null;
  lastDisconnectReason: WaErrorReason;
  autoConnectOnBoot: boolean;
}

export interface WaStatusSnapshot {
  state: WaConnectionState;
  qrDataUrl: string | null;
  systemPhone: string | null;
  connectedAt: string | null;
  reconnectAttempts: number;
  maxReconnectAttempts: number;
  errorReason: WaErrorReason;
  errorMessageAr: string | null;
  hasSavedSession: boolean;
  campaign: WaCampaignState;
  logCount: number;
  failedCount: number;
}

const silentLogger = pino({ level: 'silent' });

function ensureSessionDir() {
  if (!fs.existsSync(SESSION_DIR)) {
    fs.mkdirSync(SESSION_DIR, { recursive: true });
  }
}

function readJsonFile<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJsonFile(filePath: string, data: unknown): void {
  try {
    ensureSessionDir();
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
  } catch {
    // ignore filesystem errors gracefully
  }
}

export function normalizeWaPhone(raw: string): string | null {
  let digits = String(raw ?? '').replace(/[^\d]/g, '');
  if (!digits) return null;
  if (digits.startsWith('00')) digits = digits.slice(2);
  // Egyptian mobile numbers: 01XXXXXXXXX -> 201XXXXXXXXX
  if (digits.startsWith('01') && digits.length === 11) {
    digits = `20${digits.slice(1)}`;
  } else if (digits.startsWith('1') && digits.length === 10) {
    digits = `20${digits}`;
  }
  if (digits.length < 10 || digits.length > 15) return null;
  return digits;
}

function renderTemplate(template: string, recipient: WaRecipient): string {
  return template
    .replace(/\{name\}/g, recipient.name?.trim() || 'عميلنا العزيز')
    .replace(/\{ref\}/g, recipient.ref?.trim() || '')
    .replace(/\{total\}/g, recipient.total?.trim() || '')
    .trim();
}

function extractErrorDetails(err: unknown): { statusCode?: number; text: string } {
  const errObj = err as {
    output?: { statusCode?: number; payload?: { message?: string; error?: string } };
    data?: { attrs?: { code?: string | number } };
    message?: string;
    stack?: string;
  } | null;

  const statusCode =
    typeof errObj?.output?.statusCode === 'number'
      ? errObj.output.statusCode
      : undefined;

  const parts = [
    errObj?.message ?? '',
    errObj?.output?.payload?.message ?? '',
    errObj?.output?.payload?.error ?? '',
    errObj?.stack ?? '',
    String(err ?? ''),
  ];
  return { statusCode, text: parts.join(' ').toLowerCase() };
}

class WhatsAppService {
  private sock: WASocket | null = null;
  private state: WaConnectionState = 'disconnected';
  private qrDataUrl: string | null = null;
  private meta: PersistedMeta;
  private reconnectAttempts = 0;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private manualStop = false;
  private connectingLock = false;
  private errorReason: WaErrorReason = null;
  private errorMessageAr: string | null = null;
  private messageLog: WaMessageLog[] = [];

  // Campaign runner state
  private campaignQueue: Array<{ recipient: WaRecipient; text: string }> = [];
  private campaignIndex = 0;
  private campaignTimer: NodeJS.Timeout | null = null;
  private campaignState: WaCampaignState = this.createEmptyCampaign();

  constructor() {
    this.meta = readJsonFile<PersistedMeta>(META_PATH, {
      systemPhone: null,
      connectedAt: null,
      lastDisconnectReason: null,
      autoConnectOnBoot: true,
    });
    this.messageLog = readJsonFile<WaMessageLog[]>(LOG_PATH, []).slice(0, MAX_LOG_ENTRIES);
  }

  private createEmptyCampaign(): WaCampaignState {
    return {
      id: null,
      status: 'idle',
      templateName: '',
      total: 0,
      processed: 0,
      sent: 0,
      failed: 0,
      currentPhone: null,
      currentName: null,
      delayMs: DEFAULT_DELAY_MS,
      startedAt: null,
      finishedAt: null,
      lastError: null,
    };
  }

  private saveMeta(): void {
    writeJsonFile(META_PATH, this.meta);
  }

  private appendLog(entry: WaMessageLog): void {
    this.messageLog = [entry, ...this.messageLog].slice(0, MAX_LOG_ENTRIES);
    writeJsonFile(LOG_PATH, this.messageLog);
  }

  public hasSavedSession(): boolean {
    return fs.existsSync(path.join(SESSION_DIR, 'creds.json'));
  }

  public getStatus(): WaStatusSnapshot {
    const failedCount = this.messageLog.filter((m) => m.status === 'failed').length;
    return {
      state: this.state,
      qrDataUrl: this.qrDataUrl,
      systemPhone: this.meta.systemPhone,
      connectedAt: this.meta.connectedAt,
      reconnectAttempts: this.reconnectAttempts,
      maxReconnectAttempts: MAX_RECONNECT_ATTEMPTS,
      errorReason: this.errorReason,
      errorMessageAr: this.errorMessageAr,
      hasSavedSession: this.hasSavedSession(),
      campaign: { ...this.campaignState },
      logCount: this.messageLog.length,
      failedCount,
    };
  }

  public getLogs(limitCount = 120): WaMessageLog[] {
    const safeLimit = Math.max(1, Math.min(MAX_LOG_ENTRIES, Math.round(limitCount)));
    return this.messageLog.slice(0, safeLimit);
  }

  public clearLogs(): void {
    this.messageLog = [];
    writeJsonFile(LOG_PATH, this.messageLog);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private teardownSocket(): void {
    if (this.sock) {
      try {
        this.sock.ev.removeAllListeners('connection.update');
        this.sock.ev.removeAllListeners('creds.update');
        this.sock.end(undefined);
      } catch {
        // ignore close errors
      }
      this.sock = null;
    }
  }

  private stopWithError(reason: WaErrorReason, messageAr: string): void {
    this.manualStop = true;
    this.clearReconnectTimer();
    this.teardownSocket();
    this.state = 'stopped_error';
    this.qrDataUrl = null;
    this.errorReason = reason;
    this.errorMessageAr = messageAr;
    this.meta.lastDisconnectReason = reason;
    this.meta.autoConnectOnBoot = false;
    this.saveMeta();
  }

  public initOnBoot(): void {
    if (this.hasSavedSession() && this.meta.autoConnectOnBoot !== false) {
      void this.connect({ isAutoBoot: true });
    }
  }

  public async connect(opts?: {
    resetSession?: boolean;
    isAutoBoot?: boolean;
    phone?: string;
  }): Promise<WaStatusSnapshot> {
    if (this.connectingLock) {
      return this.getStatus();
    }
    this.connectingLock = true;
    this.clearReconnectTimer();
    this.manualStop = false;

    let settleReady: () => void = () => {};
    const readyPromise = !opts?.isAutoBoot
      ? new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, 7000);
          settleReady = () => {
            clearTimeout(timer);
            resolve();
          };
        })
      : null;

    try {
      const normalizedPhone = opts?.phone ? normalizeWaPhone(opts.phone) : null;
      const phoneChanged =
        Boolean(normalizedPhone) &&
        Boolean(this.meta.systemPhone) &&
        normalizedPhone !== this.meta.systemPhone;

      if (opts?.resetSession || phoneChanged) {
        this.teardownSocket();
        this.clearSessionFiles(true);
        this.reconnectAttempts = 0;
        this.errorReason = null;
        this.errorMessageAr = null;
      } else if (!opts?.isAutoBoot) {
        // Manual connect attempt resets backoff counter
        this.reconnectAttempts = 0;
        this.errorReason = null;
        this.errorMessageAr = null;
      }

      if (normalizedPhone) {
        this.meta.systemPhone = normalizedPhone;
      }

      this.teardownSocket();
      ensureSessionDir();

      this.state = 'connecting';
      this.qrDataUrl = null;
      this.meta.autoConnectOnBoot = true;
      this.saveMeta();

      const { state: authState, saveCreds } = await useMultiFileAuthState(SESSION_DIR);

      let waVersion: [number, number, number] | undefined;
      try {
        const latest = await fetchLatestBaileysVersion();
        waVersion = latest.version;
      } catch (verErr) {
        const details = extractErrorDetails(verErr);
        if (details.text.includes('certificate has expired')) {
          this.stopWithError(
            'certificateExpired',
            'تم إيقاف الاتصال: خطأ في شهادة الأمان (certificate has expired). تأكد من ضبط تاريخ ووقت الجهاز / الويندوز أو السيرفر بشكل صحيح ثم أعد المحاولة.'
          );
          return this.getStatus();
        }
      }

      const sock = makeWASocket({
        ...(waVersion ? { version: waVersion } : {}),
        logger: silentLogger,
        auth: {
          creds: authState.creds,
          keys: makeCacheableSignalKeyStore(authState.keys, silentLogger),
        },
        browser: Browsers.ubuntu('AlAtawla'),
        markOnlineOnConnect: false,
        syncFullHistory: false,
        generateHighQualityLinkPreview: false,
        connectTimeoutMs: 25000,
      });

      this.sock = sock;

      sock.ev.on('creds.update', () => {
        void saveCreds().catch(() => {});
      });

      sock.ev.on('connection.update', async (update) => {
        if (this.sock !== sock) return;
        const { connection, lastDisconnect, qr } = update;

        if (qr) {
          try {
            this.qrDataUrl = await QRCode.toDataURL(qr, {
              width: 340,
              margin: 2,
              color: { dark: '#0A0A0A', light: '#FFFFFF' },
            });
            this.state = 'qr';
            this.errorReason = null;
            this.errorMessageAr = null;
            settleReady();
          } catch {
            // ignore QR encode errors
          }
          return;
        }

        if (connection === 'open') {
          this.reconnectAttempts = 0;
          this.state = 'connected';
          this.qrDataUrl = null;
          this.errorReason = null;
          this.errorMessageAr = null;

          const rawId = sock.user?.id ?? '';
          const phone = rawId.split(':')[0]?.split('@')[0] || this.meta.systemPhone || null;
          this.meta = {
            systemPhone: phone,
            connectedAt: new Date().toISOString(),
            lastDisconnectReason: null,
            autoConnectOnBoot: true,
          };
          this.saveMeta();
          settleReady();
          return;
        }

        if (connection === 'close') {
          settleReady();
          if (this.manualStop) {
            return;
          }

          const err = lastDisconnect?.error;
          const details = extractErrorDetails(err);
          const code = details.statusCode;

          // 1. Certificate expired (Windows/server clock mismatch)
          if (
            details.text.includes('certificate has expired') ||
            details.text.includes('cert_has_expired')
          ) {
            this.stopWithError(
              'certificateExpired',
              'تم إيقاف الاتصال: خطأ في شهادة الأمان (certificate has expired). تأكد من ضبط تاريخ ووقت الجهاز / الويندوز أو السيرفر بشكل صحيح ثم أعد المحاولة.'
            );
            return;
          }

          // 2. Session opened in another browser/device (connectionReplaced 440)
          if (code === DisconnectReason.connectionReplaced || code === 440) {
            this.stopWithError(
              'connectionReplaced',
              'تم فتح جلسة واتساب من متصفح أو جهاز آخر (كود 440). تم إيقاف إعادة الاتصال فوراً لمنع التعارض.'
            );
            return;
          }

          // 3. Corrupted session (badSession 500)
          if (code === DisconnectReason.badSession || code === 500) {
            this.stopWithError(
              'badSession',
              'تلف في بيانات جلسة واتساب (كود 500). تم إيقاف المحاولات — اضغط «مسح الجلسة وإعادة الربط» لمسح QR جديد.'
            );
            return;
          }

          // 4. Logged out remotely (401)
          if (code === DisconnectReason.loggedOut || code === 401) {
            this.stopWithError(
              'loggedOut',
              'تم تسجيل الخروج من واتساب (كود 401). اضغط «مسح الجلسة وإعادة الربط» لمسح كود QR جديد.'
            );
            return;
          }

          // 5. Multidevice mismatch (411) or forbidden (403)
          if (code === DisconnectReason.multideviceMismatch || code === 411) {
            this.stopWithError(
              'multideviceMismatch',
              'عدم توافق إصدار الأجهزة المتعددة (كود 411). امسح الجلسة وأعد الربط عبر QR جديد.'
            );
            return;
          }
          if (code === DisconnectReason.forbidden || code === 403) {
            this.stopWithError(
              'forbidden',
              'رفض خادم واتساب الاتصال بهذا الرقم (كود 403). تأكد من حالة الرقم ثم أعد المحاولة يدوياً.'
            );
            return;
          }

          // 6. Bounded automatic reconnect with exponential backoff (MAX 4 attempts)
          if (this.reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
            this.stopWithError(
              'maxRetries',
              `تم إيقاف إعادة الاتصال التلقائي بعد ${MAX_RECONNECT_ATTEMPTS} محاولات فاشلة لحماية الجلسة. اضغط «إعادة الاتصال» للمحاولة يدوياً.`
            );
            return;
          }

          const delay =
            RECONNECT_BACKOFF_MS[this.reconnectAttempts] ??
            RECONNECT_BACKOFF_MS[RECONNECT_BACKOFF_MS.length - 1];
          this.reconnectAttempts += 1;
          this.state = 'connecting';
          this.errorReason = null;
          this.errorMessageAr = `انقطع الاتصال — جاري المحاولة ${this.reconnectAttempts} من ${MAX_RECONNECT_ATTEMPTS} خلال ${Math.round(delay / 1000)} ثانية...`;
          this.teardownSocket();

          this.reconnectTimer = setTimeout(() => {
            this.reconnectTimer = null;
            if (!this.manualStop) {
              void this.connect({ isAutoBoot: true });
            }
          }, delay);
        }
      });

      if (readyPromise) {
        await readyPromise;
      }
    } catch (err) {
      settleReady();
      const details = extractErrorDetails(err);
      if (details.text.includes('certificate has expired')) {
        this.stopWithError(
          'certificateExpired',
          'تم إيقاف الاتصال: خطأ في شهادة الأمان (certificate has expired). تأكد من ضبط تاريخ ووقت الجهاز / الويندوز بشكل صحيح ثم أعد المحاولة.'
        );
      } else if (this.reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
        this.stopWithError(
          'maxRetries',
          `تم إيقاف إعادة الاتصال التلقائي بعد ${MAX_RECONNECT_ATTEMPTS} محاولات فاشلة.`
        );
      } else {
        this.reconnectAttempts += 1;
        this.state = 'stopped_error';
        this.errorReason = 'unknown';
        this.errorMessageAr = `تعذر بدء اتصال واتساب: ${details.text.slice(0, 140) || 'خطأ غير معروف'}`;
      }
    } finally {
      settleReady();
      this.connectingLock = false;
    }

    return this.getStatus();
  }

  private clearSessionFiles(keepMetaLog = true): void {
    if (!fs.existsSync(SESSION_DIR)) return;
    for (const entry of fs.readdirSync(SESSION_DIR)) {
      if (keepMetaLog && (entry === 'messages-log.json' || entry === 'meta.json')) {
        continue;
      }
      const target = path.resolve(SESSION_DIR, entry);
      if (target.startsWith(SESSION_DIR + path.sep)) {
        fs.rmSync(target, { recursive: true, force: true });
      }
    }
    this.meta.systemPhone = null;
    this.meta.connectedAt = null;
    this.meta.autoConnectOnBoot = false;
    this.saveMeta();
  }

  public async disconnect(logout = false): Promise<WaStatusSnapshot> {
    this.manualStop = true;
    this.clearReconnectTimer();
    this.cancelCampaign();

    if (logout && this.sock) {
      try {
        await this.sock.logout();
      } catch {
        // proceed with cleanup regardless
      }
    }

    this.teardownSocket();
    if (logout) {
      this.clearSessionFiles(true);
    } else {
      this.meta.autoConnectOnBoot = false;
      this.saveMeta();
    }

    this.state = 'disconnected';
    this.qrDataUrl = null;
    this.reconnectAttempts = 0;
    this.errorReason = null;
    this.errorMessageAr = null;
    return this.getStatus();
  }

  public async sendSingleMessage(input: {
    phone: string;
    name?: string;
    text: string;
    templateName?: string;
    source?: 'campaign' | 'single' | 'order_update';
    campaignId?: string;
  }): Promise<WaMessageLog> {
    const cleanPhone = normalizeWaPhone(input.phone);
    const cleanText = String(input.text ?? '').trim().slice(0, 2000);
    const logBase = {
      id: `wa-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      campaignId: input.campaignId,
      phone: cleanPhone || String(input.phone ?? '').trim(),
      name: input.name?.trim().slice(0, 80) || undefined,
      text: cleanText,
      templateName: input.templateName?.trim().slice(0, 80) || undefined,
      source: input.source ?? 'single',
      timestamp: new Date().toISOString(),
    };

    if (!cleanPhone) {
      const entry: WaMessageLog = {
        ...logBase,
        status: 'failed',
        error: 'رقم الهاتف غير صحيح',
      };
      this.appendLog(entry);
      return entry;
    }

    if (!cleanText) {
      const entry: WaMessageLog = {
        ...logBase,
        status: 'failed',
        error: 'نص الرسالة فارغ',
      };
      this.appendLog(entry);
      return entry;
    }

    if (this.state !== 'connected' || !this.sock) {
      const entry: WaMessageLog = {
        ...logBase,
        status: 'failed',
        error: 'واتساب غير متصل حالياً',
      };
      this.appendLog(entry);
      return entry;
    }

    try {
      const jid = `${cleanPhone}@s.whatsapp.net`;
      await this.sock.sendMessage(jid, { text: cleanText });
      const entry: WaMessageLog = { ...logBase, status: 'sent' };
      this.appendLog(entry);
      return entry;
    } catch (err) {
      const details = extractErrorDetails(err);
      const entry: WaMessageLog = {
        ...logBase,
        status: 'failed',
        error: details.text.slice(0, 140) || 'فشل إرسال الرسالة',
      };
      this.appendLog(entry);
      return entry;
    }
  }

  public startCampaign(input: {
    recipients: WaRecipient[];
    messageTemplate: string;
    templateName?: string;
    delayMs?: number;
  }): WaCampaignState {
    if (this.state !== 'connected' || !this.sock) {
      throw new Error('يجب ربط واتساب أولاً قبل بدء الإرسال الجماعي.');
    }

    const template = String(input.messageTemplate ?? '').trim().slice(0, 2000);
    if (!template) {
      throw new Error('يرجى كتابة نص الرسالة.');
    }

    const seenPhones = new Set<string>();
    const queue: Array<{ recipient: WaRecipient; text: string }> = [];
    for (const r of (input.recipients ?? []).slice(0, MAX_CAMPAIGN_RECIPIENTS)) {
      const normalized = normalizeWaPhone(r.phone);
      if (!normalized || seenPhones.has(normalized)) continue;
      seenPhones.add(normalized);
      queue.push({
        recipient: { ...r, phone: normalized },
        text: renderTemplate(template, { ...r, phone: normalized }),
      });
    }

    if (queue.length === 0) {
      throw new Error('لا توجد أرقام هواتف صحيحة للإرسال.');
    }

    this.clearCampaignTimer();
    const safeDelay = Math.max(2000, Math.min(20000, Number(input.delayMs) || DEFAULT_DELAY_MS));
    this.campaignQueue = queue;
    this.campaignIndex = 0;
    this.campaignState = {
      id: `camp-${Date.now()}`,
      status: 'running',
      templateName: input.templateName?.trim().slice(0, 80) || 'رسالة جماعية',
      total: queue.length,
      processed: 0,
      sent: 0,
      failed: 0,
      currentPhone: queue[0]?.recipient.phone ?? null,
      currentName: queue[0]?.recipient.name ?? null,
      delayMs: safeDelay,
      startedAt: new Date().toISOString(),
      finishedAt: null,
      lastError: null,
    };

    void this.processNextCampaignItem();
    return { ...this.campaignState };
  }

  private clearCampaignTimer(): void {
    if (this.campaignTimer) {
      clearTimeout(this.campaignTimer);
      this.campaignTimer = null;
    }
  }

  private async processNextCampaignItem(): Promise<void> {
    if (this.campaignState.status !== 'running') return;

    if (this.state !== 'connected' || !this.sock) {
      this.campaignState.status = 'paused';
      this.campaignState.lastError = 'تم إيقاف الحملة مؤقتاً بسبب انقطاع اتصال واتساب.';
      return;
    }

    if (this.campaignIndex >= this.campaignQueue.length) {
      this.campaignState.status = 'completed';
      this.campaignState.currentPhone = null;
      this.campaignState.currentName = null;
      this.campaignState.finishedAt = new Date().toISOString();
      return;
    }

    const item = this.campaignQueue[this.campaignIndex];
    this.campaignState.currentPhone = item.recipient.phone;
    this.campaignState.currentName = item.recipient.name ?? null;

    const result = await this.sendSingleMessage({
      phone: item.recipient.phone,
      name: item.recipient.name,
      text: item.text,
      templateName: this.campaignState.templateName,
      source: 'campaign',
      campaignId: this.campaignState.id ?? undefined,
    });

    this.campaignIndex += 1;
    this.campaignState.processed += 1;
    if (result.status === 'sent') {
      this.campaignState.sent += 1;
    } else {
      this.campaignState.failed += 1;
      this.campaignState.lastError = result.error ?? null;
    }

    if (this.campaignIndex >= this.campaignQueue.length) {
      this.campaignState.status = 'completed';
      this.campaignState.currentPhone = null;
      this.campaignState.currentName = null;
      this.campaignState.finishedAt = new Date().toISOString();
      return;
    }

    if (this.campaignState.status === 'running') {
      this.campaignTimer = setTimeout(() => {
        this.campaignTimer = null;
        void this.processNextCampaignItem();
      }, this.campaignState.delayMs);
    }
  }

  public pauseCampaign(): WaCampaignState {
    if (this.campaignState.status === 'running') {
      this.clearCampaignTimer();
      this.campaignState.status = 'paused';
    }
    return { ...this.campaignState };
  }

  public resumeCampaign(): WaCampaignState {
    if (this.campaignState.status === 'paused') {
      if (this.state !== 'connected' || !this.sock) {
        throw new Error('أعد ربط واتساب أولاً قبل استئناف الإرسال.');
      }
      this.campaignState.status = 'running';
      this.campaignState.lastError = null;
      void this.processNextCampaignItem();
    }
    return { ...this.campaignState };
  }

  public cancelCampaign(): WaCampaignState {
    this.clearCampaignTimer();
    if (this.campaignState.status === 'running' || this.campaignState.status === 'paused') {
      this.campaignState.status = 'cancelled';
      this.campaignState.currentPhone = null;
      this.campaignState.currentName = null;
      this.campaignState.finishedAt = new Date().toISOString();
    }
    this.campaignQueue = [];
    this.campaignIndex = 0;
    return { ...this.campaignState };
  }

  public async retryFailedMessages(delayMs = DEFAULT_DELAY_MS): Promise<WaCampaignState> {
    if (this.state !== 'connected' || !this.sock) {
      throw new Error('يجب ربط واتساب أولاً قبل إعادة الإرسال.');
    }

    const failedLogs = this.messageLog.filter((m) => m.status === 'failed');
    if (failedLogs.length === 0) {
      throw new Error('لا توجد رسائل فاشلة لإعادة إرسالها.');
    }

    const seen = new Set<string>();
    const queue: Array<{ recipient: WaRecipient; text: string }> = [];
    for (const log of failedLogs) {
      const clean = normalizeWaPhone(log.phone);
      if (!clean || seen.has(clean)) continue;
      seen.add(clean);
      queue.push({
        recipient: { phone: clean, name: log.name },
        text: log.text,
      });
    }

    if (queue.length === 0) {
      throw new Error('أرقام الرسائل الفاشلة غير صالحة.');
    }

    // Remove retried failed entries so log stays clean after retry attempt
    this.messageLog = this.messageLog.filter((m) => !seen.has(normalizeWaPhone(m.phone) ?? ''));
    writeJsonFile(LOG_PATH, this.messageLog);

    this.clearCampaignTimer();
    const safeDelay = Math.max(2000, Math.min(20000, Number(delayMs) || DEFAULT_DELAY_MS));
    this.campaignQueue = queue;
    this.campaignIndex = 0;
    this.campaignState = {
      id: `retry-${Date.now()}`,
      status: 'running',
      templateName: 'إعادة إرسال الفاشلة',
      total: queue.length,
      processed: 0,
      sent: 0,
      failed: 0,
      currentPhone: queue[0]?.recipient.phone ?? null,
      currentName: queue[0]?.recipient.name ?? null,
      delayMs: safeDelay,
      startedAt: new Date().toISOString(),
      finishedAt: null,
      lastError: null,
    };

    void this.processNextCampaignItem();
    return { ...this.campaignState };
  }
}

export const whatsappService = new WhatsAppService();
