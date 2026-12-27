import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { cert, getApp, getApps, initializeApp, type App as FirebaseAdminApp, type ServiceAccount } from 'firebase-admin/app';
import { FieldValue, getFirestore, type Firestore } from 'firebase-admin/firestore';
import { getMessaging, type Messaging } from 'firebase-admin/messaging';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

// Shared server-side Gemini client (API key stays strictly on the server).
const geminiClient = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const ALLOWED_ORIGINS = new Set<string>([
  'capacitor://localhost',
  'ionic://localhost',
  'http://localhost',
  'https://localhost',
  'https://kahrabji-app.ai.studio',
]);

if (process.env.APP_URL) {
  try {
    ALLOWED_ORIGINS.add(new URL(process.env.APP_URL).origin);
  } catch {
    // Ignore malformed APP_URL
  }
}

const VALID_CEILING_ELEMENT_TYPES = new Set([
  'lighting_junction',
  'fan_junction',
  'ac_pipe',
  'satellite_pipe',
  'camera_pipe',
  'data_pipe',
  'panel_drop',
  'chandeliers',
  'spotlight',
  'led_strip',
  'switch_1gang',
  'switch_2gang',
  'switch_3gang',
  'switch_twoway',
  'socket_13a',
  'socket_ac',
  'exhaust_fan',
  'smoke_detector',
  'speaker_ceiling',
]);

const VALID_CATEGORIES = new Set([
  'lighting',
  'breakers_panel',
  'sockets_switches',
  'motors_pumps',
  'hvac_splits',
  'generator_ats',
  'solar',
  'earthing_shock',
  'network_cctv',
  'appliances',
]);

function isAllowedOrigin(origin: string | undefined): boolean {
  if (!origin) return false;
  if (ALLOWED_ORIGINS.has(origin)) return true;
  try {
    const parsed = new URL(origin);
    return parsed.hostname.endsWith('.run.app');
  } catch {
    return false;
  }
}

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Number(Math.max(min, Math.min(max, n)).toFixed(2));
}

function cleanStringArray(arr: unknown, maxItems = 8, maxLen = 220): string[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .map((x) => (typeof x === 'string' ? x.trim().slice(0, maxLen) : ''))
    .filter(Boolean)
    .slice(0, maxItems);
}

const FAULT_AI_MODEL = 'gemini-3.5-flash-lite';
const CEILING_AI_MODEL = 'gemini-helium';

function extractJsonObject(rawText: string): Record<string, unknown> {
  const trimmed = rawText.trim();
  if (!trimmed) {
    const err = new Error('EMPTY_MODEL_OUTPUT');
    err.name = 'BadModelOutputError';
    throw err;
  }
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    const parsed = JSON.parse(candidate);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('NOT_OBJECT');
    }
    return parsed as Record<string, unknown>;
  } catch {
    const err = new Error('INVALID_JSON_OUTPUT');
    err.name = 'BadModelOutputError';
    throw err;
  }
}

function isRetryableGeminiError(err: unknown): boolean {
  const raw = err instanceof Error ? `${err.name} ${err.message}` : String(err ?? '');
  if (
    raw.includes('API_KEY_INVALID') ||
    raw.includes('PERMISSION_DENIED') ||
    raw.includes('INVALID_ARGUMENT') ||
    raw.includes('NOT_FOUND') ||
    /\b(400|401|403|404)\b/.test(raw)
  ) {
    return false;
  }
  return (
    raw.includes('RESOURCE_EXHAUSTED') ||
    raw.includes('UNAVAILABLE') ||
    raw.includes('DEADLINE_EXCEEDED') ||
    raw.includes('ECONNRESET') ||
    raw.includes('ETIMEDOUT') ||
    raw.includes('fetch failed') ||
    raw.includes('BadModelOutputError') ||
    /\b(429|500|502|503|504)\b/.test(raw)
  );
}

async function withGeminiRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt >= maxRetries || !isRetryableGeminiError(err)) {
        throw err;
      }
      const delayMs = 700 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastErr;
}

function getFriendlyGeminiError(err: unknown, routeTag: string, modelName: string): {
  status: number;
  code: string;
  message: string;
  retryable: boolean;
} {
  const raw = err instanceof Error ? `${err.name}: ${err.message}` : String(err ?? '');
  console.error(`[AI:${routeTag}] model=${modelName}`, raw.slice(0, 500));

  if (raw.includes('API_KEY_INVALID') || raw.includes('API key not valid') || raw.includes('PERMISSION_DENIED') || /\b(401|403)\b/.test(raw)) {
    return {
      status: 503,
      code: 'INVALID_KEY',
      message: 'مفتاح الذكاء الاصطناعي غير صالح أو لا يملك صلاحية — راجع المفتاح من Settings > Secrets على السيرفر.',
      retryable: false,
    };
  }
  if (raw.includes('NOT_FOUND') || /\b404\b/.test(raw)) {
    return {
      status: 502,
      code: 'MODEL_NOT_FOUND',
      message: `تعذّر العثور على موديل الذكاء الاصطناعي (${modelName}) — تحقق من اسم الموديل المتاح لحسابك.`,
      retryable: false,
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('quota') || /\b429\b/.test(raw)) {
    return {
      status: 429,
      code: 'QUOTA_EXCEEDED',
      message: 'تم تجاوز حصة أو حد الطلبات المؤقت لخدمة الذكاء الاصطناعي — انتظر دقيقة وأعد المحاولة.',
      retryable: true,
    };
  }
  if (raw.includes('INVALID_ARGUMENT') || /\b400\b/.test(raw)) {
    return {
      status: 400,
      code: 'BAD_REQUEST',
      message: 'الطلب المرسل لخدمة الذكاء الاصطناعي غير مقبول — جرّب صياغة أقصر أو أوضح.',
      retryable: false,
    };
  }
  if (raw.includes('BadModelOutputError')) {
    return {
      status: 502,
      code: 'BAD_MODEL_OUTPUT',
      message: 'رد الذكاء الاصطناعي وصل بصيغة غير مكتملة — اضغط إعادة المحاولة.',
      retryable: true,
    };
  }
  if (raw.includes('DEADLINE_EXCEEDED') || raw.includes('ETIMEDOUT') || raw.includes('AbortError') || /\b504\b/.test(raw)) {
    return {
      status: 504,
      code: 'TIMEOUT',
      message: 'انتهى وقت انتظار رد الذكاء الاصطناعي — تحقق من سرعة الإنترنت وأعد المحاولة.',
      retryable: true,
    };
  }
  return {
    status: 502,
    code: 'UPSTREAM_ERROR',
    message: 'تعذّر الاتصال بخدمة الذكاء الاصطناعي حالياً — تحقق من الإنترنت وأعد المحاولة.',
    retryable: true,
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Scoped CORS for Capacitor Android APK & hosted app origins on /api/*
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (isAllowedOrigin(origin) && origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Max-Age', '86400');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      aiConfigured: Boolean(process.env.GEMINI_API_KEY),
      pushConfigured: Boolean((process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim()),
      model: FAULT_AI_MODEL,
      ceilingModel: CEILING_AI_MODEL,
    });
  });

  // 1) Ceiling sketch/plan photo -> editable rooms & electrical elements
  app.post('/api/ceiling-analyze', async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          code: 'MISSING_KEY',
          retryable: false,
          error: 'مفتاح الذكاء الاصطناعي غير مضبوط على السيرفر — أضفه في Settings > Secrets.',
        });
        return;
      }

      const imageDataUrl = req.body?.imageDataUrl;
      if (typeof imageDataUrl !== 'string' || !imageDataUrl.trim()) {
        res.status(400).json({ error: 'الرجاء رفع صورة صالحة لمخطط السقف.' });
        return;
      }

      const match = imageDataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i);
      if (!match) {
        res.status(400).json({ error: 'صيغة الصورة غير مدعومة (استخدم JPG أو PNG أو WebP).' });
        return;
      }

      const mimeType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
      const base64Data = match[2].replace(/\s+/g, '');
      if (base64Data.length > 10 * 1024 * 1024) {
        res.status(413).json({ error: 'حجم الصورة كبير جداً، جرّب صورة أصغر.' });
        return;
      }

      const parsed = await withGeminiRetry(async () => {
        const interaction = await geminiClient.interactions.create({
          model: CEILING_AI_MODEL,
          store: false,
          generation_config: { thinking_level: 'low' },
          system_instruction:
            'You are an expert Iraqi residential electrical engineer reading a hand-drawn or architectural ceiling floor plan. ' +
            'Extract rooms in meters (starting near xM=0.5, yM=0.5, arranged cleanly without overlap, typical room 3m to 8m) ' +
            'and electrical ceiling points placed inside those rooms. Use clear Arabic room names (e.g. صالة، مطبخ، غرفة نوم، ممر، حمام). ' +
            'Only use allowed element types: lighting_junction, fan_junction, ac_pipe, satellite_pipe, camera_pipe, data_pipe, panel_drop, spotlight, chandeliers, switch_1gang, socket_13a, exhaust_fan. ' +
            'If dimensions are unreadable, estimate sensible Iraqi home dimensions. Return valid JSON matching the schema.',
        input: [
          {
            type: 'image',
            mime_type: mimeType,
            data: base64Data,
          },
          {
            type: 'text',
            text: 'حلّل صورة مخطط السقف أو الرسم الورقي واستخرج الغرف (بالمتر) ونقاط الكهرباء والإنارة والسبلت والمراوح والتأسيسات الظاهرة فيها.',
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              rooms: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    nameAr: { type: 'string' },
                    xM: { type: 'number' },
                    yM: { type: 'number' },
                    widthM: { type: 'number' },
                    lengthM: { type: 'number' },
                  },
                  required: ['nameAr', 'xM', 'yM', 'widthM', 'lengthM'],
                },
              },
              elements: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    type: { type: 'string' },
                    label: { type: 'string' },
                    xM: { type: 'number' },
                    yM: { type: 'number' },
                  },
                  required: ['type', 'label', 'xM', 'yM'],
                },
              },
            },
            required: ['rooms', 'elements'],
          },
        },
        });
        return extractJsonObject(interaction.output_text || '') as {
          rooms?: Array<Record<string, unknown>>;
          elements?: Array<Record<string, unknown>>;
        };
      });

      const rooms = (Array.isArray(parsed.rooms) ? parsed.rooms : [])
        .slice(0, 16)
        .map((r, idx) => ({
          id: `rm_ai_${Date.now()}_${idx}`,
          nameAr: typeof r.nameAr === 'string' && r.nameAr.trim() ? r.nameAr.trim().slice(0, 40) : `غرفة ${idx + 1}`,
          xM: clampNum(r.xM, 0, 40, 0.5 + idx * 4.2),
          yM: clampNum(r.yM, 0, 40, 0.5),
          widthM: clampNum(r.widthM, 1, 20, 4),
          lengthM: clampNum(r.lengthM, 1, 20, 4),
        }));

      const elements = (Array.isArray(parsed.elements) ? parsed.elements : [])
        .slice(0, 80)
        .map((el, idx) => {
          const t = typeof el.type === 'string' ? el.type.trim() : 'lighting_junction';
          const safeType = VALID_CEILING_ELEMENT_TYPES.has(t) ? t : 'lighting_junction';
          return {
            id: `el_ai_${Date.now()}_${idx}`,
            type: safeType,
            label: typeof el.label === 'string' && el.label.trim() ? el.label.trim().slice(0, 36) : 'نقطة',
            xM: clampNum(el.xM, 0, 45, 2),
            yM: clampNum(el.yM, 0, 45, 2),
          };
        });

      res.json({ rooms, elements });
    } catch (err) {
      const info = getFriendlyGeminiError(err, 'ceiling-analyze', CEILING_AI_MODEL);
      res.status(info.status).json({
        error: info.message,
        code: info.code,
        retryable: info.retryable,
      });
    }
  });

  // 2) Ask AI about an electrical fault in simple Iraqi Arabic
  app.post('/api/fault-ask', async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          code: 'MISSING_KEY',
          retryable: false,
          error: 'مفتاح الذكاء الاصطناعي غير مضبوط على السيرفر — أضفه في Settings > Secrets.',
        });
        return;
      }

      const rawQuestion = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
      if (rawQuestion.length < 3 || rawQuestion.length > 600) {
        res.status(400).json({
          code: 'INVALID_QUERY',
          retryable: false,
          error: 'اكتب وصف العطل (من 3 إلى 600 حرف) حتى نقدر نشخّصه لك.',
        });
        return;
      }

      const parsed = await withGeminiRetry(async () => {
        const interaction = await geminiClient.interactions.create({
          model: FAULT_AI_MODEL,
          store: false,
          generation_config: { thinking_level: 'minimal' },
          system_instruction:
            'أنت كهربائي عراقي خبير ومتمكن في تأسيسات المنازل واللوحات والسبلت والمولدة والطاقة الشمسية. ' +
            'أجب باللهجة العراقية المهنية الواضحة والبسيطة والمباشرة (بدون حشو أو مقدمات طويلة). ' +
            'إذا كان العطل يتعلق بصعقة أو قصر أو حرق أو قاطع رئيسي أو سلك منصهر أو لوحة، اجعل hasHazard=true وseverity="high". ' +
            'رتب الأسباب من الأكثر احتمالاً للأقل، واكتب خطوات فحص عملية آمنة (بالأفوميتر أو الفاحص) مع العلاج والأدوات والوقت التقريبي ونصيحة الوقاية. ' +
            'استخدم أحد التصنيفات التالية فقط لحقل category: lighting, breakers_panel, sockets_switches, motors_pumps, hvac_splits, generator_ats, solar, earthing_shock, network_cctv, appliances.',
          input: `العطل الذي يسأل عنه الفني: ${rawQuestion}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              category: { type: 'string' },
              severity: { type: 'string' },
              hasHazard: { type: 'boolean' },
              symptoms: { type: 'string' },
              causes: { type: 'array', items: { type: 'string' } },
              inspectionSteps: { type: 'array', items: { type: 'string' } },
              treatment: { type: 'array', items: { type: 'string' } },
              tools: { type: 'array', items: { type: 'string' } },
              estimatedTime: { type: 'string' },
              preventionTip: { type: 'string' },
            },
            required: [
              'name',
              'category',
              'severity',
              'hasHazard',
              'symptoms',
              'causes',
              'inspectionSteps',
              'treatment',
              'tools',
              'estimatedTime',
              'preventionTip',
            ],
          },
        },
        });
        return extractJsonObject(interaction.output_text || '');
      });

      const rawCat = typeof parsed.category === 'string' ? parsed.category.trim() : 'breakers_panel';
      const rawSev = typeof parsed.severity === 'string' ? parsed.severity.trim() : 'medium';

      res.json({
        name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim().slice(0, 120) : rawQuestion.slice(0, 80),
        category: VALID_CATEGORIES.has(rawCat) ? rawCat : 'breakers_panel',
        severity: rawSev === 'high' || rawSev === 'low' ? rawSev : 'medium',
        hasHazard: Boolean(parsed.hasHazard) || rawSev === 'high',
        symptoms: typeof parsed.symptoms === 'string' ? parsed.symptoms.trim().slice(0, 400) : rawQuestion,
        causes: cleanStringArray(parsed.causes, 6, 200),
        inspectionSteps: cleanStringArray(parsed.inspectionSteps, 7, 220),
        treatment: cleanStringArray(parsed.treatment, 6, 220),
        tools: cleanStringArray(parsed.tools, 8, 60),
        estimatedTime:
          typeof parsed.estimatedTime === 'string' && parsed.estimatedTime.trim()
            ? parsed.estimatedTime.trim().slice(0, 50)
            : '20–40 دقيقة',
        preventionTip:
          typeof parsed.preventionTip === 'string' ? parsed.preventionTip.trim().slice(0, 260) : '',
      });
    } catch (err) {
      const info = getFriendlyGeminiError(err, 'fault-ask', FAULT_AI_MODEL);
      res.status(info.status).json({
        error: info.message,
        code: info.code,
        retryable: info.retryable,
      });
    }
  });

  // =========================================================================
  // 3) Server-side Subscription Verification & QiCard Payment Adapter Routes
  // =========================================================================
  const FIREBASE_PROJECT_ID = (() => {
    try {
      const candidates = [
        path.resolve(__dirname, 'firebase-applet-config.json'),
        path.resolve(__dirname, '..', 'firebase-applet-config.json'),
      ];
      for (const cfgPath of candidates) {
        if (fs.existsSync(cfgPath)) {
          const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { projectId?: string };
          if (cfg.projectId) return cfg.projectId;
        }
      }
    } catch {
      // ignore
    }
    return process.env.FIREBASE_PROJECT_ID || 'kahrabji-1e6d6';
  })();

  const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'mohammednaserloti.1@gmail.com').toLowerCase();
  const PRIVILEGED_EMAILS = new Set([
    ADMIN_EMAIL,
    'mohammednaserloti@gmail.com',
    'mohammednaserloti.1@gmail.com',
  ]);
  const SUBS_DATA_DIR = path.resolve(__dirname, 'data');
  const SUBS_FILE = path.join(SUBS_DATA_DIR, 'subscriptions.json');

  interface ServerSubscriptionRecord {
    uid: string;
    email: string;
    displayName: string;
    role: 'electrician' | 'company' | 'homeowner';
    planId: 'electrician_trial' | 'electrician_pro' | 'company_monthly';
    status: 'none' | 'trial' | 'active' | 'expired' | 'pending_review';
    startedAt: number;
    expiresAt: number;
    trialUsed: boolean;
    provider: 'qicard' | 'manual' | 'trial';
    lastTransactionId?: string;
    updatedAt: number;
  }

  function loadSubsStore(): Record<string, ServerSubscriptionRecord> {
    try {
      if (!fs.existsSync(SUBS_FILE)) return {};
      return JSON.parse(fs.readFileSync(SUBS_FILE, 'utf8')) as Record<string, ServerSubscriptionRecord>;
    } catch {
      return {};
    }
  }

  function saveSubsStore(store: Record<string, ServerSubscriptionRecord>): void {
    try {
      if (!fs.existsSync(SUBS_DATA_DIR)) fs.mkdirSync(SUBS_DATA_DIR, { recursive: true });
      fs.writeFileSync(SUBS_FILE, JSON.stringify(store, null, 2), 'utf8');
    } catch (e) {
      console.error('Failed to persist subscriptions store:', e);
    }
  }

  // Cached Google SecureToken x509 certs for verifying Firebase ID tokens without firebase-admin IAM keys
  let cachedCerts: { map: Record<string, string>; expiresAt: number } = { map: {}, expiresAt: 0 };
  async function getGoogleCerts(): Promise<Record<string, string>> {
    if (Date.now() < cachedCerts.expiresAt && Object.keys(cachedCerts.map).length > 0) {
      return cachedCerts.map;
    }
    const resp = await fetch(
      'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
    );
    if (!resp.ok) throw new Error('Unable to fetch Firebase public certificates');
    const certs = (await resp.json()) as Record<string, string>;
    cachedCerts = { map: certs, expiresAt: Date.now() + 3600 * 1000 };
    return certs;
  }

  interface VerifiedAuthUser {
    uid: string;
    email: string;
    name: string;
    emailVerified: boolean;
  }

  async function verifyFirebaseBearerToken(req: Request): Promise<VerifiedAuthUser | null> {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
    const token = authHeader.slice(7).trim();
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    try {
      const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')) as {
        alg?: string;
        kid?: string;
      };
      if (header.alg !== 'RS256' || !header.kid) return null;
      const certs = await getGoogleCerts();
      const cert = certs[header.kid];
      if (!cert) return null;
      const verifier = crypto.createVerify('RSA-SHA256');
      verifier.update(`${parts[0]}.${parts[1]}`);
      verifier.end();
      const validSig = verifier.verify(cert, Buffer.from(parts[2], 'base64url'));
      if (!validSig) return null;

      const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {
        aud?: string;
        iss?: string;
        sub?: string;
        exp?: number;
        email?: string;
        name?: string;
        email_verified?: boolean;
      };
      const nowSec = Math.floor(Date.now() / 1000);
      if (
        payload.aud !== FIREBASE_PROJECT_ID ||
        payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}` ||
        !payload.sub ||
        typeof payload.exp !== 'number' ||
        payload.exp < nowSec
      ) {
        return null;
      }
      return {
        uid: payload.sub,
        email: String(payload.email || '').toLowerCase(),
        name: String(payload.name || '').slice(0, 80),
        emailVerified: Boolean(payload.email_verified),
      };
    } catch {
      return null;
    }
  }

  function normalizeSubStatus(rec: ServerSubscriptionRecord | undefined): ServerSubscriptionRecord | null {
    if (!rec) return null;
    if ((rec.status === 'active' || rec.status === 'trial') && rec.expiresAt <= Date.now()) {
      return { ...rec, status: 'expired' };
    }
    return rec;
  }

  app.get('/api/subscriptions/status', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!user) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول للتحقق من الاشتراك.' });
      return;
    }
    const store = loadSubsStore();
    let record = normalizeSubStatus(store[user.uid]);
    if (PRIVILEGED_EMAILS.has(user.email) && user.emailVerified) {
      const now = Date.now();
      record = {
        uid: user.uid,
        email: user.email,
        displayName: user.name || record?.displayName || 'المشرف',
        role: record?.role || 'electrician',
        planId: record?.role === 'company' ? 'company_monthly' : 'electrician_pro',
        status: 'active',
        startedAt: record?.startedAt || now,
        expiresAt: now + 3650 * 86400000,
        trialUsed: false,
        provider: 'manual',
        updatedAt: now,
      };
    }
    res.json({
      record,
      serverTime: Date.now(),
      qicardConfigured: Boolean(
        process.env.QICARD_MERCHANT_ID &&
          process.env.QICARD_SECRET_KEY &&
          process.env.QICARD_API_URL
      ),
    });
  });

  app.post('/api/subscriptions/start-trial', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!user) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول بحساب Google أولاً.' });
      return;
    }
    const store = loadSubsStore();
    const existing = store[user.uid];
    if (existing?.trialUsed) {
      res.status(409).json({ error: 'لقد استخدمت الفترة التجريبية المجانية مسبقاً لهذا الحساب.' });
      return;
    }
    const now = Date.now();
    const rec: ServerSubscriptionRecord = {
      uid: user.uid,
      email: user.email,
      displayName: user.name || user.email.split('@')[0] || 'كهربائي',
      role: 'electrician',
      planId: 'electrician_trial',
      status: 'trial',
      startedAt: now,
      expiresAt: now + 30 * 86400000,
      trialUsed: true,
      provider: 'trial',
      updatedAt: now,
    };
    store[user.uid] = rec;
    saveSubsStore(store);
    res.json({ record: rec });
  });

  app.post('/api/subscriptions/checkout', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!user) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول بحساب Google أولاً.' });
      return;
    }
    const planId = req.body?.planId;
    const role = req.body?.role;
    const PLAN_PRICES_IQD: Record<string, number> = {
      electrician_pro: 2000,
      company_monthly: 10000,
    };
    if (
      (planId !== 'electrician_pro' && planId !== 'company_monthly') ||
      (role !== 'electrician' && role !== 'company') ||
      (planId === 'electrician_pro' && role !== 'electrician') ||
      (planId === 'company_monthly' && role !== 'company')
    ) {
      res.status(400).json({ error: 'خطة الاشتراك لا تطابق نوع حسابك.' });
      return;
    }
    const amountIqd = PLAN_PRICES_IQD[planId];

    const qicardReady = Boolean(
      process.env.QICARD_MERCHANT_ID &&
        process.env.QICARD_SECRET_KEY &&
        process.env.QICARD_API_URL
    );

    const store = loadSubsStore();
    const txId = `qi_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const prev = store[user.uid];
    const now = Date.now();

    if (!qicardReady) {
      // Queue for manual approval until live QiCard credentials are configured
      const pendingRec: ServerSubscriptionRecord = {
        uid: user.uid,
        email: user.email,
        displayName: user.name || prev?.displayName || 'مستخدم',
        role,
        planId,
        status: 'pending_review',
        startedAt: prev?.startedAt || now,
        expiresAt: prev?.expiresAt || 0,
        trialUsed: Boolean(prev?.trialUsed),
        provider: 'manual',
        lastTransactionId: txId,
        updatedAt: now,
      };
      store[user.uid] = pendingRec;
      saveSubsStore(store);
      res.json({
        mode: 'pending_manual',
        transactionId: txId,
        amountIqd,
        record: pendingRec,
        messageAr:
          `تم تسجيل طلب الاشتراك (${amountIqd.toLocaleString()} د.ع شهرياً) وهو بانتظار التفعيل من المشرف لحين ربط بوابة كي كارد المباشرة.`,
      });
      return;
    }

    // QiCard live adapter placeholder: replace endpoint payload with official QiCard merchant docs
    res.json({
      mode: 'unconfigured',
      transactionId: txId,
      amountIqd,
      messageAr: 'تم استلام إعدادات كي كارد — يرجى استكمال ربط مسار بوابة الدفع حسب وثائق كي كارد الرسمية.',
    });
  });

  app.post('/api/subscriptions/webhook/qicard', (req: Request, res: Response) => {
    const secret = process.env.QICARD_WEBHOOK_SECRET;
    if (!secret) {
      res.status(503).json({ error: 'Webhook secret not configured' });
      return;
    }
    const sigHeader = String(req.headers['x-qicard-signature'] || '');
    const rawPayload = JSON.stringify(req.body || {});
    const expected = crypto.createHmac('sha256', secret).update(rawPayload).digest('hex');
    const a = Buffer.from(sigHeader);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(401).json({ error: 'Invalid signature' });
      return;
    }
    const uid = typeof req.body?.uid === 'string' ? req.body.uid : '';
    const planId = req.body?.planId === 'company_monthly' ? 'company_monthly' : 'electrician_pro';
    const paid = req.body?.status === 'paid';
    if (uid && paid) {
      const store = loadSubsStore();
      const prev = store[uid];
      const now = Date.now();
      store[uid] = {
        uid,
        email: prev?.email || '',
        displayName: prev?.displayName || 'مشترك',
        role: planId === 'company_monthly' ? 'company' : 'electrician',
        planId,
        status: 'active',
        startedAt: now,
        expiresAt: Math.max(now, prev?.expiresAt || 0) + 30 * 86400000,
        trialUsed: Boolean(prev?.trialUsed),
        provider: 'qicard',
        lastTransactionId: String(req.body?.transactionId || ''),
        updatedAt: now,
      };
      saveSubsStore(store);
    }
    res.json({ ok: true });
  });

  app.get('/api/subscriptions/admin-list', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!user || !PRIVILEGED_EMAILS.has(user.email) || !user.emailVerified) {
      res.status(403).json({ error: 'غير مصرح.' });
      return;
    }
    const store = loadSubsStore();
    const items = Object.values(store)
      .map((r) => normalizeSubStatus(r)!)
      .sort((a, b) => b.updatedAt - a.updatedAt);
    res.json({ items });
  });

  app.post('/api/subscriptions/admin-update', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!user || !PRIVILEGED_EMAILS.has(user.email) || !user.emailVerified) {
      res.status(403).json({ error: 'غير مصرح.' });
      return;
    }
    const targetUid = typeof req.body?.uid === 'string' ? req.body.uid : '';
    const action = req.body?.action;
    if (!targetUid || (action !== 'activate_30d' && action !== 'expire' && action !== 'reject')) {
      res.status(400).json({ error: 'طلب غير صالح.' });
      return;
    }
    const store = loadSubsStore();
    const prev = store[targetUid];
    if (!prev) {
      res.status(404).json({ error: 'المستخدم غير موجود.' });
      return;
    }
    const now = Date.now();
    const next: ServerSubscriptionRecord = {
      ...prev,
      status: action === 'activate_30d' ? 'active' : 'expired',
      expiresAt:
        action === 'activate_30d' ? Math.max(now, prev.expiresAt || 0) + 30 * 86400000 : 0,
      updatedAt: now,
    };
    store[targetUid] = next;
    saveSubsStore(store);
    res.json({ record: next });
  });

  // =========================================================================
  // 4) Firebase Admin SDK Push Notifications (FCM)
  // =========================================================================
  const FIREBASE_DB_ID = (() => {
    try {
      const candidates = [
        path.resolve(__dirname, 'firebase-applet-config.json'),
        path.resolve(__dirname, '..', 'firebase-applet-config.json'),
      ];
      for (const cfgPath of candidates) {
        if (fs.existsSync(cfgPath)) {
          const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { firestoreDatabaseId?: string };
          if (cfg.firestoreDatabaseId) return cfg.firestoreDatabaseId.trim();
        }
      }
    } catch {
      // ignore
    }
    return '(default)';
  })();

  function escapeLiteralControlCharsInJsonStrings(input: string): string {
    let out = '';
    let inString = false;
    let escaped = false;
    for (let i = 0; i < input.length; i += 1) {
      const ch = input[i];
      if (!inString) {
        if (ch === '"') inString = true;
        out += ch;
        continue;
      }
      if (escaped) {
        out += ch;
        escaped = false;
        continue;
      }
      if (ch === '\\') {
        out += ch;
        escaped = true;
        continue;
      }
      if (ch === '"') {
        inString = false;
        out += ch;
        continue;
      }
      if (ch === '\n') {
        out += '\\n';
      } else if (ch === '\r') {
        out += '\\r';
      } else if (ch === '\t') {
        out += '\\t';
      } else {
        out += ch;
      }
    }
    return out;
  }

  function tryParseServiceAccountString(
    input: string
  ): (ServiceAccount & { project_id?: string; client_email?: string; private_key?: string }) | null {
    const normalizeAndReturn = (val: unknown) => {
      if (typeof val === 'string') {
        const inner = JSON.parse(val);
        return inner && typeof inner === 'object' && !Array.isArray(inner) ? inner : null;
      }
      return val && typeof val === 'object' && !Array.isArray(val) ? val : null;
    };

    try {
      return normalizeAndReturn(JSON.parse(input));
    } catch {
      // try escaping literal control chars inside string literals
    }
    try {
      return normalizeAndReturn(JSON.parse(escapeLiteralControlCharsInJsonStrings(input)));
    } catch {
      return null;
    }
  }

  function parseServiceAccountJson(
    rawInput: string
  ): (ServiceAccount & { project_id?: string; client_email?: string; private_key?: string }) {
    let candidate = rawInput.replace(/^\uFEFF/, '').trim();
    // Normalize accidental curly/smart quotes from mobile/document copy-paste
    candidate = candidate.replace(/[\u201C\u201D]/g, '"').replace(/[\u2018\u2019]/g, "'");

    // 1) Direct parse (covers normal JSON and double-encoded JSON string)
    let parsed = tryParseServiceAccountString(candidate);
    if (parsed) return parsed;

    // 2) Strip accidental wrapping quotes ('{...}' or "{...}")
    if (
      (candidate.startsWith('"') && candidate.endsWith('"')) ||
      (candidate.startsWith("'") && candidate.endsWith("'"))
    ) {
      const unwrapped = candidate.slice(1, -1).trim();
      parsed = tryParseServiceAccountString(unwrapped);
      if (parsed) return parsed;
      // Handle shell-escaped quotes inside wrapped string (\"type\": ...)
      if (unwrapped.includes('\\"')) {
        parsed = tryParseServiceAccountString(unwrapped.replace(/\\"/g, '"'));
        if (parsed) return parsed;
      }
    }

    // 3) Handle backslash-escaped JSON pasted without outer quotes ({\"type\":...})
    if (candidate.startsWith('{\\"') || (candidate.includes('\\"type\\"') && !candidate.includes('"type"'))) {
      const unescaped = candidate.replace(/\\"/g, '"').replace(/\\\\n/g, '\\n');
      parsed = tryParseServiceAccountString(unescaped);
      if (parsed) return parsed;
    }

    // 4) Handle trailing commas or missing outer braces fallback not safe — check Base64
    if (!candidate.startsWith('{') && /^[A-Za-z0-9+/=\s_-]+$/.test(candidate) && candidate.length > 100) {
      try {
        const decoded = Buffer.from(candidate.replace(/\s+/g, ''), 'base64').toString('utf8').trim();
        if (decoded.startsWith('{')) {
          parsed = tryParseServiceAccountString(decoded);
          if (parsed) return parsed;
        }
      } catch {
        // ignore base64 decode failure
      }
    }

    // 5) Final attempt: throw descriptive non-secret JSON error
    throw new Error(
      `Invalid FIREBASE_SERVICE_ACCOUNT_JSON format (length=${candidate.length}, startsWithBrace=${candidate.startsWith('{')}, endsWithBrace=${candidate.endsWith('}')})`
    );
  }

  let cachedAdminServices: {
    app: FirebaseAdminApp;
    db: Firestore;
    messaging: Messaging;
  } | null = null;
  let adminInitError: string | null = null;
  let lastLoggedAdminErrorKey: string | null = null;

  function getFirebaseAdminServices(): {
    app: FirebaseAdminApp;
    db: Firestore;
    messaging: Messaging;
  } | null {
    if (cachedAdminServices) return cachedAdminServices;
    const raw = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
    if (!raw) {
      adminInitError = 'MISSING_ENV';
      return null;
    }
    try {
      const parsed = parseServiceAccountJson(raw);
      const projectId = (parsed.projectId || parsed.project_id || FIREBASE_PROJECT_ID || '').trim();
      const clientEmail = (parsed.clientEmail || parsed.client_email || '').trim();
      const rawKey = parsed.privateKey || parsed.private_key || '';
      const privateKey = typeof rawKey === 'string' ? rawKey.replace(/\\n/g, '\n') : '';

      if (!projectId || !clientEmail || !privateKey) {
        adminInitError = 'INCOMPLETE_SERVICE_ACCOUNT';
        return null;
      }

      const app = getApps().length
        ? getApp()
        : initializeApp({
            credential: cert({
              projectId,
              clientEmail,
              privateKey,
            }),
            projectId,
          });
      const db =
        FIREBASE_DB_ID && FIREBASE_DB_ID !== '(default)'
          ? getFirestore(app, FIREBASE_DB_ID)
          : getFirestore(app);
      const messaging = getMessaging(app);
      adminInitError = null;
      lastLoggedAdminErrorKey = null;
      cachedAdminServices = { app, db, messaging };
      return cachedAdminServices;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'INIT_ERROR';
      adminInitError = msg;
      const errKey = `${raw.length}:${msg}`;
      if (lastLoggedAdminErrorKey !== errKey) {
        lastLoggedAdminErrorKey = errKey;
        console.error('[FCM] Failed to initialize Firebase Admin SDK:', msg.slice(0, 200));
      }
      return null;
    }
  }

  interface SendPushOptions {
    title: string;
    body: string;
    url?: string;
    tag?: string;
    data?: Record<string, string>;
  }

  async function sendPushNotificationToUser(
    targetUid: string,
    opts: SendPushOptions
  ): Promise<{
    configured: boolean;
    totalTokens: number;
    sentCount: number;
    failedCount: number;
    removedCount: number;
    error?: string;
  }> {
    const services = getFirebaseAdminServices();
    if (!services) {
      return {
        configured: false,
        totalTokens: 0,
        sentCount: 0,
        failedCount: 0,
        removedCount: 0,
        error:
          adminInitError === 'MISSING_ENV'
            ? 'متغير البيئة FIREBASE_SERVICE_ACCOUNT_JSON غير مضبوط على السيرفر.'
            : 'تعذر قراءة مفتاح حساب الخدمة FIREBASE_SERVICE_ACCOUNT_JSON — تأكد من نسخ محتوى JSON كاملاً بشكل صحيح.',
      };
    }

    const safeUid = targetUid.trim();
    if (!safeUid || !/^[a-zA-Z0-9_-]{1,128}$/.test(safeUid)) {
      return {
        configured: true,
        totalTokens: 0,
        sentCount: 0,
        failedCount: 0,
        removedCount: 0,
        error: 'معرّف المستخدم غير صالح.',
      };
    }

    const tokensSnap = await services.db
      .collection('users')
      .doc(safeUid)
      .collection('fcmTokens')
      .limit(25)
      .get();

    const entries = tokensSnap.docs
      .map((d) => {
        const data = d.data() || {};
        return {
          id: d.id,
          token: String(data.token || '').trim(),
          platform: String(data.platform || 'web').trim().toLowerCase(),
        };
      })
      .filter((item) => item.token.length >= 10);

    if (entries.length === 0) {
      return {
        configured: true,
        totalTokens: 0,
        sentCount: 0,
        failedCount: 0,
        removedCount: 0,
      };
    }

    const safeUrl =
      typeof opts.url === 'string' && opts.url.startsWith('/') ? opts.url : '/';
    const cleanTitle = opts.title.trim().slice(0, 120) || 'كهربجي';
    const cleanBody = opts.body.trim().slice(0, 400) || 'لديك إشعار جديد';
    const cleanTag = (opts.tag || 'kahrabji-push').trim().slice(0, 64);

    const extraData: Record<string, string> = {};
    if (opts.data) {
      for (const [k, v] of Object.entries(opts.data)) {
        if (typeof v === 'string') {
          extraData[k.slice(0, 40)] = v.slice(0, 200);
        }
      }
    }

    const androidEntries = entries.filter((e) => e.platform === 'android');
    const webEntries = entries.filter((e) => e.platform !== 'android');
    const sharedData = {
      ...extraData,
      title: cleanTitle,
      body: cleanBody,
      url: safeUrl,
      tag: cleanTag,
    };

    let sentCount = 0;
    let failedCount = 0;
    const staleDeletes: Promise<unknown>[] = [];

    const collectInvalid = (
      group: typeof entries,
      responses: Array<{ success: boolean; error?: { code?: string } }>
    ) => {
      responses.forEach((r, idx) => {
        if (!r.success && r.error) {
          const code = r.error.code || '';
          if (
            code === 'messaging/registration-token-not-registered' ||
            code === 'messaging/invalid-registration-token' ||
            code === 'messaging/invalid-argument'
          ) {
            const entry = group[idx];
            if (entry) {
              staleDeletes.push(
                services.db
                  .collection('users')
                  .doc(safeUid)
                  .collection('fcmTokens')
                  .doc(entry.id)
                  .delete()
                  .catch(() => undefined)
              );
            }
          }
        }
      });
    };

    if (androidEntries.length > 0) {
      const resp = await services.messaging.sendEachForMulticast({
        tokens: androidEntries.map((e) => e.token),
        notification: { title: cleanTitle, body: cleanBody },
        data: sharedData,
        android: {
          priority: 'high',
          notification: {
            icon: 'ic_stat_notification',
            color: '#06b6d4',
            channelId: 'kahrabji_alerts',
            sound: 'default',
            defaultVibrateTimings: true,
          },
        },
      });
      sentCount += resp.successCount;
      failedCount += resp.failureCount;
      collectInvalid(androidEntries, resp.responses);
    }

    if (webEntries.length > 0) {
      const resp = await services.messaging.sendEachForMulticast({
        tokens: webEntries.map((e) => e.token),
        notification: { title: cleanTitle, body: cleanBody },
        data: sharedData,
        webpush: {
          headers: { Urgency: 'high' },
          notification: {
            title: cleanTitle,
            body: cleanBody,
            icon: '/icon-192.png',
            badge: '/notification-badge-96.png',
            dir: 'rtl',
            lang: 'ar',
            tag: cleanTag,
          },
          fcmOptions: { link: safeUrl },
        },
      });
      sentCount += resp.successCount;
      failedCount += resp.failureCount;
      collectInvalid(webEntries, resp.responses);
    }

    if (staleDeletes.length > 0) {
      await Promise.allSettled(staleDeletes);
    }

    return {
      configured: true,
      totalTokens: entries.length,
      sentCount,
      failedCount,
      removedCount: staleDeletes.length,
    };
  }

  app.get('/api/notifications/status', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!user) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول أولاً.' });
      return;
    }
    const configured = Boolean(getFirebaseAdminServices());
    res.json({
      configured,
      reason: configured ? null : adminInitError,
    });
  });

  app.post('/api/notifications/test-self', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!user) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول أولاً لإرسال إشعار تجريبي.' });
      return;
    }
    try {
      const result = await sendPushNotificationToUser(user.uid, {
        title: 'كهربجي — إشعار تجريبي',
        body: 'الإشعارات الفورية شغالة بنجاح على جهازك ✓',
        url: '/',
        tag: `kahrabji-test-${Date.now()}`,
      });
      if (!result.configured) {
        res.status(503).json({
          ok: false,
          code: 'PUSH_NOT_CONFIGURED',
          error:
            result.error ||
            'مفتاح حساب الخدمة (FIREBASE_SERVICE_ACCOUNT_JSON) غير مضبوط على السيرفر.',
        });
        return;
      }
      if (result.totalTokens === 0) {
        res.status(404).json({
          ok: false,
          code: 'NO_TOKENS',
          error: 'ماكو أي جهاز مسجّل لحسابك بعد — فعّل مفتاح الإشعارات أولاً ثم جرّب مرة ثانية.',
        });
        return;
      }
      if (result.sentCount === 0) {
        res.status(502).json({
          ok: false,
          code: 'SEND_FAILED',
          sentCount: 0,
          failedCount: result.failedCount,
          removedCount: result.removedCount,
          error: 'تعذر تسليم الإشعار للأجهزة المسجّلة — أعد تفعيل الإشعارات على جهازك وحاول مجدداً.',
        });
        return;
      }
      res.json({
        ok: true,
        sentCount: result.sentCount,
        failedCount: result.failedCount,
        removedCount: result.removedCount,
        message: `تم إرسال الإشعار التجريبي إلى ${result.sentCount} جهاز ✓`,
      });
    } catch (err) {
      console.error('[FCM:test-self]', err instanceof Error ? err.message : String(err));
      res.status(500).json({
        ok: false,
        error: 'حدث خطأ أثناء إرسال الإشعار التجريبي من السيرفر.',
      });
    }
  });

  app.post('/api/notifications/send-user', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!user || !PRIVILEGED_EMAILS.has(user.email) || !user.emailVerified) {
      res.status(403).json({ error: 'غير مصرح بإرسال إشعارات لمستخدمين آخرين.' });
      return;
    }
    const targetUid = typeof req.body?.targetUid === 'string' ? req.body.targetUid.trim() : '';
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
    const url = typeof req.body?.url === 'string' ? req.body.url.trim() : '/';
    if (!targetUid || !title || !body) {
      res.status(400).json({ error: 'البيانات غير مكتملة (targetUid, title, body).' });
      return;
    }
    try {
      const result = await sendPushNotificationToUser(targetUid, {
        title,
        body,
        url,
        tag: typeof req.body?.tag === 'string' ? req.body.tag : undefined,
      });
      if (!result.configured) {
        res.status(503).json({ ok: false, error: result.error });
        return;
      }
      res.json({ ok: true, ...result });
    } catch (err) {
      console.error('[FCM:send-user]', err instanceof Error ? err.message : String(err));
      res.status(500).json({ ok: false, error: 'تعذر إرسال الإشعار للمستخدم.' });
    }
  });

  // Admin Broadcast Notifications with hourly spam limit & Firestore logging
  const MAX_BROADCASTS_PER_HOUR = (() => {
    const n = Number(process.env.NOTIFICATION_MAX_PER_HOUR);
    if (Number.isFinite(n) && n >= 1 && n <= 30) return Math.floor(n);
    return 5;
  })();
  const ONE_HOUR_MS = 60 * 60 * 1000;
  const VALID_BROADCAST_TARGETS = new Set([
    'all',
    'electrician',
    'company',
    'homeowner',
    'governorate',
  ]);
  const ROLE_TARGET_LABELS_AR: Record<string, string> = {
    all: 'الكل',
    electrician: 'الكهربائيون',
    company: 'الشركات',
    homeowner: 'أصحاب البيوت',
  };

  function getTargetLabelAr(targetType: string, governorate: string): string {
    if (targetType === 'governorate') return `محافظة ${governorate}`;
    return ROLE_TARGET_LABELS_AR[targetType] || 'الكل';
  }

  async function getHourlyBroadcastUsage(db: Firestore): Promise<{
    used: number;
    limit: number;
    remaining: number;
    retryAfterMinutes: number;
  }> {
    const sinceMs = Date.now() - ONE_HOUR_MS;
    const snap = await db
      .collection('notification_logs')
      .where('createdAtMs', '>=', sinceMs)
      .orderBy('createdAtMs', 'asc')
      .limit(MAX_BROADCASTS_PER_HOUR + 5)
      .get();
    const used = snap.size;
    const remaining = Math.max(0, MAX_BROADCASTS_PER_HOUR - used);
    let retryAfterMinutes = 0;
    if (remaining === 0 && snap.docs.length > 0) {
      const oldestMs = Number(snap.docs[0].data()?.createdAtMs || Date.now());
      retryAfterMinutes = Math.max(1, Math.ceil((oldestMs + ONE_HOUR_MS - Date.now()) / 60000));
    }
    return { used, limit: MAX_BROADCASTS_PER_HOUR, remaining, retryAfterMinutes };
  }

  interface BroadcastTokenTarget {
    uid: string;
    tokenId: string;
    token: string;
    platform: string;
  }

  async function resolveBroadcastTargets(
    db: Firestore,
    targetType: string,
    governorate: string
  ): Promise<{
    matchedUserCount: number;
    recipientUserCount: number;
    tokens: BroadcastTokenTarget[];
  }> {
    const usersSnap = await db.collection('users').limit(500).get();
    const cleanGov = governorate.trim();
    const matchedUids = usersSnap.docs
      .filter((docSnap) => {
        const data = docSnap.data() || {};
        if (targetType === 'all') return true;
        if (targetType === 'governorate') {
          return String(data.governorate || '').trim() === cleanGov;
        }
        return String(data.role || '').trim() === targetType;
      })
      .map((docSnap) => docSnap.id);

    const tokens: BroadcastTokenTarget[] = [];
    let recipientUserCount = 0;
    const chunkSize = 15;
    for (let i = 0; i < matchedUids.length; i += chunkSize) {
      const slice = matchedUids.slice(i, i + chunkSize);
      const results = await Promise.all(
        slice.map(async (uid) => {
          const tokSnap = await db
            .collection('users')
            .doc(uid)
            .collection('fcmTokens')
            .limit(10)
            .get();
          const userTokens = tokSnap.docs
            .map((td) => {
              const tdData = td.data() || {};
              return {
                uid,
                tokenId: td.id,
                token: String(tdData.token || '').trim(),
                platform: String(tdData.platform || 'web').trim().toLowerCase(),
              };
            })
            .filter((t) => t.token.length >= 10);
          return userTokens;
        })
      );
      for (const userTokens of results) {
        if (userTokens.length > 0) {
          recipientUserCount += 1;
          tokens.push(...userTokens);
        }
      }
    }

    return {
      matchedUserCount: matchedUids.length,
      recipientUserCount,
      tokens,
    };
  }

  app.get('/api/notifications/logs', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!user || !PRIVILEGED_EMAILS.has(user.email) || !user.emailVerified) {
      res.status(403).json({ error: 'غير مصرح — هذه الشاشة للمشرفين فقط.' });
      return;
    }
    const services = getFirebaseAdminServices();
    if (!services) {
      res.status(503).json({
        error:
          adminInitError === 'MISSING_ENV'
            ? 'متغير البيئة FIREBASE_SERVICE_ACCOUNT_JSON غير مضبوط على السيرفر.'
            : 'تعذر قراءة مفتاح حساب الخدمة FIREBASE_SERVICE_ACCOUNT_JSON.',
      });
      return;
    }
    try {
      const [logsSnap, quota] = await Promise.all([
        services.db
          .collection('notification_logs')
          .orderBy('createdAtMs', 'desc')
          .limit(30)
          .get(),
        getHourlyBroadcastUsage(services.db),
      ]);
      const items = logsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
      res.json({ items, quota });
    } catch (err) {
      console.error('[FCM:logs]', err instanceof Error ? err.message : String(err));
      res.status(500).json({ error: 'تعذر تحميل سجل الإشعارات المرسلة.' });
    }
  });

  app.post('/api/notifications/broadcast-preview', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!user || !PRIVILEGED_EMAILS.has(user.email) || !user.emailVerified) {
      res.status(403).json({ error: 'غير مصرح — هذه الشاشة للمشرفين فقط.' });
      return;
    }
    const services = getFirebaseAdminServices();
    if (!services) {
      res.status(503).json({
        error:
          adminInitError === 'MISSING_ENV'
            ? 'متغير البيئة FIREBASE_SERVICE_ACCOUNT_JSON غير مضبوط على السيرفر.'
            : 'تعذر قراءة مفتاح حساب الخدمة FIREBASE_SERVICE_ACCOUNT_JSON.',
      });
      return;
    }

    const targetType = typeof req.body?.targetType === 'string' ? req.body.targetType.trim() : '';
    const governorate =
      typeof req.body?.governorate === 'string' ? req.body.governorate.trim().slice(0, 40) : '';
    if (!VALID_BROADCAST_TARGETS.has(targetType)) {
      res.status(400).json({ error: 'الفئة المستهدفة غير صالحة.' });
      return;
    }
    if (targetType === 'governorate' && !governorate) {
      res.status(400).json({ error: 'اختر المحافظة المستهدفة أولاً.' });
      return;
    }

    try {
      const [targets, quota] = await Promise.all([
        resolveBroadcastTargets(services.db, targetType, governorate),
        getHourlyBroadcastUsage(services.db),
      ]);
      res.json({
        targetType,
        governorate: targetType === 'governorate' ? governorate : '',
        targetLabelAr: getTargetLabelAr(targetType, governorate),
        matchedUserCount: targets.matchedUserCount,
        recipientUserCount: targets.recipientUserCount,
        tokenCount: targets.tokens.length,
        quota,
      });
    } catch (err) {
      console.error('[FCM:broadcast-preview]', err instanceof Error ? err.message : String(err));
      res.status(500).json({ error: 'تعذر حساب عدد المستلمين حالياً.' });
    }
  });

  app.post('/api/notifications/broadcast-send', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!user || !PRIVILEGED_EMAILS.has(user.email) || !user.emailVerified) {
      res.status(403).json({ error: 'غير مصرح — هذه الشاشة للمشرفين فقط.' });
      return;
    }
    const services = getFirebaseAdminServices();
    if (!services) {
      res.status(503).json({
        error:
          adminInitError === 'MISSING_ENV'
            ? 'متغير البيئة FIREBASE_SERVICE_ACCOUNT_JSON غير مضبوط على السيرفر.'
            : 'تعذر قراءة مفتاح حساب الخدمة FIREBASE_SERVICE_ACCOUNT_JSON.',
      });
      return;
    }

    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 120) : '';
    const body = typeof req.body?.body === 'string' ? req.body.body.trim().slice(0, 400) : '';
    const targetType = typeof req.body?.targetType === 'string' ? req.body.targetType.trim() : '';
    const governorate =
      typeof req.body?.governorate === 'string' ? req.body.governorate.trim().slice(0, 40) : '';

    if (!title || title.length < 2) {
      res.status(400).json({ error: 'اكتب عنواناً واضحاً للإشعار (حرفين على الأقل).' });
      return;
    }
    if (!body || body.length < 2) {
      res.status(400).json({ error: 'اكتب نص الإشعار قبل الإرسال.' });
      return;
    }
    if (!VALID_BROADCAST_TARGETS.has(targetType)) {
      res.status(400).json({ error: 'الفئة المستهدفة غير صالحة.' });
      return;
    }
    if (targetType === 'governorate' && !governorate) {
      res.status(400).json({ error: 'اختر المحافظة المستهدفة أولاً.' });
      return;
    }

    try {
      const quota = await getHourlyBroadcastUsage(services.db);
      if (quota.remaining <= 0) {
        res.status(429).json({
          code: 'RATE_LIMITED',
          quota,
          error: `وصلت للحد الأقصى (${quota.limit} إشعارات في الساعة) — حاول مرة أخرى بعد ${quota.retryAfterMinutes} دقيقة لتجنب الإزعاج.`,
        });
        return;
      }

      const targets = await resolveBroadcastTargets(services.db, targetType, governorate);
      if (targets.tokens.length === 0) {
        res.status(404).json({
          code: 'NO_RECIPIENTS',
          error: 'لا يوجد أي مستخدم مفعّل للإشعارات ضمن هذه الفئة حالياً.',
          quota,
        });
        return;
      }

      let sentCount = 0;
      let failedCount = 0;
      const staleDeletes: Promise<unknown>[] = [];
      const tag = `kahrabji-admin-${Date.now()}`;
      const fcmBatchSize = 500;

      const androidTokens = targets.tokens.filter((t) => t.platform === 'android');
      const webTokens = targets.tokens.filter((t) => t.platform !== 'android');

      const collectBroadcastInvalid = (
        batch: BroadcastTokenTarget[],
        responses: Array<{ success: boolean; error?: { code?: string } }>
      ) => {
        responses.forEach((r, idx) => {
          if (!r.success && r.error) {
            const code = r.error.code || '';
            if (
              code === 'messaging/registration-token-not-registered' ||
              code === 'messaging/invalid-registration-token' ||
              code === 'messaging/invalid-argument'
            ) {
              const bad = batch[idx];
              if (bad) {
                staleDeletes.push(
                  services.db
                    .collection('users')
                    .doc(bad.uid)
                    .collection('fcmTokens')
                    .doc(bad.tokenId)
                    .delete()
                    .catch(() => undefined)
                );
              }
            }
          }
        });
      };

      for (let i = 0; i < androidTokens.length; i += fcmBatchSize) {
        const batch = androidTokens.slice(i, i + fcmBatchSize);
        const resp = await services.messaging.sendEachForMulticast({
          tokens: batch.map((b) => b.token),
          notification: { title, body },
          data: { title, body, url: '/', tag },
          android: {
            priority: 'high',
            notification: {
              icon: 'ic_stat_notification',
              color: '#06b6d4',
              channelId: 'kahrabji_alerts',
              sound: 'default',
              defaultVibrateTimings: true,
            },
          },
        });
        sentCount += resp.successCount;
        failedCount += resp.failureCount;
        collectBroadcastInvalid(batch, resp.responses);
      }

      for (let i = 0; i < webTokens.length; i += fcmBatchSize) {
        const batch = webTokens.slice(i, i + fcmBatchSize);
        const resp = await services.messaging.sendEachForMulticast({
          tokens: batch.map((b) => b.token),
          notification: { title, body },
          data: { title, body, url: '/', tag },
          webpush: {
            headers: { Urgency: 'high' },
            notification: {
              title,
              body,
              icon: '/icon-192.png',
              badge: '/notification-badge-96.png',
              dir: 'rtl',
              lang: 'ar',
              tag,
            },
            fcmOptions: { link: '/' },
          },
        });
        sentCount += resp.successCount;
        failedCount += resp.failureCount;
        collectBroadcastInvalid(batch, resp.responses);
      }

      if (staleDeletes.length > 0) {
        await Promise.allSettled(staleDeletes);
      }

      const targetLabelAr = getTargetLabelAr(targetType, governorate);
      const createdAtMs = Date.now();
      const logData = {
        title,
        body,
        targetType,
        governorate: targetType === 'governorate' ? governorate : '',
        targetLabelAr,
        recipientUserCount: targets.recipientUserCount,
        targetTokenCount: targets.tokens.length,
        sentCount,
        failedCount,
        removedInvalidCount: staleDeletes.length,
        sentByUid: user.uid,
        sentByEmail: user.email,
        createdAtMs,
        createdAt: FieldValue.serverTimestamp(),
      };
      const logRef = await services.db.collection('notification_logs').add(logData);
      const nextQuota = {
        used: quota.used + 1,
        limit: quota.limit,
        remaining: Math.max(0, quota.limit - (quota.used + 1)),
        retryAfterMinutes:
          quota.limit - (quota.used + 1) <= 0 ? 60 : 0,
      };

      res.json({
        ok: true,
        log: { id: logRef.id, ...logData, createdAt: undefined },
        quota: nextQuota,
        message: `تم إرسال الإشعار إلى ${targets.recipientUserCount} مستخدم (${sentCount} جهاز بنجاح${
          staleDeletes.length > 0 ? `، وحُذف ${staleDeletes.length} رمز غير صالح` : ''
        }).`,
      });
    } catch (err) {
      console.error('[FCM:broadcast-send]', err instanceof Error ? err.message : String(err));
      res.status(500).json({ error: 'حدث خطأ أثناء إرسال الإشعار الجماعي.' });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, '..', 'dist');
    const altDistDir = path.resolve(__dirname, 'dist');
    const staticDir = fs.existsSync(distDir) ? distDir : altDistDir;
    app.use(express.static(staticDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(staticDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
