import type { User } from 'firebase/auth';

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

const SERVER_URL_KEY = 'al_atawla_wa_server_url';

export function normalizeServerUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new Error('invalid_protocol');
    }
    return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
  } catch {
    throw new Error('رابط السيرفر غير صحيح — يجب أن يبدأ بـ https:// أو http://');
  }
}

export function getWaServerUrl(): string {
  try {
    const saved = window.localStorage.getItem(SERVER_URL_KEY) || '';
    return saved ? normalizeServerUrl(saved) : '';
  } catch {
    return '';
  }
}

export function setWaServerUrl(raw: string): string {
  const normalized = normalizeServerUrl(raw);
  try {
    if (normalized) {
      window.localStorage.setItem(SERVER_URL_KEY, normalized);
    } else {
      window.localStorage.removeItem(SERVER_URL_KEY);
    }
  } catch {
    // ignore storage errors
  }
  return normalized;
}

function buildUrl(apiPath: string): string {
  const base = getWaServerUrl();
  return base ? `${base}${apiPath}` : apiPath;
}

async function authedFetch<T>(
  user: User,
  apiPath: string,
  options: RequestInit = {}
): Promise<T> {
  const token = await user.getIdToken();
  const headers = new Headers(options.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let res: Response;
  try {
    res = await fetch(buildUrl(apiPath), { ...options, headers });
  } catch {
    throw new Error(
      'تعذر الوصول إلى سيرفر الواتساب. تأكد إن السيرفر شغّال وأن الرابط صحيح (لو بتفتح من استضافة ثابتة، أضف رابط سيرفر Node.js في الإعدادات أدناه).'
    );
  }

  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const isJson = contentType.includes('application/json');
  let data: unknown = null;
  if (isJson) {
    try {
      data = await res.json();
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    const serverMsg =
      data &&
      typeof data === 'object' &&
      'message' in data &&
      typeof (data as { message?: unknown }).message === 'string'
        ? (data as { message: string }).message
        : `HTTP ${res.status}`;
    throw new Error(serverMsg);
  }

  if (!isJson || !data || typeof data !== 'object') {
    throw new Error(
      'السيرفر رد بصفحة موقع (HTML) بدل بيانات خدمة الواتساب. تأكد إنك بتفتح لوحة التحكم من سيرفر Node.js أو أضف رابط السيرفر في إعدادات الربط أدناه.'
    );
  }

  return data as T;
}

export const whatsappApi = {
  getStatus: (user: User) => authedFetch<WaStatusSnapshot>(user, '/api/whatsapp/status'),

  connect: (user: User, resetSession = false) =>
    authedFetch<WaStatusSnapshot>(user, '/api/whatsapp/connect', {
      method: 'POST',
      body: JSON.stringify({ resetSession }),
    }),

  disconnect: (user: User, logout = false) =>
    authedFetch<WaStatusSnapshot>(user, '/api/whatsapp/disconnect', {
      method: 'POST',
      body: JSON.stringify({ logout }),
    }),

  sendSingle: (
    user: User,
    payload: {
      phone: string;
      name?: string;
      text: string;
      templateName?: string;
      source?: 'single' | 'order_update';
    }
  ) =>
    authedFetch<{ log: WaMessageLog; message: string }>(user, '/api/whatsapp/send', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  startCampaign: (
    user: User,
    payload: {
      recipients: WaRecipient[];
      messageTemplate: string;
      templateName?: string;
      delayMs?: number;
    }
  ) =>
    authedFetch<{ campaign: WaCampaignState }>(user, '/api/whatsapp/campaign/start', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  pauseCampaign: (user: User) =>
    authedFetch<{ campaign: WaCampaignState }>(user, '/api/whatsapp/campaign/pause', {
      method: 'POST',
    }),

  resumeCampaign: (user: User) =>
    authedFetch<{ campaign: WaCampaignState }>(user, '/api/whatsapp/campaign/resume', {
      method: 'POST',
    }),

  cancelCampaign: (user: User) =>
    authedFetch<{ campaign: WaCampaignState }>(user, '/api/whatsapp/campaign/cancel', {
      method: 'POST',
    }),

  retryFailed: (user: User, delayMs?: number) =>
    authedFetch<{ campaign: WaCampaignState }>(user, '/api/whatsapp/campaign/retry-failed', {
      method: 'POST',
      body: JSON.stringify({ delayMs }),
    }),

  getLogs: (user: User, limit = 150) =>
    authedFetch<{ logs: WaMessageLog[] }>(
      user,
      `/api/whatsapp/logs?limit=${encodeURIComponent(String(limit))}`
    ),

  clearLogs: (user: User) =>
    authedFetch<{ ok: boolean }>(user, '/api/whatsapp/logs', {
      method: 'DELETE',
    }),
};
