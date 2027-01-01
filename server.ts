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
import {
  generateCandidateOrderNumber,
  getActivePaymentProvider,
  type MerchantPaymentSettings,
  type SubscriptionOrderStatus,
  type SubscriptionPlanRecord,
} from './server/paymentProvider';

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
      const delayMs = 250 * Math.pow(2, attempt);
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
      }, 1);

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

  // 2b) Interactive multi-turn AI troubleshooting chat (asks diagnostic follow-up questions until solved)
  app.post('/api/ai-troubleshoot', async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          code: 'MISSING_KEY',
          retryable: false,
          error: 'مفتاح الذكاء الاصطناعي غير مضبوط على السيرفر — أضفه في Settings > Secrets.',
        });
        return;
      }

      const rawMessages = Array.isArray(req.body?.messages) ? req.body.messages : [];
      const history: Array<{ role: 'user' | 'assistant'; text: string }> = rawMessages
        .filter((m: unknown) => m && typeof m === 'object')
        .map((m: { role?: unknown; text?: unknown }) => ({
          role: m.role === 'assistant' ? ('assistant' as const) : ('user' as const),
          text: typeof m.text === 'string' ? m.text.trim().slice(0, 1200) : '',
        }))
        .filter((m: { role: 'user' | 'assistant'; text: string }) => m.text.length > 0)
        .slice(-10);

      if (history.length === 0 || history[history.length - 1].role !== 'user') {
        res.status(400).json({
          code: 'INVALID_MESSAGES',
          retryable: false,
          error: 'اكتب وصف المشكلة أو إجابتك للمتابعة.',
        });
        return;
      }

      const transcript = history
        .map((m) => `${m.role === 'user' ? 'المستخدم' : 'المهندس الذكي'}: ${m.text}`)
        .join('\n\n');

      const parsed = await withGeminiRetry(async () => {
        const interaction = await geminiClient.interactions.create({
          model: FAULT_AI_MODEL,
          store: false,
          generation_config: { thinking_level: 'minimal' },
          system_instruction:
            'أنت مهندس كهربائي عراقي خبير تشخّص الأعطال خطوة بخطوة بلهجة عراقية مهنية واضحة ومختصرة.\n' +
            '1. بعد كل إجابة، اسأل سؤالاً تشخيصياً واحداً محدداً (مع 2-3 خيارات قصيرة في followUpOptions) لتضييق السبب.\n' +
            '2. إذا لاحظت خطراً (صعقة، حرق، دخان، شرارة، سلك منصهر)، نبّه المستخدم لإطفاء القاطع الرئيسي فوراً.\n' +
            '3. عند الوصول للحل (غالباً خلال 2-5 أسئلة أو عند تأكيد الحل)، اجعل solved=true واملأ faultSummary.\n' +
            '4. قيم category المسموحة فقط: breakers_panel, lighting, sockets_switches, ac_heaters.',
          input: `المحادثة:\n${transcript}\n\nأجب كمهندس ذكي بصيغة JSON مطابقة للمخطط.`,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                reply: { type: 'string' },
                solved: { type: 'boolean' },
                followUpOptions: { type: 'array', items: { type: 'string' } },
                faultSummary: {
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
                    preventionTip: { type: 'string' },
                  },
                },
              },
              required: ['reply', 'solved'],
            },
          },
        });
        return extractJsonObject(interaction.output_text || '');
      }, 1);

      const reply =
        typeof parsed.reply === 'string' && parsed.reply.trim()
          ? parsed.reply.trim().slice(0, 1800)
          : 'ممكن توضح أكثر متى يظهر العطل بالضبط؟';
      const solved = Boolean(parsed.solved);
      const followUpOptions = cleanStringArray(parsed.followUpOptions, 4, 80);

      let faultSummary: Record<string, unknown> | undefined;
      if (solved && parsed.faultSummary && typeof parsed.faultSummary === 'object') {
        const fsObj = parsed.faultSummary as Record<string, unknown>;
        const rawCat = typeof fsObj.category === 'string' ? fsObj.category.trim() : 'breakers_panel';
        const allowedCats = new Set(['breakers_panel', 'lighting', 'sockets_switches', 'ac_heaters']);
        const rawSev = typeof fsObj.severity === 'string' ? fsObj.severity.trim() : 'medium';
        faultSummary = {
          name:
            typeof fsObj.name === 'string' && fsObj.name.trim()
              ? fsObj.name.trim().slice(0, 120)
              : 'عطل كهربائي تم تشخيصه',
          category: allowedCats.has(rawCat) ? rawCat : 'breakers_panel',
          severity: rawSev === 'high' || rawSev === 'low' ? rawSev : 'medium',
          hasHazard: Boolean(fsObj.hasHazard) || rawSev === 'high',
          symptoms:
            typeof fsObj.symptoms === 'string' && fsObj.symptoms.trim()
              ? fsObj.symptoms.trim().slice(0, 500)
              : history[0].text.slice(0, 300),
          causes: cleanStringArray(fsObj.causes, 6, 200),
          inspectionSteps: cleanStringArray(fsObj.inspectionSteps, 7, 220),
          treatment: cleanStringArray(fsObj.treatment, 8, 240),
          tools: cleanStringArray(fsObj.tools, 8, 60),
          preventionTip:
            typeof fsObj.preventionTip === 'string' ? fsObj.preventionTip.trim().slice(0, 260) : '',
        };
      }

      res.json({ reply, solved, followUpOptions, faultSummary });
    } catch (err) {
      const info = getFriendlyGeminiError(err, 'ai-troubleshoot', FAULT_AI_MODEL);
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
  const MAX_PENDING_ORDERS_PER_USER = 3;
  const THREE_DAYS_MS = 3 * 86_400_000;
  const paymentProvider = getActivePaymentProvider();

  interface ServerSubscriptionRecord {
    uid: string;
    email: string;
    displayName: string;
    role: 'electrician' | 'company' | 'homeowner';
    planId: string;
    planNameAr?: string;
    status: 'none' | 'trial' | 'active' | 'expired' | 'pending_review';
    startedAt: number;
    expiresAt: number;
    trialUsed: boolean;
    provider: 'manual_superkey_qr' | 'qicard_api' | 'manual' | 'trial';
    lastOrderId?: string;
    lastOrderNumber?: string;
    lastTransactionId?: string;
    reminded3dForExpiresAt?: number;
    remindedExpiredForExpiresAt?: number;
    updatedAt: number;
  }

  interface ServerSubscriptionOrder {
    id: string;
    orderNumber: string;
    uid: string;
    email: string;
    displayName: string;
    role: 'electrician' | 'company';
    planId: string;
    planNameAr: string;
    amountIqd: number;
    durationDays: number;
    provider: 'manual_superkey_qr' | 'qicard_api';
    status: SubscriptionOrderStatus;
    transactionRef?: string;
    transactionRefKey?: string;
    hasReceipt: boolean;
    rejectionReason?: string;
    correctionNote?: string;
    submittedAt?: number;
    reviewedAt?: number;
    reviewedByUid?: string;
    reviewedByEmail?: string;
    activatedStartAt?: number;
    activatedEndAt?: number;
    createdAt: number;
    updatedAt: number;
  }

  const DEFAULT_SUBSCRIPTION_PLANS: SubscriptionPlanRecord[] = [
    {
      id: 'electrician_pro',
      nameAr: 'اشتراك الكهربائي الشهري',
      targetRole: 'electrician',
      priceIqd: 2000,
      durationDays: 30,
      featuresAr: [
        'ظهور اسمك وصورتك واللوغو في دليل الكهربائيين',
        'الظهور بمقدمة القائمة ونتائج بحث أصحاب المنازل',
        'فتح قسم ATS ومحاكاة لوحات التحويل التلقائي',
        'إشعارات فورية بطلبات العمل الجديدة',
      ],
      active: true,
      sortOrder: 1,
      updatedAt: 0,
    },
    {
      id: 'company_monthly',
      nameAr: 'اشتراك المحلات والشركات الشهري',
      targetRole: 'company',
      priceIqd: 10000,
      durationDays: 30,
      featuresAr: [
        'نشر موادك من الجرد مباشرةً في السوق العام',
        'عرض رقم الاتصال وواتساب والأسعار لكل المحافظات',
        'فتح قسم ATS ولوحات التحويل بالكامل',
        'إشعارات فورية بطلبات الزبائن',
      ],
      active: true,
      sortOrder: 2,
      updatedAt: 0,
    },
  ];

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
    } catch {
      // ignore local fallback write errors
    }
  }

  const SUBS_PRICING_FILE = path.join(SUBS_DATA_DIR, 'subscription-pricing.json');
  interface ServerPricingConfig {
    electrician_pro: number;
    company_monthly: number;
    updatedAt: number;
  }
  function loadPricingConfig(): ServerPricingConfig {
    try {
      if (!fs.existsSync(SUBS_PRICING_FILE)) {
        return { electrician_pro: 2000, company_monthly: 10000, updatedAt: 0 };
      }
      const parsed = JSON.parse(fs.readFileSync(SUBS_PRICING_FILE, 'utf8')) as Partial<ServerPricingConfig>;
      return {
        electrician_pro:
          typeof parsed.electrician_pro === 'number' && parsed.electrician_pro >= 0
            ? Math.round(parsed.electrician_pro)
            : 2000,
        company_monthly:
          typeof parsed.company_monthly === 'number' && parsed.company_monthly >= 0
            ? Math.round(parsed.company_monthly)
            : 10000,
        updatedAt: Number(parsed.updatedAt) || 0,
      };
    } catch {
      return { electrician_pro: 2000, company_monthly: 10000, updatedAt: 0 };
    }
  }
  function savePricingConfig(cfg: ServerPricingConfig): void {
    try {
      if (!fs.existsSync(SUBS_DATA_DIR)) fs.mkdirSync(SUBS_DATA_DIR, { recursive: true });
      fs.writeFileSync(SUBS_PRICING_FILE, JSON.stringify(cfg, null, 2), 'utf8');
    } catch {
      // ignore local fallback write errors
    }
  }

  // Cached Google SecureToken x509 certs for verifying Firebase ID tokens without IAM keys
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

  function isVerifiedAdminUser(user: VerifiedAuthUser | null): user is VerifiedAuthUser {
    return Boolean(user && user.emailVerified && PRIVILEGED_EMAILS.has(user.email));
  }

  function normalizeSubStatus(rec: ServerSubscriptionRecord | undefined): ServerSubscriptionRecord | null {
    if (!rec) return null;
    if ((rec.status === 'active' || rec.status === 'trial') && rec.expiresAt <= Date.now()) {
      return { ...rec, status: 'expired' };
    }
    return rec;
  }

  function formatSubDateAr(ms: number): string {
    try {
      return new Intl.DateTimeFormat('ar-IQ-u-nu-latn', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date(ms));
    } catch {
      return new Date(ms).toISOString().slice(0, 10);
    }
  }

  async function ensureDefaultPlansInFirestore(db: Firestore): Promise<SubscriptionPlanRecord[]> {
    const col = db.collection('subscriptionPlans');
    const snap = await col.limit(30).get();
    if (snap.empty) {
      const now = Date.now();
      const batch = db.batch();
      const seeded = DEFAULT_SUBSCRIPTION_PLANS.map((p) => ({ ...p, updatedAt: now }));
      for (const plan of seeded) {
        batch.set(col.doc(plan.id), plan);
      }
      await batch.commit();
      return seeded;
    }
    return snap.docs
      .map((d) => d.data() as SubscriptionPlanRecord)
      .sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));
  }

  async function syncUserEntitlementVisibility(
    db: Firestore,
    uid: string,
    isActive: boolean,
    expiresAt: number
  ): Promise<void> {
    const safeExpires = isActive ? expiresAt : 0;
    const now = Date.now();

    // Sync electrician directory profile visibility (never deletes profile)
    const elecRef = db.collection('electrician_profiles').doc(uid);
    const elecSnap = await elecRef.get();
    if (elecSnap.exists) {
      await elecRef.set(
        {
          subscriptionActive: isActive,
          subscriptionExpiresAt: safeExpires,
          updatedAt: now,
        },
        { merge: true }
      );
    }

    // Sync all company market listings visibility (hides when expired, restores on renewal — NEVER deletes)
    const listingsSnap = await db
      .collection('market_listings')
      .where('ownerUid', '==', uid)
      .limit(200)
      .get();
    if (!listingsSnap.empty) {
      let batch = db.batch();
      let ops = 0;
      for (const docSnap of listingsSnap.docs) {
        batch.update(docSnap.ref, {
          subscriptionActive: isActive,
          subscriptionExpiresAt: safeExpires,
        });
        ops += 1;
        if (ops >= 400) {
          await batch.commit();
          batch = db.batch();
          ops = 0;
        }
      }
      if (ops > 0) await batch.commit();
    }
  }

  async function recordSubscriptionAuditLog(
    db: Firestore,
    entry: {
      orderId?: string;
      orderNumber?: string;
      targetUid?: string;
      action: string;
      actorUid: string;
      actorEmail: string;
      note?: string;
      meta?: Record<string, unknown>;
    }
  ): Promise<void> {
    const id = `aud_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    await db.collection('subscription_audit_logs').doc(id).set({
      id,
      orderId: entry.orderId || '',
      orderNumber: entry.orderNumber || '',
      targetUid: entry.targetUid || '',
      action: entry.action,
      actorUid: entry.actorUid,
      actorEmail: entry.actorEmail,
      note: (entry.note || '').slice(0, 400),
      meta: entry.meta || {},
      createdAt: Date.now(),
    });
  }

  async function notifyAdminsAboutSubscriptionOrder(
    db: Firestore,
    order: ServerSubscriptionOrder
  ): Promise<void> {
    try {
      const adminEmails = Array.from(PRIVILEGED_EMAILS).filter(Boolean).slice(0, 10);
      if (adminEmails.length === 0) return;
      const notified = new Set<string>();
      for (const email of adminEmails) {
        const snap = await db.collection('users').where('email', '==', email).limit(5).get();
        for (const docSnap of snap.docs) {
          const adminUid = docSnap.id;
          if (notified.has(adminUid)) continue;
          notified.add(adminUid);
          void sendPushNotificationToUser(adminUid, {
            title: `طلب اشتراك جديد (${order.orderNumber})`,
            body: `${order.displayName} (${order.role === 'company' ? 'شركة' : 'كهربائي'}) رفع وصل ${order.amountIqd.toLocaleString()} د.ع — رقم العملية: ${order.transactionRef || '-'}`,
            url: '/?tab=admin',
            tag: `sub_order_${order.id}`,
            data: { type: 'subscription_order_new', orderId: order.id, orderNumber: order.orderNumber },
          });
        }
      }
    } catch {
      // Do not fail order submission if admin push lookup fails
    }
  }

  async function generateUniqueOrderNumber(db: Firestore): Promise<string> {
    for (let attempt = 0; attempt < 15; attempt += 1) {
      const candidate = generateCandidateOrderNumber();
      const existing = await db
        .collection('subscription_orders')
        .where('orderNumber', '==', candidate)
        .limit(1)
        .get();
      if (existing.empty) return candidate;
    }
    return `KH-${Date.now().toString().slice(-6)}`;
  }

  async function checkAndNotifySingleSubscription(
    db: Firestore,
    rec: ServerSubscriptionRecord,
    now = Date.now()
  ): Promise<{ updated: ServerSubscriptionRecord; reminded3d: boolean; remindedExpired: boolean }> {
    let reminded3d = false;
    let remindedExpired = false;
    const next = { ...rec };

    if ((rec.status === 'active' || rec.status === 'trial') && rec.expiresAt > 0) {
      const remaining = rec.expiresAt - now;
      if (remaining <= 0) {
        next.status = 'expired';
        next.updatedAt = now;
        const alreadySent = rec.remindedExpiredForExpiresAt === rec.expiresAt;
        if (!alreadySent) {
          next.remindedExpiredForExpiresAt = rec.expiresAt;
          remindedExpired = true;
          void sendPushNotificationToUser(rec.uid, {
            title: 'انتهى اشتراكك في كهربجي',
            body: 'انتهت مدة اشتراكك، انخفت منشوراتك أو ظهورك مؤقتاً. جدد اشتراكك بأي وقت وراح ترجع تلقائياً.',
            url: '/',
            tag: `sub_expired_${rec.uid}`,
            data: { type: 'subscription_expired' },
          });
        }
        await db.collection('subscriptions').doc(rec.uid).set(next, { merge: true });
        await syncUserEntitlementVisibility(db, rec.uid, false, 0);
      } else if (remaining <= THREE_DAYS_MS && rec.reminded3dForExpiresAt !== rec.expiresAt) {
        next.reminded3dForExpiresAt = rec.expiresAt;
        next.updatedAt = now;
        reminded3d = true;
        const daysLeft = Math.max(1, Math.ceil(remaining / 86_400_000));
        await db.collection('subscriptions').doc(rec.uid).set(
          { reminded3dForExpiresAt: rec.expiresAt, updatedAt: now },
          { merge: true }
        );
        void sendPushNotificationToUser(rec.uid, {
          title: 'تذكير بقرب انتهاء اشتراكك',
          body: `باقي ${daysLeft} يوم وينتهي اشتراكك (لغاية ${formatSubDateAr(rec.expiresAt)}). جدد من الآن حتى ما تنخفي منشوراتك.`,
          url: '/',
          tag: `sub_remind_3d_${rec.uid}`,
          data: { type: 'subscription_expiring_soon', expiresAt: String(rec.expiresAt) },
        });
      }
    }
    return { updated: next, reminded3d, remindedExpired };
  }

  async function runSubscriptionRemindersSweep(db: Firestore): Promise<{
    scanned: number;
    reminded3dCount: number;
    expiredCount: number;
  }> {
    const snap = await db
      .collection('subscriptions')
      .where('status', 'in', ['active', 'trial'])
      .limit(200)
      .get();
    const now = Date.now();
    let reminded3dCount = 0;
    let expiredCount = 0;
    for (const d of snap.docs) {
      const rec = d.data() as ServerSubscriptionRecord;
      if (!rec || !rec.uid || PRIVILEGED_EMAILS.has((rec.email || '').toLowerCase())) continue;
      const res = await checkAndNotifySingleSubscription(db, rec, now);
      if (res.reminded3d) reminded3dCount += 1;
      if (res.remindedExpired) expiredCount += 1;
    }
    return { scanned: snap.size, reminded3dCount, expiredCount };
  }

  // Periodic background sweep for 3-day expiry reminders and hiding expired listings/profiles
  setInterval(() => {
    const services = getFirebaseAdminServices();
    if (!services) return;
    void runSubscriptionRemindersSweep(services.db).catch(() => undefined);
  }, 6 * 3600 * 1000).unref?.();

  // ---- Public plans & merchant QR payment settings ----
  app.get('/api/subscriptions/plans', async (_req: Request, res: Response) => {
    const services = getFirebaseAdminServices();
    if (!services) {
      const pricing = loadPricingConfig();
      res.json({
        providerId: paymentProvider.id,
        plans: DEFAULT_SUBSCRIPTION_PLANS.map((p) => ({
          ...p,
          priceIqd: p.id === 'company_monthly' ? pricing.company_monthly : pricing.electrician_pro,
        })),
      });
      return;
    }
    try {
      const all = await ensureDefaultPlansInFirestore(services.db);
      res.json({
        providerId: paymentProvider.id,
        plans: all.filter((p) => p.active !== false),
      });
    } catch {
      res.json({ providerId: paymentProvider.id, plans: DEFAULT_SUBSCRIPTION_PLANS });
    }
  });

  app.get('/api/subscriptions/payment-settings', async (_req: Request, res: Response) => {
    const services = getFirebaseAdminServices();
    const fallback: MerchantPaymentSettings = {
      providerId: paymentProvider.id,
      merchantName: 'كهربجي — سوبر كي',
      merchantQrDataUrl: '',
      merchantNoteAr: '',
      updatedAt: 0,
    };
    if (!services) {
      res.json(fallback);
      return;
    }
    try {
      const snap = await services.db.collection('app_config').doc('payment_settings').get();
      if (!snap.exists) {
        res.json(fallback);
        return;
      }
      const d = snap.data() || {};
      res.json({
        providerId: paymentProvider.id,
        merchantName: String(d.merchantName || fallback.merchantName),
        merchantQrDataUrl: typeof d.merchantQrDataUrl === 'string' ? d.merchantQrDataUrl : '',
        merchantNoteAr: typeof d.merchantNoteAr === 'string' ? d.merchantNoteAr : '',
        updatedAt: Number(d.updatedAt) || 0,
      } satisfies MerchantPaymentSettings);
    } catch {
      res.json(fallback);
    }
  });

  app.get('/api/subscriptions/status', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!user) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول للتحقق من الاشتراك.' });
      return;
    }
    const authUser = user;
    if (isVerifiedAdminUser(authUser)) {
      const now = Date.now();
      const rec: ServerSubscriptionRecord = {
        uid: user.uid,
        email: user.email,
        displayName: user.name || 'المشرف',
        role: 'electrician',
        planId: 'electrician_pro',
        planNameAr: 'حساب المشرف',
        status: 'active',
        startedAt: now,
        expiresAt: now + 3650 * 86_400_000,
        trialUsed: false,
        provider: 'manual',
        updatedAt: now,
      };
      res.json({ record: rec, serverTime: now, providerId: paymentProvider.id });
      return;
    }
    const services = getFirebaseAdminServices();
    let record: ServerSubscriptionRecord | null = null;
    if (services) {
      try {
        const snap = await services.db.collection('subscriptions').doc(user.uid).get();
        if (snap.exists) {
          const raw = snap.data() as ServerSubscriptionRecord;
          const checked = await checkAndNotifySingleSubscription(services.db, raw, Date.now());
          record = normalizeSubStatus(checked.updated);
        }
      } catch {
        record = null;
      }
    }
    if (!record) {
      const store = loadSubsStore();
      record = normalizeSubStatus(store[user.uid]);
    }
    res.json({
      record,
      serverTime: Date.now(),
      providerId: paymentProvider.id,
    });
  });

  app.post('/api/subscriptions/start-trial', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!user) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول بحساب Google أولاً.' });
      return;
    }
    const services = getFirebaseAdminServices();
    const now = Date.now();
    if (services) {
      const ref = services.db.collection('subscriptions').doc(user.uid);
      try {
        const rec = await services.db.runTransaction(async (tx) => {
          const snap = await tx.get(ref);
          const existing = snap.exists ? (snap.data() as ServerSubscriptionRecord) : undefined;
          if (existing?.trialUsed) {
            throw new Error('TRIAL_USED');
          }
          const created: ServerSubscriptionRecord = {
            uid: user.uid,
            email: user.email,
            displayName: user.name || user.email.split('@')[0] || 'كهربائي',
            role: 'electrician',
            planId: 'electrician_trial',
            planNameAr: 'فترة تجريبية مجانية للكهربائي',
            status: 'trial',
            startedAt: now,
            expiresAt: Math.max(now, existing?.expiresAt || 0) + 30 * 86_400_000,
            trialUsed: true,
            provider: 'trial',
            updatedAt: now,
          };
          tx.set(ref, created);
          return created;
        });
        await syncUserEntitlementVisibility(services.db, user.uid, true, rec.expiresAt);
        res.json({ record: rec });
        return;
      } catch (err) {
        if (err instanceof Error && err.message === 'TRIAL_USED') {
          res.status(409).json({ error: 'استخدمت الفترة التجريبية المجانية قبل لهالحساب.' });
          return;
        }
        res.status(500).json({ error: 'تعذر تفعيل التجربة المجانية حالياً.' });
        return;
      }
    }
    const store = loadSubsStore();
    if (store[user.uid]?.trialUsed) {
      res.status(409).json({ error: 'استخدمت الفترة التجريبية المجانية قبل لهالحساب.' });
      return;
    }
    const rec: ServerSubscriptionRecord = {
      uid: user.uid,
      email: user.email,
      displayName: user.name || user.email.split('@')[0] || 'كهربائي',
      role: 'electrician',
      planId: 'electrician_trial',
      planNameAr: 'فترة تجريبية مجانية للكهربائي',
      status: 'trial',
      startedAt: now,
      expiresAt: now + 30 * 86_400_000,
      trialUsed: true,
      provider: 'trial',
      updatedAt: now,
    };
    store[user.uid] = rec;
    saveSubsStore(store);
    res.json({ record: rec });
  });

  app.get('/api/subscriptions/pricing', async (_req: Request, res: Response) => {
    const services = getFirebaseAdminServices();
    if (services) {
      try {
        const plans = await ensureDefaultPlansInFirestore(services.db);
        const elec = plans.find((p) => p.id === 'electrician_pro' || p.targetRole === 'electrician');
        const comp = plans.find((p) => p.id === 'company_monthly' || p.targetRole === 'company');
        res.json({
          electrician_pro: elec?.priceIqd ?? 2000,
          company_monthly: comp?.priceIqd ?? 10000,
          updatedAt: Math.max(elec?.updatedAt || 0, comp?.updatedAt || 0),
        });
        return;
      } catch {
        // fallback below
      }
    }
    res.json(loadPricingConfig());
  });

  app.post('/api/subscriptions/pricing', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!isVerifiedAdminUser(user)) {
      res.status(403).json({ error: 'غير مصرح.' });
      return;
    }
    const elec = Number(req.body?.electrician_pro);
    const comp = Number(req.body?.company_monthly);
    if (!Number.isFinite(elec) || elec < 0 || !Number.isFinite(comp) || comp < 0) {
      res.status(400).json({ error: 'قيم الأسعار غير صالحة.' });
      return;
    }
    const next: ServerPricingConfig = {
      electrician_pro: Math.min(50_000_000, Math.round(elec)),
      company_monthly: Math.min(50_000_000, Math.round(comp)),
      updatedAt: Date.now(),
    };
    savePricingConfig(next);
    const services = getFirebaseAdminServices();
    if (services) {
      await ensureDefaultPlansInFirestore(services.db);
      await Promise.all([
        services.db.collection('subscriptionPlans').doc('electrician_pro').set(
          { priceIqd: next.electrician_pro, updatedAt: next.updatedAt },
          { merge: true }
        ),
        services.db.collection('subscriptionPlans').doc('company_monthly').set(
          { priceIqd: next.company_monthly, updatedAt: next.updatedAt },
          { merge: true }
        ),
      ]).catch(() => undefined);
    }
    res.json(next);
  });

  // ---- Subscriber Order Lifecycle (Manual SuperKey QR via paymentProvider) ----
  app.get('/api/subscriptions/my-orders', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!user) {
      res.status(401).json({ error: 'سجّل دخولك بحساب Google أولاً.' });
      return;
    }
    const services = getFirebaseAdminServices();
    if (!services) {
      res.status(503).json({ error: 'خدمة السيرفر غير مهيأة حالياً (مطلوب FIREBASE_SERVICE_ACCOUNT_JSON).' });
      return;
    }
    try {
      const snap = await services.db
        .collection('subscription_orders')
        .where('uid', '==', user.uid)
        .limit(40)
        .get();
      const items = snap.docs
        .map((d) => d.data() as ServerSubscriptionOrder)
        .sort((a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt));
      res.json({ items });
    } catch {
      res.status(500).json({ error: 'تعذر جلب طلبات الاشتراك.' });
    }
  });

  app.post('/api/subscriptions/orders', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!user) {
      res.status(401).json({ error: 'سجّل دخولك بحساب Google أولاً.' });
      return;
    }
    const services = getFirebaseAdminServices();
    if (!services) {
      res.status(503).json({ error: 'خدمة السيرفر غير مهيأة حالياً (مطلوب FIREBASE_SERVICE_ACCOUNT_JSON).' });
      return;
    }
    const planId = String(req.body?.planId || '').trim();
    const role = req.body?.role === 'company' ? 'company' : req.body?.role === 'electrician' ? 'electrician' : '';
    if (!planId || !role) {
      res.status(400).json({ error: 'اختر باقة صحيحة لحسابك.' });
      return;
    }

    try {
      const plans = await ensureDefaultPlansInFirestore(services.db);
      const plan = plans.find((p) => p.id === planId && p.active !== false);
      if (!plan || plan.targetRole !== role) {
        res.status(400).json({ error: 'الباقة المختارة غير متاحة أو ما تطابق نوع حسابك.' });
        return;
      }

      // Check existing open orders (anti-fraud pending limit per user)
      const existingSnap = await services.db
        .collection('subscription_orders')
        .where('uid', '==', user.uid)
        .limit(20)
        .get();
      const activeOrders = existingSnap.docs
        .map((d) => d.data() as ServerSubscriptionOrder)
        .filter((o) => o.status === 'awaiting_payment' || o.status === 'pending_review' || o.status === 'correction_needed');

      // Reuse an existing awaiting_payment order for the same plan instead of spamming duplicates
      const reusable = activeOrders.find((o) => o.status === 'awaiting_payment' && o.planId === plan.id);
      if (reusable) {
        res.json({ order: reusable, reused: true });
        return;
      }

      if (activeOrders.length >= MAX_PENDING_ORDERS_PER_USER) {
        res.status(429).json({
          error: `عندك ${activeOrders.length} طلبات معلّقة حالياً. انتظر مراجعة المشرف قبل ما تسوّي طلب جديد.`,
        });
        return;
      }

      const draft = await paymentProvider.createOrderDraft({
        uid: user.uid,
        email: user.email,
        displayName: user.name || user.email.split('@')[0] || 'مشترك',
        role,
        plan,
        generateOrderNumber: () => generateUniqueOrderNumber(services.db),
      });

      const now = Date.now();
      const id = `ord_${now}_${crypto.randomBytes(5).toString('hex')}`;
      const order: ServerSubscriptionOrder = {
        id,
        orderNumber: draft.orderNumber,
        uid: user.uid,
        email: user.email,
        displayName: user.name || user.email.split('@')[0] || 'مشترك',
        role,
        planId: plan.id,
        planNameAr: plan.nameAr,
        amountIqd: draft.amountIqd,
        durationDays: draft.durationDays,
        provider: draft.provider,
        status: draft.initialStatus,
        hasReceipt: false,
        createdAt: now,
        updatedAt: now,
      };
      await services.db.collection('subscription_orders').doc(id).set(order);
      res.status(201).json({ order });
    } catch {
      res.status(500).json({ error: 'تعذر إنشاء طلب الاشتراك حالياً.' });
    }
  });

  app.post('/api/subscriptions/orders/:orderId/proof', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!user) {
      res.status(401).json({ error: 'سجّل دخولك بحساب Google أولاً.' });
      return;
    }
    const services = getFirebaseAdminServices();
    if (!services) {
      res.status(503).json({ error: 'خدمة السيرفر غير مهيأة حالياً.' });
      return;
    }
    const orderId = String(req.params.orderId || '').trim();
    if (!/^[a-zA-Z0-9_-]{3,128}$/.test(orderId)) {
      res.status(400).json({ error: 'رقم الطلب غير صالح.' });
      return;
    }

    const validation = paymentProvider.validateAndNormalizeProof({
      transactionRef: String(req.body?.transactionRef || ''),
      receiptDataUrl: String(req.body?.receiptDataUrl || ''),
      mimeType: (req.body?.mimeType || 'image/jpeg') as 'image/jpeg' | 'image/png' | 'image/webp',
      sizeBytes: Number(req.body?.sizeBytes) || 0,
    });
    if (!validation.ok) {
      res.status(400).json({ error: validation.errorAr });
      return;
    }
    const proof = validation.proof;
    const now = Date.now();
    const orderRef = services.db.collection('subscription_orders').doc(orderId);
    const receiptRef = services.db.collection('subscription_receipts').doc(orderId);
    const newTxLockRef = services.db.collection('used_transaction_refs').doc(proof.transactionRefKey);

    try {
      const updatedOrder = await services.db.runTransaction(async (tx) => {
        const orderSnap = await tx.get(orderRef);
        if (!orderSnap.exists) throw new Error('ORDER_NOT_FOUND');
        const order = orderSnap.data() as ServerSubscriptionOrder;
        if (order.uid !== user.uid) throw new Error('FORBIDDEN');
        if (
          order.status !== 'awaiting_payment' &&
          order.status !== 'rejected' &&
          order.status !== 'correction_needed'
        ) {
          throw new Error('INVALID_STATUS');
        }

        const lockSnap = await tx.get(newTxLockRef);
        if (lockSnap.exists) {
          const lockData = lockSnap.data() || {};
          if (lockData.orderId !== orderId) {
            throw new Error('DUPLICATE_TX_REF');
          }
        }

        // If user is changing the transactionRef on the same order, free the old lock if owned by this order
        if (order.transactionRefKey && order.transactionRefKey !== proof.transactionRefKey) {
          const oldLockRef = services.db.collection('used_transaction_refs').doc(order.transactionRefKey);
          const oldLockSnap = await tx.get(oldLockRef);
          if (oldLockSnap.exists && (oldLockSnap.data() || {}).orderId === orderId) {
            tx.delete(oldLockRef);
          }
        }

        tx.set(newTxLockRef, {
          refKey: proof.transactionRefKey,
          orderId,
          orderNumber: order.orderNumber,
          uid: user.uid,
          status: 'pending_review',
          updatedAt: now,
        });

        tx.set(receiptRef, {
          orderId,
          uid: user.uid,
          imageDataUrl: proof.receiptDataUrl,
          mimeType: proof.mimeType,
          sizeBytes: proof.sizeBytes,
          uploadedAt: now,
        });

        const nextOrder: ServerSubscriptionOrder = {
          ...order,
          status: 'pending_review',
          transactionRef: proof.transactionRef,
          transactionRefKey: proof.transactionRefKey,
          hasReceipt: true,
          rejectionReason: '',
          correctionNote: '',
          submittedAt: now,
          updatedAt: now,
        };
        tx.set(orderRef, nextOrder);
        return nextOrder;
      });

      // Notify all admins immediately via FCM
      void notifyAdminsAboutSubscriptionOrder(services.db, updatedOrder);

      res.json({
        order: updatedOrder,
        messageAr:
          'وصلنا طلبك، شكراً لك! طلبك الحين قيد المراجعة، ونفعّل اشتراكك خلال وقت قصير. راح توصلك رسالة إشعار بس نكمل.',
      });
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'ORDER_NOT_FOUND') {
        res.status(404).json({ error: 'الطلب غير موجود.' });
      } else if (code === 'FORBIDDEN') {
        res.status(403).json({ error: 'ما تگدر تعدّل طلب شخص ثاني.' });
      } else if (code === 'INVALID_STATUS') {
        res.status(409).json({ error: 'هذا الطلب ما يقبل تعديل بالحالة الحالية.' });
      } else if (code === 'DUPLICATE_TX_REF') {
        res.status(409).json({ error: 'رقم العملية هذا مستخدم قبل بطلب ثاني. تأكد من الرقم بوصل سوبر كي.' });
      } else {
        res.status(500).json({ error: 'تعذر إرسال إثبات الدفع حالياً.' });
      }
    }
  });

  app.get('/api/subscriptions/orders/:orderId/receipt', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!user) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول.' });
      return;
    }
    const services = getFirebaseAdminServices();
    if (!services) {
      res.status(503).json({ error: 'خدمة السيرفر غير مهيأة حالياً.' });
      return;
    }
    const orderId = String(req.params.orderId || '').trim();
    if (!/^[a-zA-Z0-9_-]{3,128}$/.test(orderId)) {
      res.status(400).json({ error: 'رقم الطلب غير صالح.' });
      return;
    }
    try {
      const snap = await services.db.collection('subscription_receipts').doc(orderId).get();
      if (!snap.exists) {
        res.status(404).json({ error: 'صورة الوصل غير موجودة.' });
        return;
      }
      const data = snap.data() || {};
      const isOwner = data.uid === user.uid;
      if (!isOwner && !isVerifiedAdminUser(user)) {
        res.status(403).json({ error: 'غير مصرح لك تشوف هذا الوصل.' });
        return;
      }
      res.json({
        orderId,
        imageDataUrl: String(data.imageDataUrl || ''),
        mimeType: String(data.mimeType || 'image/jpeg'),
        uploadedAt: Number(data.uploadedAt) || 0,
      });
    } catch {
      res.status(500).json({ error: 'تعذر تحميل صورة الوصل.' });
    }
  });

  // ---- Admin-Only Subscription Review, Plans, Merchant QR & Audit Logs ----
  app.get('/api/subscriptions/admin/orders', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!isVerifiedAdminUser(user)) {
      res.status(403).json({ error: 'غير مصرح — للمشرف فقط.' });
      return;
    }
    const services = getFirebaseAdminServices();
    if (!services) {
      res.status(503).json({ error: 'مطلوب FIREBASE_SERVICE_ACCOUNT_JSON على السيرفر.' });
      return;
    }
    try {
      const snap = await services.db
        .collection('subscription_orders')
        .orderBy('updatedAt', 'desc')
        .limit(120)
        .get();
      const statusFilter = String(req.query.status || 'all').trim();
      let items = snap.docs.map((d) => d.data() as ServerSubscriptionOrder);
      if (statusFilter && statusFilter !== 'all') {
        items = items.filter((o) => o.status === statusFilter);
      }
      res.json({ items });
    } catch {
      // Fallback if index missing
      const snap = await services.db.collection('subscription_orders').limit(120).get();
      const statusFilter = String(req.query.status || 'all').trim();
      let items = snap.docs
        .map((d) => d.data() as ServerSubscriptionOrder)
        .sort((a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt));
      if (statusFilter && statusFilter !== 'all') {
        items = items.filter((o) => o.status === statusFilter);
      }
      res.json({ items });
    }
  });

  app.post('/api/subscriptions/admin/orders/:orderId/approve', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!isVerifiedAdminUser(user)) {
      res.status(403).json({ error: 'غير مصرح — التفعيل للمشرف فقط.' });
      return;
    }
    const services = getFirebaseAdminServices();
    if (!services) {
      res.status(503).json({ error: 'مطلوب FIREBASE_SERVICE_ACCOUNT_JSON على السيرفر.' });
      return;
    }
    const orderId = String(req.params.orderId || '').trim();
    if (!/^[a-zA-Z0-9_-]{3,128}$/.test(orderId)) {
      res.status(400).json({ error: 'رقم الطلب غير صالح.' });
      return;
    }
    const now = Date.now();
    const orderRef = services.db.collection('subscription_orders').doc(orderId);

    try {
      const result = await services.db.runTransaction(async (tx) => {
        const orderSnap = await tx.get(orderRef);
        if (!orderSnap.exists) throw new Error('ORDER_NOT_FOUND');
        const order = orderSnap.data() as ServerSubscriptionOrder;
        if (order.status === 'approved') throw new Error('ALREADY_APPROVED');
        if (!order.hasReceipt || !order.transactionRef) throw new Error('MISSING_PROOF');

        const subRef = services.db.collection('subscriptions').doc(order.uid);
        const subSnap = await tx.get(subRef);
        const existingSub = subSnap.exists ? (subSnap.data() as ServerSubscriptionRecord) : undefined;
        const currentExp =
          existingSub && (existingSub.status === 'active' || existingSub.status === 'trial')
            ? Number(existingSub.expiresAt) || 0
            : 0;

        const decision = paymentProvider.computeApprovalDecision({
          now,
          currentExpiresAt: currentExp,
          durationDays: order.durationDays,
        });

        const nextOrder: ServerSubscriptionOrder = {
          ...order,
          status: decision.nextStatus,
          reviewedAt: now,
          reviewedByUid: user.uid,
          reviewedByEmail: user.email,
          activatedStartAt: decision.activatedStartAt,
          activatedEndAt: decision.activatedEndAt,
          rejectionReason: '',
          correctionNote: '',
          updatedAt: now,
        };

        const nextSub: ServerSubscriptionRecord = {
          uid: order.uid,
          email: order.email,
          displayName: order.displayName,
          role: order.role,
          planId: order.planId,
          planNameAr: order.planNameAr,
          status: 'active',
          startedAt: existingSub && currentExp > now ? existingSub.startedAt || now : now,
          expiresAt: decision.activatedEndAt || now + order.durationDays * 86_400_000,
          trialUsed: Boolean(existingSub?.trialUsed),
          provider: order.provider,
          lastOrderId: order.id,
          lastOrderNumber: order.orderNumber,
          lastTransactionId: order.transactionRef || '',
          reminded3dForExpiresAt: 0,
          remindedExpiredForExpiresAt: 0,
          updatedAt: now,
        };

        tx.set(orderRef, nextOrder);
        tx.set(subRef, nextSub);

        if (order.transactionRefKey) {
          tx.set(
            services.db.collection('used_transaction_refs').doc(order.transactionRefKey),
            { status: 'approved', updatedAt: now },
            { merge: true }
          );
        }

        return { order: nextOrder, subscription: nextSub, prevExpiresAt: currentExp };
      });

      await syncUserEntitlementVisibility(services.db, result.order.uid, true, result.subscription.expiresAt);
      const endDateStr = formatSubDateAr(result.subscription.expiresAt);
      await recordSubscriptionAuditLog(services.db, {
        orderId: result.order.id,
        orderNumber: result.order.orderNumber,
        targetUid: result.order.uid,
        action: 'approve',
        actorUid: user.uid,
        actorEmail: user.email,
        note: `تفعيل لغاية ${endDateStr} (${result.order.durationDays} يوم)`,
        meta: {
          amountIqd: result.order.amountIqd,
          transactionRef: result.order.transactionRef || '',
          prevExpiresAt: result.prevExpiresAt,
          newExpiresAt: result.subscription.expiresAt,
        },
      });

      void sendPushNotificationToUser(result.order.uid, {
        title: 'تم تفعيل اشتراكك! 🎉',
        body: `تم تفعيل اشتراكك لغاية ${endDateStr}`,
        url: '/',
        tag: `sub_approved_${result.order.id}`,
        data: { type: 'subscription_approved', orderId: result.order.id, expiresAt: String(result.subscription.expiresAt) },
      });

      res.json({ order: result.order, subscription: result.subscription, endDateStr });
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'ORDER_NOT_FOUND') res.status(404).json({ error: 'الطلب غير موجود.' });
      else if (code === 'ALREADY_APPROVED') res.status(409).json({ error: 'هذا الطلب مفعّل مسبقاً.' });
      else if (code === 'MISSING_PROOF') res.status(400).json({ error: 'ما يصير التفعيل بدون صورة الوصل ورقم العملية.' });
      else res.status(500).json({ error: 'تعذر تفعيل الطلب.' });
    }
  });

  app.post('/api/subscriptions/admin/orders/:orderId/reject', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!isVerifiedAdminUser(user)) {
      res.status(403).json({ error: 'غير مصرح — للمشرف فقط.' });
      return;
    }
    const services = getFirebaseAdminServices();
    if (!services) {
      res.status(503).json({ error: 'مطلوب FIREBASE_SERVICE_ACCOUNT_JSON على السيرفر.' });
      return;
    }
    const orderId = String(req.params.orderId || '').trim();
    if (!/^[a-zA-Z0-9_-]{3,128}$/.test(orderId)) {
      res.status(400).json({ error: 'رقم الطلب غير صالح.' });
      return;
    }
    const reason = String(req.body?.reason || '').trim().slice(0, 400);
    if (reason.length < 2) {
      res.status(400).json({ error: 'اكتب سبب الرفض للمشترك.' });
      return;
    }
    const now = Date.now();
    const orderRef = services.db.collection('subscription_orders').doc(orderId);
    try {
      const decision = paymentProvider.computeRejectionDecision(reason);
      const updated = await services.db.runTransaction(async (tx) => {
        const snap = await tx.get(orderRef);
        if (!snap.exists) throw new Error('ORDER_NOT_FOUND');
        const order = snap.data() as ServerSubscriptionOrder;
        if (order.status === 'approved') throw new Error('ALREADY_APPROVED');
        const next: ServerSubscriptionOrder = {
          ...order,
          status: decision.nextStatus,
          rejectionReason: decision.note || reason,
          reviewedAt: now,
          reviewedByUid: user.uid,
          reviewedByEmail: user.email,
          updatedAt: now,
        };
        tx.set(orderRef, next);
        if (order.transactionRefKey) {
          tx.set(
            services.db.collection('used_transaction_refs').doc(order.transactionRefKey),
            { status: 'rejected', updatedAt: now },
            { merge: true }
          );
        }
        return next;
      });
      await recordSubscriptionAuditLog(services.db, {
        orderId: updated.id,
        orderNumber: updated.orderNumber,
        targetUid: updated.uid,
        action: 'reject',
        actorUid: user.uid,
        actorEmail: user.email,
        note: reason,
      });
      void sendPushNotificationToUser(updated.uid, {
        title: `انرفض طلب الاشتراك (${updated.orderNumber})`,
        body: `السبب: ${reason} — تگدر تعدّل الصورة أو رقم العملية وترسلها من جديد.`,
        url: '/',
        tag: `sub_rejected_${updated.id}`,
        data: { type: 'subscription_rejected', orderId: updated.id },
      });
      res.json({ order: updated });
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'ORDER_NOT_FOUND') res.status(404).json({ error: 'الطلب غير موجود.' });
      else if (code === 'ALREADY_APPROVED') res.status(409).json({ error: 'ما يصير ترفض طلب مفعّل.' });
      else res.status(500).json({ error: 'تعذر رفض الطلب.' });
    }
  });

  app.post('/api/subscriptions/admin/orders/:orderId/request-correction', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!isVerifiedAdminUser(user)) {
      res.status(403).json({ error: 'غير مصرح — للمشرف فقط.' });
      return;
    }
    const services = getFirebaseAdminServices();
    if (!services) {
      res.status(503).json({ error: 'مطلوب FIREBASE_SERVICE_ACCOUNT_JSON على السيرفر.' });
      return;
    }
    const orderId = String(req.params.orderId || '').trim();
    if (!/^[a-zA-Z0-9_-]{3,128}$/.test(orderId)) {
      res.status(400).json({ error: 'رقم الطلب غير صالح.' });
      return;
    }
    const note = String(req.body?.note || '').trim().slice(0, 400);
    if (note.length < 2) {
      res.status(400).json({ error: 'اكتب المطلوب تصحيحه للمشترك.' });
      return;
    }
    const now = Date.now();
    const orderRef = services.db.collection('subscription_orders').doc(orderId);
    try {
      const decision = paymentProvider.computeCorrectionDecision(note);
      const updated = await services.db.runTransaction(async (tx) => {
        const snap = await tx.get(orderRef);
        if (!snap.exists) throw new Error('ORDER_NOT_FOUND');
        const order = snap.data() as ServerSubscriptionOrder;
        if (order.status === 'approved') throw new Error('ALREADY_APPROVED');
        const next: ServerSubscriptionOrder = {
          ...order,
          status: decision.nextStatus,
          correctionNote: decision.note || note,
          reviewedAt: now,
          reviewedByUid: user.uid,
          reviewedByEmail: user.email,
          updatedAt: now,
        };
        tx.set(orderRef, next);
        return next;
      });
      await recordSubscriptionAuditLog(services.db, {
        orderId: updated.id,
        orderNumber: updated.orderNumber,
        targetUid: updated.uid,
        action: 'request_correction',
        actorUid: user.uid,
        actorEmail: user.email,
        note,
      });
      void sendPushNotificationToUser(updated.uid, {
        title: `مطلوب تصحيح لطلبك (${updated.orderNumber})`,
        body: `${note} — افتح شاشة الاشتراك وعدّل الصورة أو رقم العملية.`,
        url: '/',
        tag: `sub_correction_${updated.id}`,
        data: { type: 'subscription_correction', orderId: updated.id },
      });
      res.json({ order: updated });
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'ORDER_NOT_FOUND') res.status(404).json({ error: 'الطلب غير موجود.' });
      else if (code === 'ALREADY_APPROVED') res.status(409).json({ error: 'ما يصير تطلب تصحيح لطلب مفعّل.' });
      else res.status(500).json({ error: 'تعذر إرسال طلب التصحيح.' });
    }
  });

  app.get('/api/subscriptions/admin/plans', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!isVerifiedAdminUser(user)) {
      res.status(403).json({ error: 'غير مصرح.' });
      return;
    }
    const services = getFirebaseAdminServices();
    if (!services) {
      res.json({ items: DEFAULT_SUBSCRIPTION_PLANS });
      return;
    }
    const items = await ensureDefaultPlansInFirestore(services.db);
    res.json({ items });
  });

  app.post('/api/subscriptions/admin/plans', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!isVerifiedAdminUser(user)) {
      res.status(403).json({ error: 'غير مصرح.' });
      return;
    }
    const services = getFirebaseAdminServices();
    if (!services) {
      res.status(503).json({ error: 'مطلوب FIREBASE_SERVICE_ACCOUNT_JSON على السيرفر.' });
      return;
    }
    const rawId = String(req.body?.id || '').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
    const id = rawId && rawId.length >= 2 ? rawId.slice(0, 64) : `plan_${Date.now()}`;
    const nameAr = String(req.body?.nameAr || '').trim().slice(0, 80);
    const targetRole = req.body?.targetRole === 'company' ? 'company' : 'electrician';
    const priceIqd = Math.max(0, Math.min(50_000_000, Math.round(Number(req.body?.priceIqd) || 0)));
    const durationDays = Math.max(1, Math.min(3650, Math.round(Number(req.body?.durationDays) || 30)));
    const active = req.body?.active !== false;
    const sortOrder = Math.max(0, Math.min(1000, Math.round(Number(req.body?.sortOrder) || 10)));
    const featuresRaw = Array.isArray(req.body?.featuresAr) ? req.body.featuresAr : [];
    const featuresAr = featuresRaw
      .map((x: unknown) => String(x || '').trim().slice(0, 120))
      .filter(Boolean)
      .slice(0, 12);
    if (!nameAr) {
      res.status(400).json({ error: 'اكتب اسم الباقة.' });
      return;
    }
    const plan: SubscriptionPlanRecord = {
      id,
      nameAr,
      targetRole,
      priceIqd,
      durationDays,
      featuresAr,
      active,
      sortOrder,
      updatedAt: Date.now(),
    };
    await services.db.collection('subscriptionPlans').doc(id).set(plan);
    await recordSubscriptionAuditLog(services.db, {
      action: 'save_plan',
      actorUid: user.uid,
      actorEmail: user.email,
      note: `${plan.nameAr} — ${plan.priceIqd} د.ع / ${plan.durationDays} يوم`,
    });
    res.json({ plan });
  });

  app.delete('/api/subscriptions/admin/plans/:planId', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!isVerifiedAdminUser(user)) {
      res.status(403).json({ error: 'غير مصرح.' });
      return;
    }
    const services = getFirebaseAdminServices();
    if (!services) {
      res.status(503).json({ error: 'مطلوب FIREBASE_SERVICE_ACCOUNT_JSON على السيرفر.' });
      return;
    }
    const planId = String(req.params.planId || '').trim();
    if (!/^[a-zA-Z0-9_-]{2,64}$/.test(planId)) {
      res.status(400).json({ error: 'معرّف الباقة غير صالح.' });
      return;
    }
    await services.db.collection('subscriptionPlans').doc(planId).delete();
    await recordSubscriptionAuditLog(services.db, {
      action: 'delete_plan',
      actorUid: user.uid,
      actorEmail: user.email,
      note: `حذف باقة ${planId}`,
    });
    res.json({ ok: true });
  });

  app.post('/api/subscriptions/admin/payment-settings', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!isVerifiedAdminUser(user)) {
      res.status(403).json({ error: 'غير مصرح.' });
      return;
    }
    const services = getFirebaseAdminServices();
    if (!services) {
      res.status(503).json({ error: 'مطلوب FIREBASE_SERVICE_ACCOUNT_JSON على السيرفر.' });
      return;
    }
    const merchantName = String(req.body?.merchantName || 'كهربجي — سوبر كي').trim().slice(0, 80);
    const merchantNoteAr = String(req.body?.merchantNoteAr || '').trim().slice(0, 260);
    const merchantQrDataUrl = String(req.body?.merchantQrDataUrl || '').trim();
    if (merchantQrDataUrl) {
      if (!/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(merchantQrDataUrl)) {
        res.status(400).json({ error: 'صيغة صورة الـ QR غير صالحة (استخدم PNG أو JPG أو WebP).' });
        return;
      }
      if (merchantQrDataUrl.length > 650_000) {
        res.status(400).json({ error: 'حجم صورة الـ QR كبير — جرّب صورة أصغر.' });
        return;
      }
    }
    const settings: MerchantPaymentSettings = {
      providerId: paymentProvider.id,
      merchantName,
      merchantQrDataUrl,
      merchantNoteAr,
      updatedAt: Date.now(),
      updatedByEmail: user.email,
    };
    await services.db.collection('app_config').doc('payment_settings').set(settings, { merge: true });
    await recordSubscriptionAuditLog(services.db, {
      action: 'update_merchant_qr',
      actorUid: user.uid,
      actorEmail: user.email,
      note: merchantQrDataUrl ? 'تحديث صورة QR حساب التاجر' : 'تحديث بيانات التاجر',
    });
    res.json(settings);
  });

  app.get('/api/subscriptions/admin/audit-logs', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!isVerifiedAdminUser(user)) {
      res.status(403).json({ error: 'غير مصرح.' });
      return;
    }
    const services = getFirebaseAdminServices();
    if (!services) {
      res.json({ items: [] });
      return;
    }
    try {
      const snap = await services.db
        .collection('subscription_audit_logs')
        .orderBy('createdAt', 'desc')
        .limit(60)
        .get();
      res.json({ items: snap.docs.map((d) => d.data()) });
    } catch {
      const snap = await services.db.collection('subscription_audit_logs').limit(60).get();
      const items = snap.docs
        .map((d) => d.data())
        .sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
      res.json({ items });
    }
  });

  app.post('/api/subscriptions/admin/run-reminders', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!isVerifiedAdminUser(user)) {
      res.status(403).json({ error: 'غير مصرح.' });
      return;
    }
    const services = getFirebaseAdminServices();
    if (!services) {
      res.status(503).json({ error: 'مطلوب FIREBASE_SERVICE_ACCOUNT_JSON على السيرفر.' });
      return;
    }
    const stats = await runSubscriptionRemindersSweep(services.db);
    await recordSubscriptionAuditLog(services.db, {
      action: 'run_reminders',
      actorUid: user.uid,
      actorEmail: user.email,
      note: `فحص ${stats.scanned} اشتراك — تذكير: ${stats.reminded3dCount}، منتهي: ${stats.expiredCount}`,
    });
    res.json(stats);
  });

  app.get('/api/subscriptions/admin-list', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!isVerifiedAdminUser(user)) {
      res.status(403).json({ error: 'غير مصرح.' });
      return;
    }
    const services = getFirebaseAdminServices();
    if (services) {
      try {
        const snap = await services.db.collection('subscriptions').limit(150).get();
        const items = snap.docs
          .map((d) => normalizeSubStatus(d.data() as ServerSubscriptionRecord)!)
          .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        res.json({ items });
        return;
      } catch {
        // fallback below
      }
    }
    const store = loadSubsStore();
    const items = Object.values(store)
      .map((r) => normalizeSubStatus(r)!)
      .sort((a, b) => b.updatedAt - a.updatedAt);
    res.json({ items });
  });

  app.post('/api/subscriptions/admin-update', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!isVerifiedAdminUser(user)) {
      res.status(403).json({ error: 'غير مصرح.' });
      return;
    }
    const targetUid = typeof req.body?.uid === 'string' ? req.body.uid.trim() : '';
    const action = req.body?.action;
    const monthsRaw = Number(req.body?.months);
    const months =
      Number.isFinite(monthsRaw) && monthsRaw >= 1 && monthsRaw <= 12
        ? Math.round(monthsRaw)
        : 1;
    if (
      !targetUid ||
      (action !== 'activate_30d' &&
        action !== 'grant_months' &&
        action !== 'expire' &&
        action !== 'reject')
    ) {
      res.status(400).json({ error: 'طلب غير صالح.' });
      return;
    }
    const now = Date.now();
    const grantDays = action === 'grant_months' ? months * 30 : 30;
    const isActivating = action === 'activate_30d' || action === 'grant_months';
    const services = getFirebaseAdminServices();
    if (services) {
      const subRef = services.db.collection('subscriptions').doc(targetUid);
      const snap = await subRef.get();
      const prev: ServerSubscriptionRecord = snap.exists
        ? (snap.data() as ServerSubscriptionRecord)
        : {
            uid: targetUid,
            email: '',
            displayName: 'مشترك',
            role: req.body?.planId === 'company_monthly' ? 'company' : 'electrician',
            planId: req.body?.planId || 'electrician_pro',
            status: 'none',
            startedAt: now,
            expiresAt: 0,
            trialUsed: false,
            provider: 'manual',
            updatedAt: now,
          };
      const next: ServerSubscriptionRecord = {
        ...prev,
        status: isActivating ? 'active' : 'expired',
        startedAt: isActivating && prev.expiresAt <= now ? now : prev.startedAt || now,
        expiresAt: isActivating
          ? Math.max(now, prev.expiresAt || 0) + grantDays * 86_400_000
          : 0,
        reminded3dForExpiresAt: 0,
        remindedExpiredForExpiresAt: isActivating ? 0 : now,
        updatedAt: now,
      };
      await subRef.set(next);
      await syncUserEntitlementVisibility(services.db, targetUid, isActivating, next.expiresAt);
      await recordSubscriptionAuditLog(services.db, {
        targetUid,
        action: `direct_${action}`,
        actorUid: user.uid,
        actorEmail: user.email,
        note: isActivating
          ? `تفعيل مباشر لغاية ${formatSubDateAr(next.expiresAt)}`
          : 'إيقاف الاشتراك وإخفاء الظهور',
      });
      if (isActivating) {
        void sendPushNotificationToUser(targetUid, {
          title: 'تم تفعيل اشتراكك! 🎉',
          body: `تم تفعيل اشتراكك لغاية ${formatSubDateAr(next.expiresAt)}`,
          url: '/',
          tag: `sub_direct_${targetUid}`,
          data: { type: 'subscription_approved', expiresAt: String(next.expiresAt) },
        });
      }
      res.json({ record: next });
      return;
    }

    const store = loadSubsStore();
    const prev = store[targetUid] || {
      uid: targetUid,
      email: '',
      displayName: 'فائز تحدي الأسطى',
      role: 'electrician' as const,
      planId: 'electrician_pro',
      status: 'none' as const,
      startedAt: now,
      expiresAt: 0,
      trialUsed: false,
      provider: 'manual' as const,
      updatedAt: now,
    };
    const next: ServerSubscriptionRecord = {
      ...prev,
      status: isActivating ? 'active' : 'expired',
      expiresAt: isActivating ? Math.max(now, prev.expiresAt || 0) + grantDays * 86_400_000 : 0,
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

  // =========================================================================
  // Homeowner Market AI Advisor ("شنو أشتري؟")
  // =========================================================================
  app.post('/api/home-ai-buy', async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          code: 'MISSING_KEY',
          error: 'خدمة المساعد الذكي غير مضبوطة حالياً على السيرفر.',
        });
        return;
      }
      const rawQuestion = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
      if (rawQuestion.length < 3 || rawQuestion.length > 500) {
        res.status(400).json({ error: 'اكتب سؤالك (من 3 إلى 500 حرف).' });
        return;
      }

      const parsed = await withGeminiRetry(async () => {
        const interaction = await geminiClient.interactions.create({
          model: FAULT_AI_MODEL,
          store: false,
          generation_config: { thinking_level: 'minimal' },
          system_instruction:
            'أنت مستشار كهرباء عراقي تساعد صاحب بيت غير مختص يختار المواد الكهربائية المناسبة من السوق (قاطع/جوزة، سلك، منظم فولتية/أوفر لود، إيرث لكج، سويج، بلك، سبوت لايت). ' +
            'أجب بلغة عربية عراقية بسيطة وواضحة ومباشرة بدون تعقيد هندسي. ' +
            'اذكر المواصفات العملية (مثل قياس السلك 4 ملم أو جوزة 20 أمبير) ونصيحة سلامة واحدة مهمة، واقترح كلمات بحث قصيرة (searchKeywords) وتصنيفات مناسبة للبحث بالسوق مثل: قواطع، أسلاك وكابلات، منظمات جهد، مفاتيح وأفياش، إنارة، حماية وتأريض، طاقة شمسية.',
          input: `سؤال صاحب البيت: ${rawQuestion}`,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                advice: { type: 'string' },
                specsSummary: { type: 'string' },
                safetyTip: { type: 'string' },
                searchKeywords: { type: 'array', items: { type: 'string' } },
                suggestedCategories: { type: 'array', items: { type: 'string' } },
              },
              required: ['advice', 'specsSummary', 'safetyTip', 'searchKeywords', 'suggestedCategories'],
            },
          },
        });
        return extractJsonObject(interaction.output_text || '');
      }, 1);

      res.json({
        advice: typeof parsed.advice === 'string' ? parsed.advice.trim().slice(0, 700) : '',
        specsSummary: typeof parsed.specsSummary === 'string' ? parsed.specsSummary.trim().slice(0, 220) : '',
        safetyTip: typeof parsed.safetyTip === 'string' ? parsed.safetyTip.trim().slice(0, 240) : '',
        searchKeywords: cleanStringArray(parsed.searchKeywords, 6, 40),
        suggestedCategories: cleanStringArray(parsed.suggestedCategories, 4, 40),
      });
    } catch (err) {
      const info = getFriendlyGeminiError(err, 'home-ai-buy', FAULT_AI_MODEL);
      res.status(info.status).json({ error: info.message, code: info.code });
    }
  });

  // =========================================================================
  // Client <-> Homeowner Linking ("ربط الزبون بصاحب البيت") — Server-Authoritative
  // =========================================================================
  const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const INVITE_TTL_MS = 48 * 60 * 60 * 1000;
  const MAX_FAILED_INVITE_ATTEMPTS = 5;
  const INVITE_LOCKOUT_MS = 15 * 60 * 1000;
  const SHARED_ITEM_TYPES = new Set(['work', 'photo', 'materials', 'invoice', 'warranty', 'plan']);
  const inviteAttemptsMem = new Map<string, { count: number; lockedUntil: number }>();

  function generateInviteCode(): string {
    let out = '';
    for (let i = 0; i < 6; i += 1) {
      out += INVITE_ALPHABET[crypto.randomInt(0, INVITE_ALPHABET.length)];
    }
    return out;
  }

  function hashInviteCode(code: string): string {
    return crypto.createHash('sha256').update(code.trim().toUpperCase()).digest('hex');
  }

  function normalizeInviteCodeInput(raw: unknown): string {
    if (typeof raw !== 'string') return '';
    return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  }

  function safeShortString(val: unknown, maxLen: number): string {
    return typeof val === 'string' ? val.trim().slice(0, maxLen) : '';
  }

  function safeSafeImageDataUrl(val: unknown): string | undefined {
    if (typeof val !== 'string') return undefined;
    const trimmed = val.trim();
    if (!trimmed) return undefined;
    if (trimmed.length > 360000) return undefined;
    if (
      trimmed.startsWith('data:image/jpeg;base64,') ||
      trimmed.startsWith('data:image/webp;base64,') ||
      trimmed.startsWith('data:image/png;base64,') ||
      trimmed.startsWith('https://')
    ) {
      return trimmed;
    }
    return undefined;
  }

  async function checkAndRecordInviteAttempt(
    db: Firestore,
    uid: string,
    failed: boolean
  ): Promise<{ locked: boolean; remaining: number; lockedUntil: number }> {
    const now = Date.now();
    const mem = inviteAttemptsMem.get(uid) || { count: 0, lockedUntil: 0 };
    if (mem.lockedUntil > now) {
      return { locked: true, remaining: 0, lockedUntil: mem.lockedUntil };
    }
    const ref = db.collection('link_rate_limits').doc(uid);
    let currentCount = mem.count;
    let lockedUntil = mem.lockedUntil > now ? mem.lockedUntil : 0;
    try {
      const snap = await ref.get();
      if (snap.exists) {
        const d = snap.data() || {};
        const dbLocked = Number(d.lockedUntil) || 0;
        if (dbLocked > now) {
          inviteAttemptsMem.set(uid, { count: MAX_FAILED_INVITE_ATTEMPTS, lockedUntil: dbLocked });
          return { locked: true, remaining: 0, lockedUntil: dbLocked };
        }
        currentCount = Number(d.failedCount) || 0;
        if (Number(d.lastFailedAt || 0) < now - INVITE_LOCKOUT_MS) {
          currentCount = 0;
        }
      }
    } catch {
      // fall back to in-memory counter if needed
    }

    if (!failed) {
      inviteAttemptsMem.delete(uid);
      ref.delete().catch(() => undefined);
      return { locked: false, remaining: MAX_FAILED_INVITE_ATTEMPTS, lockedUntil: 0 };
    }

    const nextCount = currentCount + 1;
    if (nextCount >= MAX_FAILED_INVITE_ATTEMPTS) {
      lockedUntil = now + INVITE_LOCKOUT_MS;
      inviteAttemptsMem.set(uid, { count: nextCount, lockedUntil });
      await ref.set({ failedCount: nextCount, lockedUntil, lastFailedAt: now }).catch(() => undefined);
      return { locked: true, remaining: 0, lockedUntil };
    }
    inviteAttemptsMem.set(uid, { count: nextCount, lockedUntil: 0 });
    await ref.set({ failedCount: nextCount, lockedUntil: 0, lastFailedAt: now }).catch(() => undefined);
    return {
      locked: false,
      remaining: Math.max(0, MAX_FAILED_INVITE_ATTEMPTS - nextCount),
      lockedUntil: 0,
    };
  }

  function buildSanitizedSharedSnapshot(opts: {
    linkId: string;
    itemId: string;
    electricianUid: string;
    homeownerUid: string;
    itemType: string;
    includePriceOrDebt: boolean;
    payload: Record<string, unknown>;
    existingCreatedAt?: number;
    existingHidden?: boolean;
  }): Record<string, unknown> {
    const now = Date.now();
    const p = opts.payload || {};
    const snap: Record<string, unknown> = {
      id: opts.itemId,
      linkId: opts.linkId,
      electricianUid: opts.electricianUid,
      homeownerUid: opts.homeownerUid,
      itemType: opts.itemType,
      title: safeShortString(p.title, 120) || 'عنصر مشترك',
      summary: safeShortString(p.summary, 800),
      includePriceOrDebt: opts.includePriceOrDebt,
      hiddenByHomeowner: Boolean(opts.existingHidden),
      createdAt: opts.existingCreatedAt || now,
      updatedAt: now,
    };

    const dateStr = safeShortString(p.date, 40);
    if (dateStr) snap.date = dateStr;

    if (opts.itemType === 'photo' || opts.itemType === 'plan') {
      const safeImg = safeSafeImageDataUrl(p.imageDataUrl);
      if (safeImg) snap.imageDataUrl = safeImg;
    }

    if (opts.itemType === 'materials' && Array.isArray(p.lines)) {
      snap.lines = p.lines
        .filter((ln): ln is Record<string, unknown> => Boolean(ln && typeof ln === 'object'))
        .slice(0, 80)
        .map((ln) => ({
          name: safeShortString(ln.name, 100) || 'مادة',
          qty: Math.max(0, Number(ln.qty) || 0),
          unit: safeShortString(ln.unit, 24) || 'قطعة',
        }));
    }

    if (opts.itemType === 'warranty') {
      const months = Number(p.warrantyMonths);
      if (Number.isFinite(months) && months > 0 && months <= 120) {
        snap.warrantyMonths = Math.round(months);
      }
      const until = safeShortString(p.warrantyUntil, 40);
      if (until) snap.warrantyUntil = until;
    }

    // Strict privacy rule: NEVER share prices, totals, or debts unless explicitly opted in.
    if (opts.includePriceOrDebt) {
      if (Number.isFinite(Number(p.amountIqd)) && Number(p.amountIqd) >= 0) {
        snap.amountIqd = Math.round(Number(p.amountIqd));
      }
      if (Number.isFinite(Number(p.paidAmountIqd)) && Number(p.paidAmountIqd) >= 0) {
        snap.paidAmountIqd = Math.round(Number(p.paidAmountIqd));
      }
      if (Number.isFinite(Number(p.remainingAmountIqd)) && Number(p.remainingAmountIqd) >= 0) {
        snap.remainingAmountIqd = Math.round(Number(p.remainingAmountIqd));
      }
    }

    return snap;
  }

  function handleAdminUnavailable(res: Response): void {
    res.status(503).json({
      code: 'ADMIN_UNAVAILABLE',
      error: 'خدمة الربط على السيرفر تتطلب تفعيل مفتاح FIREBASE_SERVICE_ACCOUNT_JSON.',
    });
  }

  app.post('/api/links/create-invite', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!user) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول أولاً لإنشاء رمز الربط.' });
      return;
    }
    const services = getFirebaseAdminServices();
    if (!services) {
      handleAdminUnavailable(res);
      return;
    }
    try {
      const clientKey = safeShortString(req.body?.clientKey, 120);
      const clientName = safeShortString(req.body?.clientName, 80);
      if (!clientKey || !clientName) {
        res.status(400).json({ error: 'بيانات الزبون غير مكتملة.' });
        return;
      }

      const electricianName =
        safeShortString(req.body?.electricianName, 80) || user.email.split('@')[0] || 'كهربائي';
      const electricianPhoto = safeSafeImageDataUrl(req.body?.electricianPhoto) || '';
      const electricianPhone = safeShortString(req.body?.electricianPhone, 32);
      const governorate = safeShortString(req.body?.governorate, 40) || 'بغداد';

      const now = Date.now();
      const expiresAt = now + INVITE_TTL_MS;

      // Ensure unique code hash
      let code = '';
      let codeHash = '';
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const candidate = generateInviteCode();
        const candidateHash = hashInviteCode(candidate);
        const existingSnap = await services.db.collection('link_invites').doc(candidateHash).get();
        if (!existingSnap.exists) {
          code = candidate;
          codeHash = candidateHash;
          break;
        }
      }
      if (!code || !codeHash) {
        res.status(500).json({ error: 'تعذر توليد رمز دعوة فريد، حاول مجدداً.' });
        return;
      }

      const linkIdSafeKey = crypto
        .createHash('sha1')
        .update(`${user.uid}::${clientKey}`)
        .digest('hex')
        .slice(0, 16);
      const linkId = `lnk_${user.uid.slice(0, 12)}_${linkIdSafeKey}`;
      const linkRef = services.db.collection('links').doc(linkId);
      const existingLink = await linkRef.get();
      const existingData = existingLink.exists ? existingLink.data() || {} : {};

      const batch = services.db.batch();
      batch.set(
        linkRef,
        {
          id: linkId,
          electricianUid: user.uid,
          electricianName,
          electricianPhoto,
          electricianPhone,
          governorate,
          clientKey,
          clientName,
          homeownerUid: existingData.status === 'linked' ? existingData.homeownerUid || null : null,
          homeownerName: existingData.status === 'linked' ? existingData.homeownerName || '' : '',
          status: existingData.status === 'linked' ? 'linked' : 'pending',
          createdAt: Number(existingData.createdAt) || now,
          expiresAt,
          rcdIntervalMonths: Number(existingData.rcdIntervalMonths) || 6,
          rcdNextDueAt: existingData.rcdNextDueAt || null,
          updatedAt: now,
        },
        { merge: true }
      );
      batch.set(services.db.collection('link_invites').doc(codeHash), {
        linkId,
        electricianUid: user.uid,
        electricianName,
        electricianPhoto,
        governorate,
        used: false,
        createdAt: now,
        expiresAt,
      });
      await batch.commit();

      res.json({
        ok: true,
        linkId,
        code,
        expiresAt,
        status: existingData.status === 'linked' ? 'linked' : 'pending',
      });
    } catch (err) {
      console.error('[links:create-invite]', err instanceof Error ? err.message : String(err));
      res.status(500).json({ error: 'تعذر إنشاء رمز الدعوة حالياً.' });
    }
  });

  app.post('/api/links/lookup', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!user) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول أولاً.' });
      return;
    }
    const services = getFirebaseAdminServices();
    if (!services) {
      handleAdminUnavailable(res);
      return;
    }
    try {
      const preCheck = await services.db.collection('link_rate_limits').doc(user.uid).get().catch(() => null);
      const now = Date.now();
      const mem = inviteAttemptsMem.get(user.uid);
      if (
        (mem && mem.lockedUntil > now) ||
        (preCheck?.exists && Number(preCheck.data()?.lockedUntil || 0) > now)
      ) {
        const until = Math.max(
          mem?.lockedUntil || 0,
          Number(preCheck?.data()?.lockedUntil || 0)
        );
        const mins = Math.max(1, Math.ceil((until - now) / 60000));
        res.status(429).json({
          error: `تجاوزت 5 محاولات خاطئة. حاول بعد ${mins} دقيقة.`,
          lockedUntil: until,
        });
        return;
      }

      const code = normalizeInviteCodeInput(req.body?.code);
      if (code.length !== 6) {
        const attempt = await checkAndRecordInviteAttempt(services.db, user.uid, true);
        res.status(400).json({
          error: attempt.locked
            ? 'تجاوزت 5 محاولات خاطئة. تم إيقاف الإدخال مؤقتاً لمدة 15 دقيقة.'
            : `الرمز غير صالح (متبقي ${attempt.remaining} محاولات).`,
          remainingAttempts: attempt.remaining,
        });
        return;
      }

      const codeHash = hashInviteCode(code);
      const inviteSnap = await services.db.collection('link_invites').doc(codeHash).get();
      if (!inviteSnap.exists) {
        const attempt = await checkAndRecordInviteAttempt(services.db, user.uid, true);
        res.status(404).json({
          error: attempt.locked
            ? 'تجاوزت 5 محاولات خاطئة. تم إيقاف الإدخال مؤقتاً لمدة 15 دقيقة.'
            : `رمز الدعوة غير صحيح (متبقي ${attempt.remaining} محاولات).`,
          remainingAttempts: attempt.remaining,
        });
        return;
      }

      const inv = inviteSnap.data() || {};
      if (inv.used || Number(inv.expiresAt || 0) <= now) {
        res.status(410).json({
          error: inv.used ? 'هذا الرمز استُخدم مسبقاً (لمرة واحدة فقط).' : 'انتهت صلاحية هذا الرمز (48 ساعة).',
        });
        return;
      }
      if (inv.electricianUid === user.uid) {
        res.status(400).json({ error: 'لا يمكنك ربط حسابك بنفسك.' });
        return;
      }

      await checkAndRecordInviteAttempt(services.db, user.uid, false);

      res.json({
        ok: true,
        preview: {
          linkId: String(inv.linkId || ''),
          electricianName: safeShortString(inv.electricianName, 80) || 'كهربائي',
          electricianPhoto: safeSafeImageDataUrl(inv.electricianPhoto) || '',
          governorate: safeShortString(inv.governorate, 40) || '',
          expiresAt: Number(inv.expiresAt) || 0,
        },
      });
    } catch (err) {
      console.error('[links:lookup]', err instanceof Error ? err.message : String(err));
      res.status(500).json({ error: 'تعذر التحقق من رمز الدعوة حالياً.' });
    }
  });

  app.post('/api/links/respond', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!user) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول أولاً.' });
      return;
    }
    const services = getFirebaseAdminServices();
    if (!services) {
      handleAdminUnavailable(res);
      return;
    }
    try {
      const code = normalizeInviteCodeInput(req.body?.code);
      const decision = req.body?.decision === 'approve' ? 'approve' : req.body?.decision === 'reject' ? 'reject' : '';
      const homeownerName =
        safeShortString(req.body?.homeownerName, 80) || user.email.split('@')[0] || 'صاحب بيت';

      if (code.length !== 6 || !decision) {
        res.status(400).json({ error: 'بيانات الطلب غير مكتملة.' });
        return;
      }

      const codeHash = hashInviteCode(code);
      const inviteRef = services.db.collection('link_invites').doc(codeHash);
      const now = Date.now();

      const txResult = await services.db.runTransaction(async (tx) => {
        const invSnap = await tx.get(inviteRef);
        if (!invSnap.exists) {
          throw new Error('NOT_FOUND');
        }
        const inv = invSnap.data() || {};
        if (inv.used) throw new Error('ALREADY_USED');
        if (Number(inv.expiresAt || 0) <= now) throw new Error('EXPIRED');
        if (inv.electricianUid === user.uid) throw new Error('SELF_LINK');

        const linkRef = services.db.collection('links').doc(String(inv.linkId));
        const linkSnap = await tx.get(linkRef);
        if (!linkSnap.exists) throw new Error('LINK_MISSING');

        tx.update(inviteRef, {
          used: true,
          usedAt: now,
          usedByUid: user.uid,
          decision,
        });

        if (decision === 'approve') {
          tx.update(linkRef, {
            homeownerUid: user.uid,
            homeownerName,
            status: 'linked',
            linkedAt: now,
            disconnectedAt: null,
            disconnectedBy: null,
            updatedAt: now,
          });
        } else {
          tx.update(linkRef, {
            status: 'rejected',
            updatedAt: now,
          });
        }

        return {
          linkId: String(inv.linkId),
          electricianUid: String(inv.electricianUid),
          electricianName: safeShortString(inv.electricianName, 80) || 'كهربائي',
        };
      });

      if (decision === 'approve') {
        void sendPushNotificationToUser(txResult.electricianUid, {
          title: 'تم قبول ربط الزبون ✓',
          body: `وافق ${homeownerName} على ربط ملف بيته بحسابك.`,
          url: '/',
          tag: `link-accepted-${txResult.linkId}`,
          data: { type: 'link_accepted', linkId: txResult.linkId },
        }).catch(() => undefined);
      }

      res.json({
        ok: true,
        status: decision === 'approve' ? 'linked' : 'rejected',
        linkId: txResult.linkId,
        electricianName: txResult.electricianName,
      });
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'NOT_FOUND') {
        res.status(404).json({ error: 'رمز الدعوة غير صحيح.' });
      } else if (code === 'ALREADY_USED') {
        res.status(410).json({ error: 'تم استخدام هذا الرمز مسبقاً.' });
      } else if (code === 'EXPIRED') {
        res.status(410).json({ error: 'انتهت صلاحية رمز الدعوة.' });
      } else if (code === 'SELF_LINK') {
        res.status(400).json({ error: 'لا يمكنك ربط حسابك بنفسك.' });
      } else {
        console.error('[links:respond]', code);
        res.status(500).json({ error: 'تعذر تنفيذ الموافقة حالياً.' });
      }
    }
  });

  app.post('/api/links/share-item', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!user) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول أولاً.' });
      return;
    }
    const services = getFirebaseAdminServices();
    if (!services) {
      handleAdminUnavailable(res);
      return;
    }
    try {
      const linkId = safeShortString(req.body?.linkId, 128);
      const itemId = safeShortString(req.body?.itemId, 128).replace(/[^a-zA-Z0-9_-]/g, '_');
      const itemType = safeShortString(req.body?.itemType, 24);
      const enabled = Boolean(req.body?.enabled);
      const includePriceOrDebt = Boolean(req.body?.includePriceOrDebt);
      const payload =
        req.body?.payload && typeof req.body.payload === 'object'
          ? (req.body.payload as Record<string, unknown>)
          : {};

      if (!linkId || !itemId || !SHARED_ITEM_TYPES.has(itemType)) {
        res.status(400).json({ error: 'بيانات العنصر غير صالحة.' });
        return;
      }

      const linkRef = services.db.collection('links').doc(linkId);
      const linkSnap = await linkRef.get();
      if (!linkSnap.exists) {
        res.status(404).json({ error: 'الرابط غير موجود.' });
        return;
      }
      const link = linkSnap.data() || {};
      if (link.electricianUid !== user.uid) {
        res.status(403).json({ error: 'غير مصرح لك بتعديل هذا الرابط.' });
        return;
      }

      const itemRef = linkRef.collection('sharedItems').doc(itemId);
      if (!enabled) {
        await itemRef.delete();
        res.json({ ok: true, shared: false, itemId });
        return;
      }

      if (link.status !== 'linked' || !link.homeownerUid) {
        res.status(400).json({ error: 'الزبون غير مرتبط بصاحب البيت حالياً.' });
        return;
      }

      const existingSnap = await itemRef.get();
      const existingData = existingSnap.exists ? existingSnap.data() || {} : null;
      const snapshot = buildSanitizedSharedSnapshot({
        linkId,
        itemId,
        electricianUid: user.uid,
        homeownerUid: String(link.homeownerUid),
        itemType,
        includePriceOrDebt,
        payload,
        existingCreatedAt: existingData ? Number(existingData.createdAt) || undefined : undefined,
        existingHidden: existingData ? Boolean(existingData.hiddenByHomeowner) : false,
      });

      await itemRef.set(snapshot);

      if (!existingSnap.exists) {
        void sendPushNotificationToUser(String(link.homeownerUid), {
          title: 'مشاركة جديدة في ملف بيتي',
          body: `شارك معك ${safeShortString(link.electricianName, 60) || 'الكهربائي'}: ${String(snapshot.title || 'عنصر جديد')}`,
          url: '/',
          tag: `shared-${linkId}-${itemId}`,
          data: { type: 'shared_item', linkId, itemId },
        }).catch(() => undefined);
      }

      res.json({ ok: true, shared: true, itemId, item: snapshot });
    } catch (err) {
      console.error('[links:share-item]', err instanceof Error ? err.message : String(err));
      res.status(500).json({ error: 'تعذر تحديث مشاركة العنصر حالياً.' });
    }
  });

  app.post('/api/links/disconnect', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!user) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول أولاً.' });
      return;
    }
    const services = getFirebaseAdminServices();
    if (!services) {
      handleAdminUnavailable(res);
      return;
    }
    try {
      const linkId = safeShortString(req.body?.linkId, 128);
      if (!linkId) {
        res.status(400).json({ error: 'معرّف الرابط مفقود.' });
        return;
      }
      const linkRef = services.db.collection('links').doc(linkId);
      const snap = await linkRef.get();
      if (!snap.exists) {
        res.status(404).json({ error: 'الرابط غير موجود.' });
        return;
      }
      const d = snap.data() || {};
      if (d.electricianUid !== user.uid && d.homeownerUid !== user.uid) {
        res.status(403).json({ error: 'غير مصرح بفصل هذا الرابط.' });
        return;
      }
      const now = Date.now();
      await linkRef.update({
        status: 'disconnected',
        disconnectedAt: now,
        disconnectedBy: user.uid,
        updatedAt: now,
      });
      res.json({ ok: true, status: 'disconnected' });
    } catch (err) {
      console.error('[links:disconnect]', err instanceof Error ? err.message : String(err));
      res.status(500).json({ error: 'تعذر فصل الربط حالياً.' });
    }
  });

  app.post('/api/links/rcd-reminder', async (req: Request, res: Response) => {
    const user = await verifyFirebaseBearerToken(req);
    if (!user) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول أولاً.' });
      return;
    }
    const services = getFirebaseAdminServices();
    if (!services) {
      handleAdminUnavailable(res);
      return;
    }
    try {
      const linkId = safeShortString(req.body?.linkId, 128);
      const rawMonths = Number(req.body?.intervalMonths);
      const intervalMonths = Number.isFinite(rawMonths)
        ? Math.max(1, Math.min(24, Math.round(rawMonths)))
        : 6;

      if (!linkId) {
        res.status(400).json({ error: 'معرّف الرابط مفقود.' });
        return;
      }
      const linkRef = services.db.collection('links').doc(linkId);
      const snap = await linkRef.get();
      if (!snap.exists) {
        res.status(404).json({ error: 'الرابط غير موجود.' });
        return;
      }
      const d = snap.data() || {};
      if (d.electricianUid !== user.uid) {
        res.status(403).json({ error: 'غير مصرح بتعديل تذكير الإيرث لكج.' });
        return;
      }

      const now = Date.now();
      const nextDueAt = now + intervalMonths * 30 * 24 * 60 * 60 * 1000;
      await linkRef.update({
        rcdIntervalMonths: intervalMonths,
        rcdNextDueAt: nextDueAt,
        updatedAt: now,
      });

      if (d.status === 'linked' && d.homeownerUid) {
        void sendPushNotificationToUser(String(d.homeownerUid), {
          title: 'تذكير فحص الإيرث لكج (RCD)',
          body: `تم ضبط تذكير دوري كل ${intervalMonths} أشهر للضغط على زر فحص جوزة الإيرث لكج لحماية بيتك.`,
          url: '/',
          tag: `rcd-${linkId}`,
          data: { type: 'rcd_reminder', linkId },
        }).catch(() => undefined);
      }

      res.json({ ok: true, rcdIntervalMonths: intervalMonths, rcdNextDueAt: nextDueAt });
    } catch (err) {
      console.error('[links:rcd-reminder]', err instanceof Error ? err.message : String(err));
      res.status(500).json({ error: 'تعذر حفظ تذكير الإيرث لكج.' });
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
