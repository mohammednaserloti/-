import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Camera,
  CheckCircle2,
  ChevronLeft,
  RotateCcw,
  ShieldAlert,
  Trash2,
  Trophy,
  X,
  XCircle,
} from 'lucide-react';
import {
  LEARN_LESSONS,
  LearnLessonId,
  USTA_CHALLENGE_QUESTIONS,
} from '../data/learnElectricityData';
import {
  deleteLessonPhoto,
  listLessonPhotos,
  saveLessonPhoto,
} from '../utils/lessonPhotosDb';
import { useSubBackHandler } from '../utils/subBackRegistry';
import { LearnLessonSvg } from './LearnLessonSvg';

const PROGRESS_KEY = 'electrician_learn_progress_v1';
const CHALLENGE_BEST_KEY = 'electrician_usta_challenge_v1';

export type LearnViewMode = 'lessons' | 'challenge';

interface LearnElectricityViewProps {
  initialMode: LearnViewMode;
  challengeOnly?: boolean;
  onExit: () => void;
}

function loadCompletedLessons(): LearnLessonId[] {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LearnLessonId[]) : [];
  } catch {
    return [];
  }
}

function loadBestScore(): number {
  try {
    const raw = localStorage.getItem(CHALLENGE_BEST_KEY);
    const n = Number(raw);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  } catch {
    return 0;
  }
}

export const LearnElectricityView: React.FC<LearnElectricityViewProps> = ({
  initialMode,
  challengeOnly = false,
  onExit,
}) => {
  const [mode, setMode] = useState<LearnViewMode>(challengeOnly ? 'challenge' : initialMode);
  const [activeLessonId, setActiveLessonId] = useState<LearnLessonId | null>(null);
  const [completed, setCompleted] = useState<LearnLessonId[]>(() => loadCompletedLessons());

  // Per-lesson quick check state
  const [checkChoice, setCheckChoice] = useState<number | null>(null);

  // Per-lesson custom user photo slot (IndexedDB)
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const [photoBusy, setPhotoBusy] = useState(false);
  const [zoomPhotoUrl, setZoomPhotoUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Usta Challenge quiz state
  const [qIndex, setQIndex] = useState(0);
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [finished, setFinished] = useState(false);
  const [bestScore, setBestScore] = useState<number>(() => loadBestScore());

  useEffect(() => {
    setMode(challengeOnly ? 'challenge' : initialMode);
    setActiveLessonId(null);
  }, [initialMode, challengeOnly]);

  // Load saved lesson photos from IndexedDB
  useEffect(() => {
    let active = true;
    let createdUrls: string[] = [];
    void listLessonPhotos().then((map) => {
      if (!active) return;
      const urls: Record<string, string> = {};
      for (const [id, entry] of Object.entries(map)) {
        const u = URL.createObjectURL(entry.blob);
        urls[id] = u;
        createdUrls.push(u);
      }
      setPhotoUrls(urls);
    });
    return () => {
      active = false;
      for (const u of createdUrls) URL.revokeObjectURL(u);
    };
  }, []);

  // Persist completed lessons
  useEffect(() => {
    try {
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(completed));
    } catch {
      // ignore
    }
  }, [completed]);

  const activeLesson = useMemo(
    () => LEARN_LESSONS.find((l) => l.id === activeLessonId) ?? null,
    [activeLessonId]
  );

  // Clean step-by-step back handling
  useSubBackHandler(true, () => {
    if (zoomPhotoUrl) {
      setZoomPhotoUrl(null);
      return true;
    }
    if (mode === 'lessons' && activeLessonId) {
      setActiveLessonId(null);
      setCheckChoice(null);
      return true;
    }
    onExit();
    return true;
  });

  const handleBackClick = () => {
    if (zoomPhotoUrl) {
      setZoomPhotoUrl(null);
      return;
    }
    if (mode === 'lessons' && activeLessonId) {
      setActiveLessonId(null);
      setCheckChoice(null);
      return;
    }
    onExit();
  };

  const toggleLessonComplete = (id: LearnLessonId) => {
    setCompleted((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleUploadLessonPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeLessonId) return;
    setPhotoBusy(true);
    try {
      const saved = await saveLessonPhoto(activeLessonId, file);
      const nextUrl = URL.createObjectURL(saved.blob);
      setPhotoUrls((prev) => {
        if (prev[activeLessonId]) URL.revokeObjectURL(prev[activeLessonId]);
        return { ...prev, [activeLessonId]: nextUrl };
      });
    } catch {
      // ignore
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleDeleteLessonPhoto = async (lessonId: LearnLessonId) => {
    await deleteLessonPhoto(lessonId);
    setPhotoUrls((prev) => {
      if (prev[lessonId]) URL.revokeObjectURL(prev[lessonId]);
      const next = { ...prev };
      delete next[lessonId];
      return next;
    });
  };

  // Challenge helpers
  const currentQ = USTA_CHALLENGE_QUESTIONS[qIndex];
  const handleSelectChallengeOption = (idx: number) => {
    if (selectedOpt !== null) return;
    setSelectedOpt(idx);
    if (idx === currentQ.answerIndex) {
      setScore((s) => s + 1);
      setStreak((st) => st + 1);
    } else {
      setStreak(0);
    }
  };

  const handleNextQuestion = () => {
    if (qIndex + 1 >= USTA_CHALLENGE_QUESTIONS.length) {
      const finalScore = score;
      if (finalScore > bestScore) {
        setBestScore(finalScore);
        try {
          localStorage.setItem(CHALLENGE_BEST_KEY, String(finalScore));
        } catch {
          // ignore
        }
      }
      setFinished(true);
      return;
    }
    setQIndex((i) => i + 1);
    setSelectedOpt(null);
  };

  const restartChallenge = () => {
    setQIndex(0);
    setSelectedOpt(null);
    setScore(0);
    setStreak(0);
    setFinished(false);
  };

  const rankTitle =
    score >= 13
      ? 'أسطة محترف'
      : score >= 10
      ? 'فني متمكّن'
      : score >= 6
      ? 'مساعد شاطر'
      : 'مبتدئ بالطريق الصح';

  const progressPct = Math.round((completed.length / LEARN_LESSONS.length) * 100);

  return (
    <section className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Compact Sub-header */}
      <div className="flex items-center justify-between gap-2 pb-3 shrink-0">
        <button
          type="button"
          onClick={handleBackClick}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] text-xs font-extrabold text-slate-700 dark:text-slate-200 cursor-pointer"
        >
          <ArrowRight className="w-4 h-4" />
          <span>رجوع</span>
        </button>

        {challengeOnly ? (
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300">
            <Trophy className="w-3.5 h-3.5" />
            <span>أعلى رقم: {bestScore}/{USTA_CHALLENGE_QUESTIONS.length}</span>
          </div>
        ) : (
          <div className="flex items-center p-0.5 rounded-xl bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947]">
            <button
              type="button"
              onClick={() => {
                setMode('lessons');
                setActiveLessonId(null);
              }}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer ${
                mode === 'lessons'
                  ? 'bg-orange-500 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>الدروس</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('challenge');
                setActiveLessonId(null);
              }}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer ${
                mode === 'challenge'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Trophy className="w-3.5 h-3.5" />
              <span>تحدي الأسطة</span>
            </button>
          </div>
        )}
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-24 space-y-3">
        {mode === 'lessons' && !activeLesson && (
          <>
            {/* Progress Card */}
            <div className="rounded-2xl bg-white dark:bg-[#222831] border border-orange-200/80 dark:border-[#2f3744] p-3.5 space-y-2 shadow-xs">
              <div className="flex items-center justify-between text-xs font-extrabold">
                <span className="text-slate-900 dark:text-white">تقدّمك بالدروس</span>
                <span className="font-mono-tech text-orange-600 dark:text-orange-400">
                  {completed.length}/{LEARN_LESSONS.length} ({progressPct}%)
                </span>
              </div>
              <div className="h-2 rounded-full bg-orange-100 dark:bg-[#191f28] overflow-hidden">
                <div
                  className="h-full bg-orange-500 transition-all duration-300 rounded-full"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            {/* Lessons List (starting with Safety!) */}
            <div className="space-y-2">
              {LEARN_LESSONS.map((lesson) => {
                const isDone = completed.includes(lesson.id);
                const hasPhoto = Boolean(photoUrls[lesson.id]);
                return (
                  <button
                    key={lesson.id}
                    type="button"
                    onClick={() => {
                      setActiveLessonId(lesson.id);
                      setCheckChoice(null);
                    }}
                    className={`w-full flex items-center justify-between gap-3 p-3.5 rounded-2xl border text-right transition-all active:scale-[0.99] cursor-pointer shadow-xs ${
                      lesson.id === 'safety'
                        ? 'bg-emerald-50/90 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800'
                        : 'bg-white dark:bg-[#222831] border-orange-100 dark:border-[#2f3744] hover:border-orange-400'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center font-mono-tech font-black text-sm shrink-0 ${
                          isDone
                            ? 'bg-emerald-600 text-white'
                            : lesson.id === 'safety'
                            ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                            : 'bg-orange-100 dark:bg-[#191f28] text-orange-600 dark:text-orange-400'
                        }`}
                      >
                        {isDone ? <CheckCircle2 className="w-5 h-5" /> : lesson.order}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                          {lesson.titleAr}
                        </div>
                        <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {lesson.subtitleAr}
                          {hasPhoto ? ' · 📷 صورتك محفوظة' : ''}
                        </div>
                      </div>
                    </div>
                    <ChevronLeft className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                );
              })}
            </div>
          </>
        )}

        {mode === 'lessons' && activeLesson && (
          <div className="space-y-3">
            {/* Lesson Header + SVG Diagram */}
            <div className="rounded-2xl bg-white dark:bg-[#222831] border border-orange-200/80 dark:border-[#2f3744] p-4 space-y-3 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-extrabold text-orange-600 dark:text-orange-400">
                    {activeLesson.badgeAr}
                  </span>
                  <h2 className="font-display text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                    {activeLesson.titleAr}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => toggleLessonComplete(activeLesson.id)}
                  className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold border cursor-pointer shrink-0 ${
                    completed.includes(activeLesson.id)
                      ? 'bg-emerald-600 border-emerald-500 text-white'
                      : 'bg-[#f4f8ff] dark:bg-[#191f28] border-blue-200 dark:border-[#303947] text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{completed.includes(activeLesson.id) ? 'مكتمل' : 'تم الفهم'}</span>
                </button>
              </div>

              <LearnLessonSvg lessonId={activeLesson.id} />

              <p className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 leading-relaxed">
                {activeLesson.summaryAr}
              </p>

              <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                {activeLesson.pointsAr.map((pt, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-2 p-2.5 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-100 dark:border-[#2a3340]"
                  >
                    <span className="w-5 h-5 rounded-full bg-orange-500/15 text-orange-600 dark:text-orange-400 text-[10px] font-black flex items-center justify-center shrink-0 mt-0.5">
                      {i + 1}
                    </span>
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>

              <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-800/70 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <span>{activeLesson.safetyTipAr}</span>
              </div>
            </div>

            {/* User Photo Slot ("مكان لصوري") */}
            <div className="rounded-2xl bg-white dark:bg-[#222831] border border-blue-200/80 dark:border-[#2f3744] p-4 space-y-2.5 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Camera className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>مكان لصوري (صورة من شغلك لهذا الدرس)</span>
                </span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleUploadLessonPhoto}
                  className="hidden"
                />
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={photoBusy}
                    onClick={() => fileInputRef.current?.click()}
                    className="px-2.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    {photoBusy
                      ? 'جاري الحفظ...'
                      : photoUrls[activeLesson.id]
                      ? 'تبديل الصورة'
                      : 'إضافة صورة'}
                  </button>
                  {photoUrls[activeLesson.id] && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteLessonPhoto(activeLesson.id)}
                      title="حذف الصورة"
                      aria-label="حذف الصورة"
                      className="w-8 h-8 flex items-center justify-center rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {photoUrls[activeLesson.id] ? (
                <button
                  type="button"
                  onClick={() => setZoomPhotoUrl(photoUrls[activeLesson.id])}
                  className="w-full rounded-xl overflow-hidden border border-blue-200 dark:border-[#303947] cursor-pointer block"
                >
                  <img
                    src={photoUrls[activeLesson.id]}
                    alt={activeLesson.titleAr}
                    className="w-full max-h-60 object-cover"
                  />
                </button>
              ) : (
                <div className="rounded-xl border-2 border-dashed border-blue-200 dark:border-[#303947] p-5 text-center text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  تقدر ترفع صورة حقيقية من شغلك (مثل العدة أو البورد أو السلك) وتبقى محفوظة على جهازك هنا للرجوع إلها.
                </div>
              )}
            </div>

            {/* Quick Mini-Quiz Check */}
            <div className="rounded-2xl bg-white dark:bg-[#222831] border border-emerald-200/80 dark:border-emerald-900/60 p-4 space-y-2.5 shadow-xs">
              <div className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
                اختبار سريع للدرس
              </div>
              <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                {activeLesson.checkQuestion}
              </p>
              <div className="space-y-1.5">
                {activeLesson.checkOptions.map((opt, idx) => {
                  const chosen = checkChoice === idx;
                  const isRight = idx === activeLesson.checkAnswerIndex;
                  const reveal = checkChoice !== null;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setCheckChoice(idx);
                        if (isRight && !completed.includes(activeLesson.id)) {
                          setCompleted((prev) => [...prev, activeLesson.id]);
                        }
                      }}
                      className={`w-full text-right px-3 py-2.5 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                        reveal && isRight
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 text-emerald-800 dark:text-emerald-200'
                          : reveal && chosen && !isRight
                          ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-500 text-rose-800 dark:text-rose-200'
                          : 'bg-[#f4f8ff] dark:bg-[#191f28] border-blue-200/80 dark:border-[#303947] text-slate-800 dark:text-slate-100'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
              {checkChoice !== null && (
                <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 leading-relaxed">
                  {checkChoice === activeLesson.checkAnswerIndex ? 'عاشت إيدك! ' : 'مو مشكلة، انتبه: '}
                  {activeLesson.checkExplainAr}
                </p>
              )}
            </div>
          </div>
        )}

        {mode === 'challenge' && (
          <div className="space-y-3">
            {finished ? (
              <div className="rounded-2xl bg-white dark:bg-[#222831] border border-emerald-300 dark:border-emerald-800 p-6 text-center space-y-3 shadow-sm">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-100 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <Award className="w-8 h-8" />
                </div>
                <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                  نتيجتك بتحدي الأسطة
                </h2>
                <div className="font-mono-tech text-3xl font-black text-emerald-600 dark:text-emerald-400">
                  {score} / {USTA_CHALLENGE_QUESTIONS.length}
                </div>
                <div className="text-sm font-extrabold text-amber-600 dark:text-amber-400">
                  المستوى: {rankTitle}
                </div>
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  أعلى رقم مسجل بجهازك: {Math.max(bestScore, score)} /{' '}
                  {USTA_CHALLENGE_QUESTIONS.length}
                </div>
                <button
                  type="button"
                  onClick={restartChallenge}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-extrabold cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>عيد التحدي</span>
                </button>
              </div>
            ) : (
              <div className="rounded-2xl bg-white dark:bg-[#222831] border border-emerald-200/80 dark:border-[#2f3744] p-4 space-y-3.5 shadow-sm">
                <div className="flex items-center justify-between text-xs font-extrabold">
                  <span className="text-emerald-700 dark:text-emerald-300">
                    سؤال {qIndex + 1} من {USTA_CHALLENGE_QUESTIONS.length} · {currentQ.topicAr}
                  </span>
                  <span className="font-mono-tech text-amber-600 dark:text-amber-400">
                    النقاط: {score} {streak >= 2 ? `· سلسلة ${streak}🔥` : ''}
                  </span>
                </div>

                <div className="h-2 rounded-full bg-slate-100 dark:bg-[#191f28] overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 transition-all duration-300 rounded-full"
                    style={{
                      width: `${((qIndex + (selectedOpt !== null ? 1 : 0)) / USTA_CHALLENGE_QUESTIONS.length) * 100}%`,
                    }}
                  />
                </div>

                <h3 className="font-display text-sm sm:text-base font-extrabold text-slate-900 dark:text-white leading-relaxed">
                  {currentQ.questionAr}
                </h3>

                <div className="space-y-2">
                  {currentQ.optionsAr.map((opt, idx) => {
                    const chosen = selectedOpt === idx;
                    const isRight = idx === currentQ.answerIndex;
                    const reveal = selectedOpt !== null;
                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={reveal}
                        onClick={() => handleSelectChallengeOption(idx)}
                        className={`w-full flex items-center justify-between gap-2 text-right px-3.5 py-3 rounded-xl border text-xs sm:text-sm font-bold cursor-pointer transition-all ${
                          reveal && isRight
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 text-emerald-800 dark:text-emerald-200'
                            : reveal && chosen && !isRight
                            ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-500 text-rose-800 dark:text-rose-200'
                            : 'bg-[#f4f8ff] dark:bg-[#191f28] border-blue-200/80 dark:border-[#303947] text-slate-800 dark:text-slate-100 hover:border-emerald-400'
                        }`}
                      >
                        <span>{opt}</span>
                        {reveal && isRight && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        )}
                        {reveal && chosen && !isRight && (
                          <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {selectedOpt !== null && (
                  <div className="space-y-2.5 pt-1">
                    <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 bg-[#f4f8ff] dark:bg-[#191f28] p-3 rounded-xl border border-blue-100 dark:border-[#2a3340] leading-relaxed">
                      {selectedOpt === currentQ.answerIndex ? 'عاشت إيدك! ' : 'مو مشكلة، الصح هو: '}
                      {currentQ.explainAr}
                    </p>
                    <button
                      type="button"
                      onClick={handleNextQuestion}
                      className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-extrabold cursor-pointer"
                    >
                      {qIndex + 1 >= USTA_CHALLENGE_QUESTIONS.length
                        ? 'شوف النتيجة النهائية'
                        : 'السؤال الجاي'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Photo Zoom Modal */}
      {zoomPhotoUrl && (
        <div
          onClick={() => setZoomPhotoUrl(null)}
          className="fixed inset-0 z-[100] bg-black/90 flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setZoomPhotoUrl(null)}
            className="absolute top-4 left-4 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={zoomPhotoUrl}
            alt="صورة الدرس"
            className="max-w-full max-h-[85vh] rounded-2xl object-contain"
          />
        </div>
      )}
    </section>
  );
};
