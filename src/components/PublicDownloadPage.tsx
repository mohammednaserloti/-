import React, { useEffect, useState } from 'react';
import {
  APP_LOGO_PATH,
  APP_NAME,
  APP_SUBTITLE,
  CONTACT_PHONE,
  DEVELOPER_NAME,
} from '../config/branding';
import {
  ArrowRight,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Info,
  Loader2,
  Phone,
  Shield,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';

export type PublicPageMode = 'download' | 'privacy' | 'terms';

const PACKAGE_ID = 'com.lightplus.kahrabji';
const GITHUB_RELEASES_API = 'https://api.github.com/repos/mohammednaserloti/-/releases/latest';
const GITHUB_RELEASES_PAGE = 'https://github.com/mohammednaserloti/-/releases/latest';

interface LatestReleaseInfo {
  tag: string;
  apkName: string | null;
  apkUrl: string | null;
  apkSizeBytes: number | null;
  publishedAt: string | null;
  sha256: string | null;
  sha1: string | null;
}

function formatFileSize(bytes: number | null): string | null {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return null;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatArabicDate(iso: string | null): string | null {
  if (!iso) return null;
  try {
    return new Date(iso).toLocaleDateString('ar-IQ', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  } catch {
    return null;
  }
}

function extractHash(body: string, labelPattern: RegExp): string | null {
  const match = body.match(labelPattern);
  return match ? match[1].trim() : null;
}

function navigateTo(path: string, setMode: (m: PublicPageMode) => void) {
  try {
    window.history.pushState({}, '', path);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch {
    // ignore history errors
  }
  if (path.startsWith('/privacy')) setMode('privacy');
  else if (path.startsWith('/terms')) setMode('terms');
  else setMode('download');
}

export const PublicDownloadPage: React.FC<{ initialMode: PublicPageMode }> = ({
  initialMode,
}) => {
  const [mode, setMode] = useState<PublicPageMode>(initialMode);
  const [release, setRelease] = useState<LatestReleaseInfo | null>(null);
  const [loading, setLoading] = useState(initialMode === 'download');
  const [fetchFailed, setFetchFailed] = useState(false);

  useEffect(() => {
    const onPopState = () => {
      const p = window.location.pathname.toLowerCase().replace(/\/+$/, '') || '/download';
      if (p === '/privacy') setMode('privacy');
      else if (p === '/terms') setMode('terms');
      else setMode('download');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (mode !== 'download' || release) return;
    let active = true;
    setLoading(true);
    setFetchFailed(false);

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 9000);

    fetch(GITHUB_RELEASES_API, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error('release fetch failed');
        return (await res.json()) as {
          tag_name?: string;
          published_at?: string;
          body?: string;
          assets?: {
            name?: string;
            size?: number;
            browser_download_url?: string;
          }[];
        };
      })
      .then((data) => {
        if (!active) return;
        const assets = Array.isArray(data.assets) ? data.assets : [];
        const apkAsset = assets.find(
          (a) => typeof a.name === 'string' && a.name.toLowerCase().endsWith('.apk')
        );
        const body = typeof data.body === 'string' ? data.body : '';
        setRelease({
          tag: String(data.tag_name || '').trim(),
          apkName: apkAsset?.name || null,
          apkUrl: apkAsset?.browser_download_url || null,
          apkSizeBytes: typeof apkAsset?.size === 'number' ? apkAsset.size : null,
          publishedAt: data.published_at || null,
          sha256: extractHash(body, /SHA-256:\*?\*?\s*`?([a-fA-F0-9]{64})`?/i),
          sha1: extractHash(body, /SHA-1:\*?\*?\s*`?([a-fA-F0-9:]{40,59})`?/i),
        });
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setFetchFailed(true);
        setLoading(false);
      })
      .finally(() => {
        window.clearTimeout(timer);
      });

    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [mode, release]);

  const downloadHref = release?.apkUrl || GITHUB_RELEASES_PAGE;
  const formattedSize = formatFileSize(release?.apkSizeBytes ?? null);
  const formattedDate = formatArabicDate(release?.publishedAt ?? null);

  return (
    <div
      dir="rtl"
      className="min-h-screen bg-[#0c0e14] text-slate-100 flex flex-col selection:bg-cyan-500/30"
    >
      {/* Top Bar */}
      <header className="border-b border-white/10 bg-[#10141d]/90 backdrop-blur-md sticky top-0 z-20">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <a
            href="/download"
            onClick={(e) => {
              e.preventDefault();
              navigateTo('/download', setMode);
            }}
            className="flex items-center gap-2.5 min-w-0"
          >
            <img
              src={APP_LOGO_PATH}
              alt={APP_NAME}
              className="w-9 h-9 rounded-xl object-cover ring-1 ring-white/15 shrink-0"
            />
            <div className="min-w-0">
              <div className="font-extrabold text-sm text-white leading-tight truncate">
                {APP_NAME}
              </div>
              <div className="text-[11px] text-slate-400 truncate">{DEVELOPER_NAME}</div>
            </div>
          </a>

          <a
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-cyan-300 hover:text-cyan-200 px-3 py-1.5 rounded-lg border border-cyan-400/30 bg-cyan-500/10 transition-colors shrink-0"
          >
            <span>فتح التطبيق</span>
            <ArrowRight className="w-3.5 h-3.5 rotate-180" />
          </a>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-3xl w-full mx-auto px-4 py-6 sm:py-10 space-y-6">
        {/* Sub-navigation */}
        <nav className="flex items-center gap-2 border-b border-white/10 pb-3 text-xs font-bold">
          <a
            href="/download"
            onClick={(e) => {
              e.preventDefault();
              navigateTo('/download', setMode);
            }}
            className={`px-3 py-1.5 rounded-lg transition-colors inline-flex items-center gap-1.5 ${
              mode === 'download'
                ? 'bg-cyan-500 text-slate-950'
                : 'text-slate-300 hover:bg-white/5'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            <span>تحميل التطبيق</span>
          </a>
          <a
            href="/privacy"
            onClick={(e) => {
              e.preventDefault();
              navigateTo('/privacy', setMode);
            }}
            className={`px-3 py-1.5 rounded-lg transition-colors inline-flex items-center gap-1.5 ${
              mode === 'privacy'
                ? 'bg-cyan-500 text-slate-950'
                : 'text-slate-300 hover:bg-white/5'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            <span>سياسة الخصوصية</span>
          </a>
          <a
            href="/terms"
            onClick={(e) => {
              e.preventDefault();
              navigateTo('/terms', setMode);
            }}
            className={`px-3 py-1.5 rounded-lg transition-colors inline-flex items-center gap-1.5 ${
              mode === 'terms'
                ? 'bg-cyan-500 text-slate-950'
                : 'text-slate-300 hover:bg-white/5'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>شروط الاستخدام</span>
          </a>
        </nav>

        {mode === 'download' && (
          <div className="space-y-6">
            {/* Hero Download Card */}
            <section className="rounded-3xl bg-gradient-to-b from-[#151b28] to-[#10141d] border border-white/10 p-6 sm:p-8 shadow-2xl">
              <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5 text-center sm:text-right">
                <img
                  src={APP_LOGO_PATH}
                  alt={APP_NAME}
                  className="w-24 h-24 rounded-3xl object-cover ring-2 ring-cyan-400/40 shadow-lg shrink-0"
                />
                <div className="flex-1 min-w-0 space-y-2">
                  <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                    تطبيق {APP_NAME} للأندرويد
                  </h1>
                  <p className="text-sm text-slate-300 leading-relaxed">{APP_SUBTITLE}</p>
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-4 gap-y-1.5 text-xs text-slate-400 pt-1">
                    <span>
                      المطوّر: <strong className="text-slate-200">{DEVELOPER_NAME}</strong>
                    </span>
                    <span dir="ltr" className="font-mono text-slate-300">
                      {PACKAGE_ID}
                    </span>
                  </div>
                </div>
              </div>

              {/* Release Meta Row */}
              <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div className="rounded-2xl bg-black/25 border border-white/10 p-3">
                  <div className="text-slate-400 mb-0.5">أحدث إصدار</div>
                  <div className="font-bold text-white font-mono">
                    {loading ? 'جاري التحقق...' : release?.tag || 'متوفر على GitHub'}
                  </div>
                </div>
                <div className="rounded-2xl bg-black/25 border border-white/10 p-3">
                  <div className="text-slate-400 mb-0.5">حجم الملف</div>
                  <div className="font-bold text-white font-mono">
                    {formattedSize || (loading ? '...' : 'APK مباشر')}
                  </div>
                </div>
                <div className="col-span-2 sm:col-span-1 rounded-2xl bg-black/25 border border-white/10 p-3">
                  <div className="text-slate-400 mb-0.5">تاريخ النشر</div>
                  <div className="font-bold text-white">
                    {formattedDate || (loading ? '...' : 'آخر تحديث رسمي')}
                  </div>
                </div>
              </div>

              {/* Primary Download CTA */}
              <div className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <a
                  href={downloadHref}
                  rel="noopener noreferrer"
                  className="flex-1 inline-flex items-center justify-center gap-2.5 py-3.5 px-6 rounded-2xl bg-cyan-500 hover:bg-cyan-400 active:scale-[0.99] text-slate-950 font-extrabold text-sm sm:text-base shadow-lg shadow-cyan-500/20 transition-all"
                >
                  {loading ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <Download className="w-5 h-5" />
                  )}
                  <span>
                    {release?.apkName
                      ? `تحميل APK (${release.apkName})`
                      : 'تحميل أحدث نسخة APK'}
                  </span>
                </a>
                <a
                  href={GITHUB_RELEASES_PAGE}
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 py-3.5 px-4 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 font-bold text-xs transition-colors"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>صفحة الإصدارات</span>
                </a>
              </div>

              {fetchFailed && (
                <p className="mt-3 text-xs text-amber-300/90">
                  تعذر جلب بيانات الإصدار تلقائياً — زر التحميل سينقلك مباشرة إلى صفحة أحدث إصدار رسمي على GitHub.
                </p>
              )}
            </section>

            {/* Installation Steps */}
            <section className="rounded-3xl bg-[#121620] border border-white/10 p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-cyan-400" />
                <h2 className="text-lg font-extrabold text-white">خطوات التثبيت على الأندرويد</h2>
              </div>

              <ol className="space-y-3 text-sm text-slate-200 leading-relaxed">
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-400/30 flex items-center justify-center text-xs font-extrabold shrink-0 mt-0.5">
                    1
                  </span>
                  <span>
                    اضغط على زر <strong>تحميل APK</strong> أعلاه وانتظر اكتمال تنزيل ملف التطبيق.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-400/30 flex items-center justify-center text-xs font-extrabold shrink-0 mt-0.5">
                    2
                  </span>
                  <span>
                    افتح الملف من إشعار التنزيل أو تطبيق <strong>الملفات / Downloads</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-400/30 flex items-center justify-center text-xs font-extrabold shrink-0 mt-0.5">
                    3
                  </span>
                  <span>
                    إذا طلب منك النظام السماح، فعّل خيار <strong>التثبيت من هذا المصدر</strong> للمتصفح ثم ارجع واضغط <strong>تثبيت</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-400/30 flex items-center justify-center text-xs font-extrabold shrink-0 mt-0.5">
                    4
                  </span>
                  <span>
                    بعد انتهاء التثبيت افتح تطبيق <strong>{APP_NAME}</strong> — كل التحديثات القادمة ستُثبّت من داخل التطبيق دون فقدان بياناتك.
                  </span>
                </li>
              </ol>

              {/* Required exact Play Protect scan notice */}
              <div className="rounded-2xl bg-amber-500/10 border border-amber-400/30 p-4 flex items-start gap-3">
                <Info className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="text-sm font-extrabold text-amber-200">
                    إذا ظهرت رسالة فحص التطبيق اضغط فحص التطبيق
                  </div>
                  <p className="text-xs text-amber-100/80 leading-relaxed">
                    لأن التطبيق يُنزّل خارج متجر Google Play مباشرةً من صفحتنا الرسمية، قد يطلب Google Play Protect فحص الملف قبل التثبيت. الفحص طبيعي وآمن تماماً.
                  </p>
                </div>
              </div>
            </section>

            {/* Security & Hashes */}
            <section className="rounded-3xl bg-[#121620] border border-white/10 p-6 space-y-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-400" />
                <h2 className="text-base font-extrabold text-white">الأمان والتحقق من سلامة الملف</h2>
              </div>
              <ul className="space-y-2 text-xs text-slate-300">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>جميع الاتصالات مشفّرة عبر HTTPS فقط (لا يُسمح باتصالات HTTP غير آمنة).</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>
                    لا يطلب التطبيق صلاحيات SMS أو الموقع الجغرافي أو جهات الاتصال أو الوصول الواسع للملفات.
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>يُوقّع التطبيق بمفتاح ثابت لضمان استمرار التحديثات وتسجيل الدخول بـ Google بأمان.</span>
                </li>
              </ul>

              {(release?.sha256 || release?.sha1) && (
                <div className="mt-3 pt-3 border-t border-white/10 space-y-2 text-[11px]">
                  {release.sha256 && (
                    <div className="rounded-xl bg-black/30 p-2.5 border border-white/5">
                      <div className="text-slate-400 font-bold mb-1">APK SHA-256</div>
                      <div dir="ltr" className="font-mono text-emerald-300 break-all">
                        {release.sha256}
                      </div>
                    </div>
                  )}
                  {release.sha1 && (
                    <div className="rounded-xl bg-black/30 p-2.5 border border-white/5">
                      <div className="text-slate-400 font-bold mb-1">Signing Certificate SHA-1</div>
                      <div dir="ltr" className="font-mono text-cyan-300 break-all">
                        {release.sha1}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
        )}

        {mode === 'privacy' && (
          <article className="rounded-3xl bg-[#121620] border border-white/10 p-6 sm:p-8 space-y-5 leading-relaxed">
            <div className="space-y-1 border-b border-white/10 pb-4">
              <h1 className="text-2xl font-extrabold text-white">سياسة الخصوصية</h1>
              <p className="text-xs text-slate-400">
                تطبيق {APP_NAME} — المطوّر: {DEVELOPER_NAME} ({PACKAGE_ID})
              </p>
            </div>

            <section className="space-y-2 text-sm text-slate-300">
              <h2 className="font-extrabold text-white text-base">1. البيانات التي يجمعها التطبيق</h2>
              <p>
                يُخزّن التطبيق بياناتك الهندسية وملفات الزبائن والملاحظات محلياً على جهازك أولاً. عند تسجيل الدخول بحساب Google، يُستخدم البريد الإلكتروني والاسم وصورة الحساب فقط لإدارة حسابك ومزامنة بياناتك عبر Firebase.
              </p>
            </section>

            <section className="space-y-2 text-sm text-slate-300">
              <h2 className="font-extrabold text-white text-base">2. الصلاحيات المستخدمة فقط</h2>
              <ul className="list-disc pr-5 space-y-1">
                <li>الإنترنت: لمزامنة الحساب والربط بين الكهربائي وصاحب المنزل والتحديثات.</li>
                <li>الإشعارات (POST_NOTIFICATIONS): لتنبيهك بطلبات الربط أو مشاركة العناصر الجديدة.</li>
                <li>الكاميرا (اختياري): تُستخدم فقط عند رغبتك في مسح رمز QR أو إرفاق صورة داخل ملف عمل.</li>
                <li>تثبيت التحديثات: لتنزيل وتثبيت التحديثات الرسمية لتطبيق {APP_NAME} من داخل التطبيق.</li>
              </ul>
              <p>
                لا يطلب التطبيق صلاحيات الرسائل (SMS) أو الموقع الجغرافي الدقيق أو سجل المكالمات أو جهات الاتصال.
              </p>
            </section>

            <section className="space-y-2 text-sm text-slate-300">
              <h2 className="font-extrabold text-white text-base">3. مشاركة البيانات وحمايتها</h2>
              <p>
                لا نبيع بياناتك لأي طرف ثالث. مشاركة أي عنصر بين الكهربائي وصاحب المنزل تتم يدوياً وباختيار صريح فقط، ويمكن لصاحب المنزل فصل الكهربائي وإيقاف الوصول في أي وقت. جميع الاتصالات مشفّرة عبر HTTPS.
              </p>
            </section>

            <section className="space-y-2 text-sm text-slate-300">
              <h2 className="font-extrabold text-white text-base">4. حذف البيانات والتواصل</h2>
              <p>
                يمكنك حذف بياناتك المحلية أو فك ربط حسابك في أي وقت من داخل التطبيق، ولأي استفسار حول الخصوصية أو طلب حذف الحساب تواصل معنا عبر الرقم:{' '}
                <a dir="ltr" href={`tel:${CONTACT_PHONE}`} className="text-cyan-300 font-bold hover:underline">
                  {CONTACT_PHONE}
                </a>
                .
              </p>
            </section>
          </article>
        )}

        {mode === 'terms' && (
          <article className="rounded-3xl bg-[#121620] border border-white/10 p-6 sm:p-8 space-y-5 leading-relaxed">
            <div className="space-y-1 border-b border-white/10 pb-4">
              <h1 className="text-2xl font-extrabold text-white">شروط الاستخدام</h1>
              <p className="text-xs text-slate-400">
                تطبيق {APP_NAME} — المطوّر: {DEVELOPER_NAME} ({PACKAGE_ID})
              </p>
            </div>

            <section className="space-y-2 text-sm text-slate-300">
              <h2 className="font-extrabold text-white text-base">1. قبول الشروط</h2>
              <p>
                باستخدامك تطبيق {APP_NAME} أو تحميله، فإنك توافق على استخدامه للأغراض الهندسية والفنية وإدارة أعمال الكهرباء بما يوافق القوانين المحلية ومعايير السلامة الكهربائية.
              </p>
            </section>

            <section className="space-y-2 text-sm text-slate-300">
              <h2 className="font-extrabold text-white text-base">2. إخلاء المسؤولية الفنية</h2>
              <p>
                الحسابات والمخططات والمحاكاة الكهربائية داخل التطبيق هي أدوات مساعدة للتخطيط والتعلّم. يجب التحقق دائماً من التنفيذ الفعلي والقياسات ومعدات الحماية على أرض الواقع بواسطة فني كهربائي مؤهل قبل تشغيل أي دائرة كهربائية.
              </p>
            </section>

            <section className="space-y-2 text-sm text-slate-300">
              <h2 className="font-extrabold text-white text-base">3. الحسابات والمحتوى المشترك</h2>
              <p>
                المستخدم مسؤول عن سرية بيانات دخوله وصحة المواد أو الفواتير أو القوائم التي يشاركها مع الزبائن أو أصحاب المنازل أو يعرضها داخل السوق أو قسم الاستفسارات.
              </p>
            </section>

            <section className="space-y-2 text-sm text-slate-300">
              <h2 className="font-extrabold text-white text-base">4. التحديثات وحقوق التطوير</h2>
              <p>
                جميع حقوق التصميم والعلامة التجارية لتطبيق {APP_NAME} محفوظة لـ {DEVELOPER_NAME}. قد نقوم بتحديث التطبيق أو هذه الشروط لتحسين الأمان والأداء دون إشعار مسبق.
              </p>
            </section>
          </article>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-white/10 bg-[#0a0c11] py-6 px-4 text-xs text-slate-400">
        <div className="max-w-3xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex flex-wrap items-center justify-center gap-3">
            <span className="font-bold text-slate-200">{APP_NAME}</span>
            <span>·</span>
            <span>{DEVELOPER_NAME}</span>
            <span>·</span>
            <a
              dir="ltr"
              href={`tel:${CONTACT_PHONE}`}
              className="inline-flex items-center gap-1 text-cyan-300 hover:text-cyan-200 font-bold"
            >
              <Phone className="w-3.5 h-3.5" />
              <span>{CONTACT_PHONE}</span>
            </a>
          </div>
          <div className="flex items-center gap-4">
            <a
              href="/privacy"
              onClick={(e) => {
                e.preventDefault();
                navigateTo('/privacy', setMode);
              }}
              className="hover:text-white transition-colors"
            >
              سياسة الخصوصية
            </a>
            <a
              href="/terms"
              onClick={(e) => {
                e.preventDefault();
                navigateTo('/terms', setMode);
              }}
              className="hover:text-white transition-colors"
            >
              شروط الاستخدام
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};
