import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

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

function getFriendlyGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 503,
      message: 'مفتاح الذكاء الاصطناعي غير مضبوط أو غير صالح على السيرفر.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'تم تجاوز حد الطلبات المؤقت، حاول بعد دقيقة.',
    };
  }
  return {
    status: 502,
    message: 'تعذّر الاتصال بخدمة الذكاء الاصطناعي حالياً، حاول مرة أخرى.',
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
      res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, aiConfigured: Boolean(process.env.GEMINI_API_KEY) });
  });

  // 1) Ceiling sketch/plan photo -> editable rooms & electrical elements
  app.post('/api/ceiling-analyze', async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'خدمة الذكاء الاصطناعي غير مفعلة حالياً على السيرفر.',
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

      const interaction = await geminiClient.interactions.create({
        model: 'gemini-helium',
        store: false,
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

      const rawText = interaction.output_text?.trim() || '{}';
      const parsed = JSON.parse(rawText) as {
        rooms?: Array<Record<string, unknown>>;
        elements?: Array<Record<string, unknown>>;
      };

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
      const info = getFriendlyGeminiError(err);
      res.status(info.status).json({ error: info.message });
    }
  });

  // 2) Ask AI about an electrical fault in simple Iraqi Arabic
  app.post('/api/fault-ask', async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'خدمة الذكاء الاصطناعي غير مفعلة حالياً على السيرفر.',
        });
        return;
      }

      const rawQuestion = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
      if (rawQuestion.length < 3 || rawQuestion.length > 600) {
        res.status(400).json({
          error: 'اكتب وصف العطل (من 3 إلى 600 حرف) حتى نقدر نشخّصه لك.',
        });
        return;
      }

      const interaction = await geminiClient.interactions.create({
        model: 'gemini-helium',
        store: false,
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

      const rawText = interaction.output_text?.trim() || '{}';
      const parsed = JSON.parse(rawText) as Record<string, unknown>;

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
      const info = getFriendlyGeminiError(err);
      res.status(info.status).json({ error: info.message });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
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
