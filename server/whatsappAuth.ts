import type { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

function loadFirebaseProjectId(): string {
  const cfgPath = path.join(ROOT_DIR, 'firebase-applet-config.json');
  const raw = fs.readFileSync(cfgPath, 'utf-8');
  const parsed = JSON.parse(raw) as { projectId?: string };
  if (!parsed.projectId || parsed.projectId === 'remixed-project-id') {
    throw new Error('Firebase projectId is missing or placeholder.');
  }
  return parsed.projectId;
}

function getAllowedAdminEmail(): string {
  const fromEnv = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (fromEnv) return fromEnv;

  try {
    const rulesPath = path.join(ROOT_DIR, 'firestore.rules');
    const rulesText = fs.readFileSync(rulesPath, 'utf-8');
    const match = rulesText.match(
      /function\s+isAdmin\s*\(\s*\)\s*\{[\s\S]*?request\.auth\.token\.email\s*==\s*'([^']+)'/
    );
    if (match?.[1]) {
      return match[1].trim().toLowerCase();
    }
  } catch {
    // ignore read failure; fail closed below
  }
  return '';
}

function getAdminAuth() {
  const app = getApps().length
    ? getApp()
    : initializeApp({ projectId: loadFirebaseProjectId() });
  return getAuth(app);
}

export interface AuthedAdminRequest extends Request {
  adminEmail?: string;
  adminUid?: string;
}

export async function requireAdminAuth(
  req: AuthedAdminRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({
        error: 'missing_token',
        message: 'يلزم تسجيل الدخول بحساب المدير أولاً.',
      });
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token || token.length < 20) {
      res.status(401).json({
        error: 'invalid_token',
        message: 'جلسة الدخول غير صالحة. أعد تسجيل الدخول.',
      });
      return;
    }

    const decoded = await getAdminAuth().verifyIdToken(token);
    const allowedEmail = getAllowedAdminEmail();
    const userEmail = (decoded.email ?? '').trim().toLowerCase();

    if (!allowedEmail || decoded.email_verified !== true || userEmail !== allowedEmail) {
      res.status(403).json({
        error: 'forbidden',
        message: 'هذا الحساب غير مصرح له بإدارة واتساب المطعم.',
      });
      return;
    }

    req.adminEmail = userEmail;
    req.adminUid = decoded.uid;
    next();
  } catch {
    res.status(401).json({
      error: 'unauthorized',
      message: 'انتهت صلاحية جلسة الدخول. أعد تسجيل الدخول والمحاولة.',
    });
  }
}
