import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Bolt,
  CheckCircle2,
  ChevronRight,
  Clock,
  Crown,
  Eye,
  Flame,
  Lock,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Star,
  Target,
  Timer,
  Trash2,
  Trophy,
  Wrench,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  HIGH_SCORE_REWARD_THRESHOLD,
  TOTAL_MISSIONS_COUNT,
  TOTAL_QUESTIONS_COUNT,
  TOTAL_STAGES_COUNT,
  USTA_MISSIONS,
  type ChallengeMission,
  type ChallengeMissionStage,
} from '../data/ustaChallengeMissions';
import {
  type ChallengeLeaderboardEntry,
  getCurrentChallengeMonthKey,
  listChallengeLeaderboard,
  upsertMyChallengeScore,
} from '../services/firestoreMarketplace';
import { auth } from '../firebase';
import { HomeCircuitDesignChallenge } from './HomeCircuitDesignChallenge';
import { HOME_CIRCUIT_CHALLENGES, type HomeCircuitChallengeDef } from '../data/homeCircuitChallenges';
import { playCorrectSound, playStageCompleteSound, playWrongSound } from '../utils/ustaSounds';

const STORAGE_KEY = 'kahrabji_challenge_progress_v4';
const HINT_REMOVE_COST = 25;
const HINT_REVEAL_COST = 50;

const MISSION_PRACTICAL_IDS: Record<number, string[]> = {
  1: ['hc_1way', 'hc_socket13a', 'hc_2gang', 'hc_fan_reg', 'hc_geyser_dp'],
  2: ['hc_2gang', 'hc_1way', 'hc_2way_stair', 'hc_socket13a', 'hc_fan_reg'],
  3: ['hc_panel_rccb', 'hc_geyser_dp', 'hc_socket13a', 'hc_photocell', 'hc_2way_stair'],
  4: ['hc_photocell', 'hc_2way_stair', 'hc_fan_reg', 'hc_panel_rccb', 'hc_geyser_dp'],
  5: ['hc_panel_rccb', 'hc_2way_stair', 'hc_photocell', 'hc_geyser_dp', 'hc_fan_reg'],
};

interface PracticalMissionStage {
  kind: 'practical';
  stageKey: string;
  missionId: number;
  stageNumber: number; // 6..10
  titleAr: string;
  challenge: HomeCircuitChallengeDef;
}

function getMissionQuizStages(mission: ChallengeMission): ChallengeMissionStage[] {
  return mission.stages.slice(0, 5);
}

function getMissionPracticalStages(mission: ChallengeMission): PracticalMissionStage[] {
  const ids = MISSION_PRACTICAL_IDS[mission.id] || ['hc_1way', 'hc_2gang', 'hc_socket13a', 'hc_fan_reg', 'hc_geyser_dp'];
  return ids
    .map((cid, idx) => {
      const challenge = HOME_CIRCUIT_CHALLENGES.find((c) => c.id === cid);
      if (!challenge) return null;
      return {
        kind: 'practical' as const,
        stageKey: `${mission.id}-p${idx + 1}`,
        missionId: mission.id,
        stageNumber: 6 + idx,
        titleAr: challenge.titleAr,
        challenge,
      };
    })
    .filter((s): s is PracticalMissionStage => s !== null);
}

function getMissionAllStageKeys(mission: ChallengeMission): string[] {
  return [
    ...getMissionQuizStages(mission).map((s) => s.stageKey),
    ...getMissionPracticalStages(mission).map((s) => s.stageKey),
  ];
}

interface ChallengeProgressV4 {
  completedStageKeys: string[];
  completedDesignIds: string[];
  stageBestPoints: Record<string, number>;
  stageStars: Record<string, number>;
  monthlyPointsByMonth: Record<string, number>;
  bestTimeRemainingSec: number;
  pointsBalance: number;
  reachedThresholdAt?: number;
}

function loadProgress(): ChallengeProgressV4 {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        completedStageKeys: [],
        completedDesignIds: [],
        stageBestPoints: {},
        stageStars: {},
        monthlyPointsByMonth: {},
        bestTimeRemainingSec: 0,
        pointsBalance: 0,
      };
    }
    const parsed = JSON.parse(raw) as Partial<ChallengeProgressV4>;
    return {
      completedStageKeys: Array.isArray(parsed.completedStageKeys) ? parsed.completedStageKeys : [],
      completedDesignIds: Array.isArray(parsed.completedDesignIds) ? parsed.completedDesignIds : [],
      stageBestPoints:
        parsed.stageBestPoints && typeof parsed.stageBestPoints === 'object'
          ? parsed.stageBestPoints
          : {},
      stageStars:
        parsed.stageStars && typeof parsed.stageStars === 'object' ? parsed.stageStars : {},
      monthlyPointsByMonth:
        parsed.monthlyPointsByMonth && typeof parsed.monthlyPointsByMonth === 'object'
          ? parsed.monthlyPointsByMonth
          : {},
      bestTimeRemainingSec: Number(parsed.bestTimeRemainingSec) || 0,
      pointsBalance: Number(parsed.pointsBalance) || 0,
      reachedThresholdAt:
        typeof parsed.reachedThresholdAt === 'number' ? parsed.reachedThresholdAt : undefined,
    };
  } catch {
    return {
      completedStageKeys: [],
      completedDesignIds: [],
      stageBestPoints: {},
      stageStars: {},
      monthlyPointsByMonth: {},
      bestTimeRemainingSec: 0,
      pointsBalance: 0,
    };
  }
}

function saveProgress(p: ChallengeProgressV4): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    // ignore storage errors
  }
}

function renderMissionIcon(key: ChallengeMission['iconKey'], className: string) {
  switch (key) {
    case 'safety':
      return <ShieldCheck className={className} />;
    case 'wire':
      return <Wrench className={className} />;
    case 'breaker':
      return <Zap className={className} />;
    case 'control':
      return <Bolt className={className} />;
    case 'master':
      return <Crown className={className} />;
  }
}

function getRankTitle(pts: number): { label: string; color: string } {
  if (pts >= HIGH_SCORE_REWARD_THRESHOLD) return { label: 'أسطى النخبة 👑', color: 'text-amber-600 dark:text-amber-300' };
  if (pts >= 9000) return { label: 'أسطى أول ⚡', color: 'text-amber-600 dark:text-yellow-300' };
  if (pts >= 4500) return { label: 'مهندس صيانة', color: 'text-cyan-700 dark:text-cyan-300' };
  if (pts >= 1800) return { label: 'فني محترف', color: 'text-emerald-700 dark:text-emerald-300' };
  if (pts >= 500) return { label: 'كهربائي متقدم', color: 'text-sky-700 dark:text-sky-300' };
  return { label: 'مبتدئ طموح', color: 'text-slate-700 dark:text-slate-200' };
}

function formatArabicMonth(monthKey: string): string {
  try {
    const [y, m] = monthKey.split('-').map(Number);
    return new Date(y, (m || 1) - 1, 1).toLocaleDateString('ar-IQ', {
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return monthKey;
  }
}

function tryVibrate(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // ignore
  }
}

interface UstaChallengeHubProps {
  isSubscribed?: boolean;
  onOpenSubscription?: () => void;
}

export const UstaChallengeHub: React.FC<UstaChallengeHubProps> = ({
  isSubscribed = false,
  onOpenSubscription,
}) => {
  const currentMonthKey = useMemo(() => getCurrentChallengeMonthKey(), []);
  const currentMonthLabel = useMemo(() => formatArabicMonth(currentMonthKey), [currentMonthKey]);

  const [view, setView] = useState<'missions' | 'leaderboard'>('missions');
  const [boardMode, setBoardMode] = useState<'monthly' | 'all'>('monthly');
  const [selectedMissionId, setSelectedMissionId] = useState<number | null>(null);
  const [showDesignMission, setShowDesignMission] = useState(false);
  const [progress, setProgress] = useState<ChallengeProgressV4>(() => loadProgress());
  const [leaderboard, setLeaderboard] = useState<ChallengeLeaderboardEntry[]>([]);
  const [loadingBoard, setLoadingBoard] = useState(false);

  // Active Quiz Stage State
  const [activeStage, setActiveStage] = useState<ChallengeMissionStage | null>(null);
  const [activePracticalStage, setActivePracticalStage] = useState<PracticalMissionStage | null>(null);
  const [qStep, setQStep] = useState(0);
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);
  const [eliminatedOpts, setEliminatedOpts] = useState<number[]>([]);
  const [revealedAnswer, setRevealedAnswer] = useState(false);
  const [hintPenaltyTotal, setHintPenaltyTotal] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [comboBonusTotal, setComboBonusTotal] = useState(0);
  const [timeLeft, setTimeLeft] = useState(0);
  const [stageResult, setStageResult] = useState<{
    passed: boolean;
    earnedPoints: number;
    timeBonus: number;
    comboBonus: number;
    stageBonus: number;
    hintPenalty: number;
    stars: number;
    correct: number;
    total: number;
    timedOut: boolean;
    improvedBalanceBy: number;
    thresholdReachedNow: boolean;
  } | null>(null);

  const selectedMission = useMemo(
    () => USTA_MISSIONS.find((m) => m.id === selectedMissionId) ?? null,
    [selectedMissionId]
  );

  const totalBestPoints = useMemo(
    () => Object.values(progress.stageBestPoints).reduce((sum, n) => sum + (Number(n) || 0), 0),
    [progress.stageBestPoints]
  );

  const pointsBalance = Math.max(progress.pointsBalance, totalBestPoints);
  const monthlyPoints = progress.monthlyPointsByMonth[currentMonthKey] || 0;
  const totalStars = useMemo(
    () => Object.values(progress.stageStars).reduce((sum, n) => sum + (Number(n) || 0), 0),
    [progress.stageStars]
  );
  const maxStars = TOTAL_STAGES_COUNT * 3;

  const isMissionComplete = (m: ChallengeMission) =>
    getMissionAllStageKeys(m).every((k) => progress.completedStageKeys.includes(k));

  const isMissionUnlocked = (missionIndex: number) =>
    missionIndex === 0 || isMissionComplete(USTA_MISSIONS[missionIndex - 1]);

  const completedMissionsCount = useMemo(
    () =>
      USTA_MISSIONS.filter((m) =>
        getMissionAllStageKeys(m).every((k) => progress.completedStageKeys.includes(k))
      ).length,
    [progress.completedStageKeys]
  );

  const thresholdPct = Math.min(100, Math.round((pointsBalance / HIGH_SCORE_REWARD_THRESHOLD) * 100));
  const rank = getRankTitle(pointsBalance);

  const fetchBoard = async (mode: 'monthly' | 'all' = boardMode) => {
    setLoadingBoard(true);
    try {
      const items = await listChallengeLeaderboard(50, mode);
      setLeaderboard(items);
    } finally {
      setLoadingBoard(false);
    }
  };

  useEffect(() => {
    if (view === 'leaderboard' || isSubscribed) {
      void fetchBoard(boardMode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, boardMode, isSubscribed]);

  // Countdown timer
  useEffect(() => {
    if (!activeStage || stageResult) return;
    const id = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [activeStage, stageResult]);

  // Auto-finish on timeout
  useEffect(() => {
    if (!activeStage || stageResult || timeLeft > 0) return;
    finishStage(correctCount, 0, true, comboBonusTotal);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeLeft, activeStage, stageResult]);

  const finishStage = (
    correct: number,
    remainingSec: number,
    timedOut: boolean,
    comboBonus: number
  ) => {
    if (!activeStage) return;
    const total = activeStage.questions.length; // always 5
    const minPass = 3; // 3/5 to pass stage
    const passed = correct >= minPass && !timedOut;
    const stars = !passed ? 0 : correct === 5 ? 3 : correct === 4 ? 2 : 1;
    const timeBonus = passed ? remainingSec * 3 : 0;
    const stageBonus = passed ? activeStage.stageBonusPoints : 0;
    const rawEarned = correct * activeStage.basePointsPerQuestion + timeBonus + comboBonus + stageBonus;
    const earnedPoints = Math.max(0, rawEarned - hintPenaltyTotal);

    if (passed) {
      playStageCompleteSound();
    } else {
      playWrongSound();
    }
    tryVibrate(passed ? [35, 50, 70] : [100, 40, 100]);

    setProgress((prev) => {
      const prevBest = prev.stageBestPoints[activeStage.stageKey] || 0;
      const prevStars = prev.stageStars[activeStage.stageKey] || 0;
      const improvedBy = Math.max(0, earnedPoints - prevBest);

      const nextPointsMap = {
        ...prev.stageBestPoints,
        [activeStage.stageKey]: Math.max(prevBest, earnedPoints),
      };
      const nextStarsMap = {
        ...prev.stageStars,
        [activeStage.stageKey]: Math.max(prevStars, stars),
      };
      const nextCompleted = passed
        ? Array.from(new Set([...prev.completedStageKeys, activeStage.stageKey]))
        : prev.completedStageKeys;

      const nextTotalBest = Object.values(nextPointsMap).reduce((s, v) => s + (Number(v) || 0), 0);
      const nextBalance = Math.max(prev.pointsBalance + improvedBy, nextTotalBest);
      const prevMonthPts = prev.monthlyPointsByMonth[currentMonthKey] || 0;
      const nextMonthPts = prevMonthPts + (improvedBy > 0 ? improvedBy : passed ? 25 : 0);
      const nextBestTime = Math.max(prev.bestTimeRemainingSec, passed ? remainingSec : 0);
      const reachedNow =
        prev.pointsBalance < HIGH_SCORE_REWARD_THRESHOLD &&
        nextBalance >= HIGH_SCORE_REWARD_THRESHOLD;

      const completedMissionsNow = USTA_MISSIONS.filter((m) =>
        getMissionAllStageKeys(m).every((k) => nextCompleted.includes(k))
      ).length;

      const next: ChallengeProgressV4 = {
        completedStageKeys: nextCompleted,
        completedDesignIds: prev.completedDesignIds,
        stageBestPoints: nextPointsMap,
        stageStars: nextStarsMap,
        monthlyPointsByMonth: {
          ...prev.monthlyPointsByMonth,
          [currentMonthKey]: nextMonthPts,
        },
        bestTimeRemainingSec: nextBestTime,
        pointsBalance: nextBalance,
        reachedThresholdAt:
          prev.reachedThresholdAt || (reachedNow ? Date.now() : undefined),
      };
      saveProgress(next);

      setStageResult({
        passed,
        earnedPoints,
        timeBonus,
        comboBonus,
        stageBonus,
        hintPenalty: hintPenaltyTotal,
        stars,
        correct,
        total,
        timedOut,
        improvedBalanceBy: improvedBy,
        thresholdReachedNow: reachedNow,
      });

      void upsertMyChallengeScore({
        points: nextBalance,
        monthlyPoints: nextMonthPts,
        monthKey: currentMonthKey,
        completedStages: nextCompleted.length,
        completedMissions: completedMissionsNow,
        bestTimeRemainingSec: nextBestTime,
        rewardEligible: nextBalance >= HIGH_SCORE_REWARD_THRESHOLD,
      }).then(() => fetchBoard(boardMode));

      return next;
    });
  };

  const handleCompleteDesign = (challengeId: string, points: number) => {
    setProgress((prev) => {
      if (prev.completedDesignIds.includes(challengeId)) {
        return prev;
      }
      const nextDesignIds = [...prev.completedDesignIds, challengeId];
      const nextBalance = prev.pointsBalance + points;
      const nextMonthPts = (prev.monthlyPointsByMonth[currentMonthKey] || 0) + points;
      const completedMissionsNow = USTA_MISSIONS.filter((m) =>
        m.stages.every((s) => prev.completedStageKeys.includes(s.stageKey))
      ).length;
      const reachedNow =
        prev.pointsBalance < HIGH_SCORE_REWARD_THRESHOLD &&
        nextBalance >= HIGH_SCORE_REWARD_THRESHOLD;

      const next: ChallengeProgressV4 = {
        ...prev,
        completedDesignIds: nextDesignIds,
        pointsBalance: nextBalance,
        monthlyPointsByMonth: {
          ...prev.monthlyPointsByMonth,
          [currentMonthKey]: nextMonthPts,
        },
        reachedThresholdAt:
          prev.reachedThresholdAt || (reachedNow ? Date.now() : undefined),
      };
      saveProgress(next);

      tryVibrate([30, 50, 30]);
      void upsertMyChallengeScore({
        points: nextBalance,
        monthlyPoints: nextMonthPts,
        monthKey: currentMonthKey,
        completedStages: prev.completedStageKeys.length,
        completedMissions: completedMissionsNow,
        bestTimeRemainingSec: prev.bestTimeRemainingSec,
        rewardEligible: nextBalance >= HIGH_SCORE_REWARD_THRESHOLD,
      }).then(() => fetchBoard(boardMode));

      return next;
    });
  };

  const handleCompletePracticalStage = (pStage: PracticalMissionStage, points: number) => {
    setProgress((prev) => {
      const alreadyDoneStage = prev.completedStageKeys.includes(pStage.stageKey);
      const alreadyDoneDesign = prev.completedDesignIds.includes(pStage.challenge.id);
      const awarded = alreadyDoneStage ? 0 : alreadyDoneDesign ? Math.round(points * 0.5) : points;
      const nextCompleted = Array.from(new Set([...prev.completedStageKeys, pStage.stageKey]));
      const nextDesignIds = Array.from(new Set([...prev.completedDesignIds, pStage.challenge.id]));
      const prevBest = prev.stageBestPoints[pStage.stageKey] || 0;
      const nextBestPoints = {
        ...prev.stageBestPoints,
        [pStage.stageKey]: Math.max(prevBest, points),
      };
      const nextStars = {
        ...prev.stageStars,
        [pStage.stageKey]: 3,
      };
      const nextBalance = prev.pointsBalance + awarded;
      const nextMonthPts = (prev.monthlyPointsByMonth[currentMonthKey] || 0) + awarded;
      const completedMissionsNow = USTA_MISSIONS.filter((m) =>
        getMissionAllStageKeys(m).every((k) => nextCompleted.includes(k))
      ).length;
      const reachedNow =
        prev.pointsBalance < HIGH_SCORE_REWARD_THRESHOLD &&
        nextBalance >= HIGH_SCORE_REWARD_THRESHOLD;

      const next: ChallengeProgressV4 = {
        ...prev,
        completedStageKeys: nextCompleted,
        completedDesignIds: nextDesignIds,
        stageBestPoints: nextBestPoints,
        stageStars: nextStars,
        pointsBalance: nextBalance,
        monthlyPointsByMonth: {
          ...prev.monthlyPointsByMonth,
          [currentMonthKey]: nextMonthPts,
        },
        reachedThresholdAt: prev.reachedThresholdAt || (reachedNow ? Date.now() : undefined),
      };
      saveProgress(next);

      tryVibrate([30, 50, 30]);
      void upsertMyChallengeScore({
        points: nextBalance,
        monthlyPoints: nextMonthPts,
        monthKey: currentMonthKey,
        completedStages: nextCompleted.length,
        completedMissions: completedMissionsNow,
        bestTimeRemainingSec: prev.bestTimeRemainingSec,
        rewardEligible: nextBalance >= HIGH_SCORE_REWARD_THRESHOLD,
      }).then(() => fetchBoard(boardMode));

      return next;
    });
  };

  const applyHintPenalty = (cost: number) => {
    setHintPenaltyTotal((p) => p + cost);
    setProgress((prev) => {
      const nextBal = Math.max(0, prev.pointsBalance - cost);
      const nextMonth = Math.max(0, (prev.monthlyPointsByMonth[currentMonthKey] || 0) - cost);
      const next: ChallengeProgressV4 = {
        ...prev,
        pointsBalance: nextBal,
        monthlyPointsByMonth: {
          ...prev.monthlyPointsByMonth,
          [currentMonthKey]: nextMonth,
        },
      };
      saveProgress(next);
      return next;
    });
  };

  const startStage = (stage: ChallengeMissionStage) => {
    if (!isSubscribed) {
      onOpenSubscription?.();
      return;
    }
    tryVibrate(20);
    setActivePracticalStage(null);
    setActiveStage(stage);
    setQStep(0);
    setSelectedOpt(null);
    setEliminatedOpts([]);
    setRevealedAnswer(false);
    setHintPenaltyTotal(0);
    setCorrectCount(0);
    setStreak(0);
    setMaxStreak(0);
    setComboBonusTotal(0);
    setTimeLeft(stage.timeLimitSec);
    setStageResult(null);
  };

  const startPracticalStage = (pStage: PracticalMissionStage) => {
    if (!isSubscribed) {
      onOpenSubscription?.();
      return;
    }
    tryVibrate(20);
    setActiveStage(null);
    setActivePracticalStage(pStage);
  };

  if (!isSubscribed) {
    return (
      <div className="relative overflow-hidden rounded-3xl border border-amber-400/70 dark:border-amber-400/60 bg-gradient-to-br from-amber-50 via-white to-sky-50 dark:from-[#0f1c2e] dark:via-[#132a42] dark:to-[#1a1830] p-6 text-center space-y-4 shadow-xl text-slate-900 dark:text-white">
        <div className="absolute -top-10 -left-10 w-36 h-36 rounded-full bg-cyan-500/15 dark:bg-cyan-500/20 blur-2xl pointer-events-none" />
        <div className="absolute -bottom-10 -right-10 w-36 h-36 rounded-full bg-amber-500/15 dark:bg-amber-500/20 blur-2xl pointer-events-none" />

        <div className="relative w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 flex items-center justify-center shadow-lg shadow-amber-500/30">
          <Trophy className="w-8 h-8" />
        </div>
        <div className="relative space-y-1.5">
          <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 dark:bg-amber-500/20 border border-amber-500/40 text-amber-800 dark:text-amber-300 text-[10px] font-extrabold">
            <Sparkles className="w-3 h-3" />
            <span>
              {TOTAL_MISSIONS_COUNT + 1} مهام · {TOTAL_STAGES_COUNT} مرحلة + تصميم دوائر · {TOTAL_QUESTIONS_COUNT} سؤالاً
            </span>
          </div>
          <h3 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">مسابقة الأسطه الكبرى</h3>
          <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 leading-relaxed max-w-sm mx-auto">
            أكمل المهام العملية والنظرية واجمع النقاط في رصيدك.
            صاحب أعلى نقاط خلال الشهر يحصل على <span className="text-amber-700 dark:text-amber-300 font-extrabold">اشتراك شهري مجاني</span>!
          </p>
        </div>

        <div className="relative rounded-2xl bg-amber-100/80 dark:bg-white/10 border border-amber-400/50 p-3 text-xs font-extrabold text-amber-900 dark:text-amber-200 flex items-center justify-center gap-2">
          <Crown className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          <span>الأعلى نقاطاً في كل شهر = اشتراك شهري مجاني</span>
        </div>

        {onOpenSubscription && (
          <button
            type="button"
            onClick={onOpenSubscription}
            className="relative w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-amber-400 via-amber-500 to-orange-500 hover:brightness-110 text-slate-950 text-xs sm:text-sm font-extrabold cursor-pointer shadow-lg shadow-amber-500/25 flex items-center justify-center gap-2"
          >
            <Zap className="w-4 h-4" />
            <span>اشترك الآن وابدأ المسابقة</span>
          </button>
        )}
      </div>
    );
  }

  // Active Practical Circuit Stage (Stages 6–10 inside a Mission)
  if (activePracticalStage) {
    const mission = USTA_MISSIONS.find((m) => m.id === activePracticalStage.missionId);
    const practicalStages = mission ? getMissionPracticalStages(mission) : [];
    const nextPractical = practicalStages.find((s) => s.stageNumber === activePracticalStage.stageNumber + 1);
    return (
      <div className="space-y-3" dir="rtl">
        <HomeCircuitDesignChallenge
          forcedChallengeId={activePracticalStage.challenge.id}
          stageLabelAr={`مهمة ${activePracticalStage.missionId} · عملي ${activePracticalStage.stageNumber}/10`}
          completedIds={progress.completedDesignIds}
          onComplete={(_cid, pts) => handleCompletePracticalStage(activePracticalStage, pts)}
          onExitStage={() => setActivePracticalStage(null)}
          onNextStage={nextPractical ? () => startPracticalStage(nextPractical) : undefined}
          nextStageLabelAr={nextPractical ? `المرحلة العملية ${nextPractical.stageNumber} ←` : undefined}
        />
      </div>
    );
  }

  // Active Quiz View (Stages 1–5 inside a Mission)
  if (activeStage) {
    const currentQ = activeStage.questions[qStep];
    const isUrgent = timeLeft <= 10;
    const qProgressPct =
      ((qStep + (selectedOpt !== null ? 1 : 0)) / activeStage.questions.length) * 100;
    const parentMission = USTA_MISSIONS.find((m) => m.id === activeStage.missionId);

    if (stageResult) {
      const nextQuizStage = parentMission
        ? getMissionQuizStages(parentMission).find((s) => s.stageNumber === activeStage.stageNumber + 1)
        : undefined;
      const firstPracticalStage =
        parentMission && activeStage.stageNumber === 5
          ? getMissionPracticalStages(parentMission)[0]
          : undefined;
      return (
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-sky-50 via-white to-emerald-50 dark:from-[#0e1f33] dark:via-[#132c45] dark:to-[#0e222e] border border-cyan-500/50 p-5 text-center space-y-4 shadow-xl text-slate-900 dark:text-white">
          <div className="absolute -top-12 left-1/2 -translate-x-1/2 w-56 h-56 rounded-full bg-amber-400/15 blur-3xl pointer-events-none" />

          <div
            className={`relative w-16 h-16 mx-auto rounded-2xl flex items-center justify-center shadow-xl ${
              stageResult.passed
                ? 'bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950'
                : 'bg-rose-500/15 dark:bg-rose-500/25 border border-rose-400/60 text-rose-600 dark:text-rose-300'
            }`}
          >
            {stageResult.passed ? <Trophy className="w-9 h-9" /> : <Clock className="w-9 h-9" />}
          </div>

          <div className="relative flex items-center justify-center gap-2">
            {[1, 2, 3].map((s) => (
              <Star
                key={s}
                className={`w-7 h-7 transition-transform ${
                  s <= stageResult.stars
                    ? 'text-amber-400 fill-amber-400 scale-110 drop-shadow-[0_0_8px_rgba(251,191,36,0.7)]'
                    : 'text-slate-300 dark:text-slate-600'
                }`}
              />
            ))}
          </div>

          <h3 className="relative font-display text-lg font-extrabold text-slate-900 dark:text-white">
            {stageResult.timedOut
              ? 'انتهى الوقت! أعد المرحلة بسرعة أكبر'
              : stageResult.passed
              ? `أحسنت! اجتزت المرحلة ${activeStage.stageNumber}: ${activeStage.titleAr}`
              : `تحتاج 3 إجابات صحيحة على الأقل لاجتياز المرحلة`}
          </h3>

          <div className="relative font-mono-tech text-4xl font-black bg-gradient-to-r from-amber-600 via-orange-500 to-cyan-600 dark:from-amber-300 dark:via-yellow-200 dark:to-cyan-300 bg-clip-text text-transparent">
            +{stageResult.earnedPoints} نقطة
          </div>

          {stageResult.improvedBalanceBy > 0 && (
            <div className="relative inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-500/15 dark:bg-emerald-500/20 border border-emerald-500/40 text-emerald-800 dark:text-emerald-200 text-xs font-extrabold">
              <Sparkles className="w-3.5 h-3.5" />
              <span>أُضيفت +{stageResult.improvedBalanceBy} نقطة إلى رصيدك المحفوظ</span>
            </div>
          )}

          {stageResult.thresholdReachedNow && (
            <div className="relative rounded-2xl bg-amber-100 dark:bg-amber-500/20 border border-amber-400/60 p-2.5 text-xs font-extrabold text-amber-900 dark:text-amber-200">
              🎉 مبروك! وصلت للحد الأعلى ({HIGH_SCORE_REWARD_THRESHOLD.toLocaleString()} نقطة) وتم تثبيته في رصيدك!
            </div>
          )}

          <div className="relative grid grid-cols-4 gap-1.5 text-[10.5px] font-bold">
            <div className="rounded-xl bg-slate-100 dark:bg-white/10 border border-slate-200 dark:border-white/15 p-2">
              <div className="text-slate-600 dark:text-slate-300">الصحيحة</div>
              <div className="font-mono-tech text-emerald-700 dark:text-emerald-300 text-sm font-black">
                {stageResult.correct}/{stageResult.total}
              </div>
            </div>
            <div className="rounded-xl bg-slate-100 dark:bg-white/10 border border-slate-200 dark:border-white/15 p-2">
              <div className="text-slate-600 dark:text-slate-300">مكافأة</div>
              <div className="font-mono-tech text-amber-700 dark:text-amber-300 text-sm font-black">+{stageResult.stageBonus}</div>
            </div>
            <div className="rounded-xl bg-slate-100 dark:bg-white/10 border border-slate-200 dark:border-white/15 p-2">
              <div className="text-slate-600 dark:text-slate-300">السرعة</div>
              <div className="font-mono-tech text-cyan-700 dark:text-cyan-300 text-sm font-black">+{stageResult.timeBonus}</div>
            </div>
            <div className="rounded-xl bg-slate-100 dark:bg-white/10 border border-slate-200 dark:border-white/15 p-2">
              <div className="text-slate-600 dark:text-slate-300">سلسلة</div>
              <div className="font-mono-tech text-pink-700 dark:text-pink-300 text-sm font-black">+{stageResult.comboBonus}</div>
            </div>
          </div>

          <div className="relative flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => startStage(activeStage)}
              className="flex-1 min-w-[110px] py-2.5 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-white/15 dark:hover:bg-white/25 border border-slate-300 dark:border-white/20 text-slate-900 dark:text-white text-xs font-extrabold cursor-pointer flex items-center justify-center gap-1.5"
            >
              <RotateCcw className="w-4 h-4" />
              <span>إعادة</span>
            </button>
            {stageResult.hintPenalty > 0 && (
              <div className="relative text-[11px] font-bold text-rose-600 dark:text-rose-300">
                تم خصم {stageResult.hintPenalty} نقطة مقابل استخدام المساعدات
              </div>
            )}
            {stageResult.passed && nextQuizStage && (
              <button
                type="button"
                onClick={() => startStage(nextQuizStage)}
                className="flex-1 min-w-[130px] py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:brightness-110 text-slate-950 text-xs font-extrabold cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>المرحلة {nextQuizStage.stageNumber}</span>
              </button>
            )}
            {stageResult.passed && !nextQuizStage && firstPracticalStage && (
              <button
                type="button"
                onClick={() => startPracticalStage(firstPracticalStage)}
                className="flex-1 min-w-[150px] py-2.5 rounded-xl bg-gradient-to-r from-rose-500 to-orange-500 hover:brightness-110 text-white text-xs font-extrabold cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Zap className="w-4 h-4" />
                <span>ابدأ التطبيق العملي 6</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveStage(null)}
              className="flex-1 min-w-[110px] py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 hover:brightness-110 text-slate-950 text-xs font-extrabold cursor-pointer"
            >
              العودة للمراحل
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="rounded-3xl bg-white dark:bg-gradient-to-b dark:from-[#0e1c2e] dark:to-[#13253b] border border-cyan-500/45 p-4 space-y-3.5 shadow-xl text-slate-900 dark:text-white">
        <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
          <div className="flex items-center gap-1.5 text-cyan-700 dark:text-cyan-300 min-w-0">
            <Sparkles className="w-4 h-4 shrink-0" />
            <span className="truncate">
              مهمة {activeStage.missionId} · مرحلة {activeStage.stageNumber}/10
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {streak >= 2 && (
              <span className="inline-flex items-center gap-0.5 px-2 py-1 rounded-xl bg-amber-500/15 dark:bg-amber-500/20 border border-amber-500/50 text-amber-800 dark:text-amber-300 font-mono-tech text-[11px] font-black animate-pulse">
                <Flame className="w-3.5 h-3.5 fill-amber-400" />×{streak}
              </span>
            )}
            <div
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl font-mono-tech text-xs font-black ${
                isUrgent
                  ? 'bg-rose-600 text-white animate-pulse'
                  : 'bg-slate-100 dark:bg-white/10 border border-slate-200 dark:border-white/15 text-amber-700 dark:text-amber-300'
              }`}
            >
              <Timer className="w-3.5 h-3.5" />
              <span>{timeLeft}ث</span>
            </div>
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10.5px] font-bold text-slate-600 dark:text-slate-300">
            <span>
              السؤال {qStep + 1} من {activeStage.questions.length}
            </span>
            <span className="px-2 py-0.5 rounded-md bg-cyan-500/15 dark:bg-cyan-500/20 text-cyan-800 dark:text-cyan-200">
              {activeStage.basePointsPerQuestion} نقطة / سؤال
            </span>
          </div>
          <div className="h-2 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
            <div
              className={`h-full transition-all duration-300 rounded-full ${
                isUrgent
                  ? 'bg-gradient-to-r from-rose-500 to-orange-500'
                  : 'bg-gradient-to-r from-cyan-500 via-emerald-500 to-amber-400'
              }`}
              style={{ width: `${Math.max(4, qProgressPct)}%` }}
            />
          </div>
        </div>

        <h3 className="font-display text-sm sm:text-base font-extrabold text-slate-900 dark:text-white leading-relaxed py-1">
          {currentQ.questionAr}
        </h3>

        <div className="space-y-2">
          {currentQ.optionsAr.map((opt, idx) => {
            const isEliminated = eliminatedOpts.includes(idx);
            const chosen = selectedOpt === idx;
            const isRight = idx === currentQ.answerIndex;
            const reveal = selectedOpt !== null || revealedAnswer;
            if (isEliminated && !reveal) {
              return (
                <div
                  key={idx}
                  className="w-full px-3.5 py-2.5 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-slate-400 line-through text-xs font-bold opacity-50"
                >
                  {opt} (تم حذفها)
                </div>
              );
            }
            return (
              <button
                key={idx}
                type="button"
                disabled={reveal || isEliminated}
                onClick={() => {
                  setSelectedOpt(idx);
                  if (idx === currentQ.answerIndex) {
                    playCorrectSound();
                    const nextStreak = streak + 1;
                    setStreak(nextStreak);
                    setMaxStreak((m) => Math.max(m, nextStreak));
                    if (nextStreak >= 2) {
                      setComboBonusTotal((b) => b + 40);
                    }
                    setCorrectCount((c) => c + 1);
                    tryVibrate(25);
                  } else {
                    playWrongSound();
                    setStreak(0);
                    tryVibrate([40, 30, 40]);
                  }
                }}
                className={`w-full flex items-center justify-between gap-2 text-right px-3.5 py-3 rounded-2xl border text-xs sm:text-sm font-bold cursor-pointer transition-all active:scale-[0.98] ${
                  reveal && isRight
                    ? 'bg-emerald-50 dark:bg-emerald-500/25 border-emerald-500 text-emerald-900 dark:text-emerald-100 shadow-sm'
                    : reveal && chosen && !isRight
                    ? 'bg-rose-50 dark:bg-rose-500/25 border-rose-500 text-rose-900 dark:text-rose-100'
                    : reveal
                    ? 'bg-slate-50 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-400 opacity-65'
                    : 'bg-slate-50 dark:bg-white/10 border-slate-200 dark:border-white/15 text-slate-900 dark:text-white hover:bg-sky-50 dark:hover:bg-white/15 hover:border-cyan-500/70'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className="w-6 h-6 rounded-lg bg-slate-200 dark:bg-white/10 font-mono-tech text-[11px] font-black flex items-center justify-center shrink-0">
                    {['أ', 'ب', 'ج'][idx] ?? idx + 1}
                  </span>
                  <span className="leading-snug">{opt}</span>
                </span>
                {reveal && isRight && <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-300 shrink-0" />}
                {reveal && chosen && !isRight && <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-300 shrink-0" />}
              </button>
            );
          })}
        </div>

        {/* Hint Helpers (Deduct points) */}
        {selectedOpt === null && !revealedAnswer && (
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              disabled={eliminatedOpts.length >= currentQ.optionsAr.length - 1}
              onClick={() => {
                const wrongIndices = currentQ.optionsAr
                  .map((_, i) => i)
                  .filter((i) => i !== currentQ.answerIndex && !eliminatedOpts.includes(i));
                if (wrongIndices.length === 0) return;
                const pick = wrongIndices[Math.floor(Math.random() * wrongIndices.length)];
                setEliminatedOpts((prev) => [...prev, pick]);
                applyHintPenalty(HINT_REMOVE_COST);
                tryVibrate(15);
              }}
              className="flex-1 min-w-[130px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-amber-400/60 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200 text-[11px] font-extrabold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed hover:bg-amber-100 dark:hover:bg-amber-900/40"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>حذف إجابة (-{HINT_REMOVE_COST} ن)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setRevealedAnswer(true);
                setSelectedOpt(currentQ.answerIndex);
                setStreak(0);
                setCorrectCount((c) => c + 1);
                applyHintPenalty(HINT_REVEAL_COST);
                playCorrectSound();
                tryVibrate(15);
              }}
              className="flex-1 min-w-[130px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-rose-400/60 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200 text-[11px] font-extrabold cursor-pointer hover:bg-rose-100 dark:hover:bg-rose-900/40"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>كشف الإجابة (-{HINT_REVEAL_COST} ن)</span>
            </button>
          </div>
        )}

        {selectedOpt !== null && (
          <div className="space-y-2.5 pt-1">
            <div
              className={`text-xs font-semibold p-3 rounded-2xl border leading-relaxed ${
                selectedOpt === currentQ.answerIndex
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-400/60 text-emerald-900 dark:text-emerald-100'
                  : 'bg-amber-50 dark:bg-amber-500/15 border-amber-400/60 text-amber-900 dark:text-amber-100'
              }`}
            >
              <div className="font-extrabold mb-0.5">
                {selectedOpt === currentQ.answerIndex
                  ? streak >= 2
                    ? `إجابة رائعة! +40 مكافأة سلسلة ×${streak}`
                    : 'إجابة صحيحة! أحسنت يا أسطى'
                  : 'انتبه لهذه المعلومة:'}
              </div>
              {currentQ.explainAr}
            </div>
            <button
              type="button"
              onClick={() => {
                if (qStep + 1 >= activeStage.questions.length) {
                  finishStage(correctCount, timeLeft, false, comboBonusTotal);
                } else {
                  setQStep((s) => s + 1);
                  setSelectedOpt(null);
                  setEliminatedOpts([]);
                  setRevealedAnswer(false);
                }
              }}
              className="w-full py-3 rounded-2xl bg-gradient-to-r from-cyan-500 via-emerald-500 to-teal-500 hover:brightness-110 text-slate-950 text-xs sm:text-sm font-extrabold cursor-pointer shadow-lg"
            >
              {qStep + 1 >= activeStage.questions.length ? 'عرض نتيجة المرحلة' : 'السؤال التالي ←'}
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => setActiveStage(null)}
          className="w-full py-1.5 text-[11px] font-bold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
        >
          خروج لقائمة المراحل
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3" dir="rtl">
      {/* Player Balance & High-Score Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-sky-50 via-white to-amber-50 dark:from-[#0e1f33] dark:via-[#12334d] dark:to-[#1a223f] border border-cyan-500/40 p-3.5 text-slate-900 dark:text-white shadow-md dark:shadow-xl space-y-3">
        <div className="absolute -left-8 -top-8 w-28 h-28 rounded-full bg-cyan-400/15 dark:bg-cyan-400/20 blur-2xl pointer-events-none" />
        <div className="absolute -right-6 -bottom-8 w-28 h-28 rounded-full bg-amber-400/15 dark:bg-amber-400/20 blur-2xl pointer-events-none" />

        <div className="relative flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[10.5px] font-bold text-cyan-800 dark:text-cyan-200 flex items-center gap-1">
              <Zap className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
              <span>
                رتبتك: <span className={rank.color}>{rank.label}</span>
              </span>
            </div>
            <div className="font-display text-sm sm:text-base font-extrabold mt-0.5 flex flex-wrap items-center gap-2">
              <span>{completedMissionsCount}/{TOTAL_MISSIONS_COUNT} مهام</span>
              <span>·</span>
              <span>{progress.completedStageKeys.length}/{TOTAL_STAGES_COUNT} مرحلة</span>
              <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-300 font-mono-tech text-xs">
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                {totalStars}/{maxStars}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="text-center px-2.5 py-1.5 rounded-2xl bg-white/80 dark:bg-white/10 border border-cyan-500/40">
              <div className="text-[9px] font-bold text-cyan-800 dark:text-cyan-200">نقاط الشهر</div>
              <div className="font-mono-tech text-sm font-black text-cyan-700 dark:text-cyan-300">
                {monthlyPoints.toLocaleString()}
              </div>
            </div>
            <div className="text-center px-2.5 py-1.5 rounded-2xl bg-white/80 dark:bg-white/10 border border-amber-500/40">
              <div className="text-[9px] font-bold text-amber-800 dark:text-amber-200">رصيدك الكلي</div>
              <div className="font-mono-tech text-sm font-black text-amber-700 dark:text-amber-300 flex items-center justify-center gap-0.5">
                <Flame className="w-3.5 h-3.5 fill-amber-400" />
                {pointsBalance.toLocaleString()}
              </div>
            </div>
          </div>
        </div>

        {/* High Score Milestone Bar */}
        <div className="relative space-y-1">
          <div className="flex items-center justify-between text-[10px] font-bold text-slate-700 dark:text-slate-200">
            <span className="flex items-center gap-1">
              <Target className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
              <span>التقدم نحو الحد الأعلى ({HIGH_SCORE_REWARD_THRESHOLD.toLocaleString()} نقطة)</span>
            </span>
            <span className="font-mono-tech text-amber-700 dark:text-amber-300">{thresholdPct}%</span>
          </div>
          <div className="h-2 rounded-full bg-slate-200 dark:bg-white/15 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-cyan-500 via-emerald-500 to-amber-400 transition-all duration-300"
              style={{ width: `${Math.max(2, thresholdPct)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Free Monthly Subscription Rule Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-amber-50 to-orange-50 dark:from-amber-950/45 dark:to-orange-950/35 border border-amber-300/80 dark:border-amber-500/40 p-2.5 flex items-center gap-2.5 text-xs">
        <div className="w-9 h-9 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center shrink-0">
          <Crown className="w-5 h-5" />
        </div>
        <div className="min-w-0 leading-snug">
          <div className="font-extrabold text-amber-900 dark:text-amber-200">
            جائزة شهر {currentMonthLabel}: اشتراك شهري مجاني
          </div>
          <div className="text-[11px] font-semibold text-amber-800/90 dark:text-amber-200/80">
            المشترك الذي يحافظ على أعلى نقاط خلال الشهر يفوز باشتراك شهري مجاني تلقائياً.
          </div>
        </div>
      </div>

      {/* View Switcher (2 tabs: Missions + Leaderboard; Circuit Design is inside Missions) */}
      <div className="flex items-center gap-1 bg-white dark:bg-[#121215] border border-blue-200/80 dark:border-[#26262b] p-1.5 rounded-2xl shadow-xs">
        <button
          type="button"
          onClick={() => setView('missions')}
          className={`flex-1 px-2.5 py-2 rounded-xl text-[11px] sm:text-xs font-extrabold cursor-pointer flex items-center justify-center gap-1.5 transition-all ${
            view === 'missions'
              ? 'bg-gradient-to-r from-cyan-600 to-emerald-600 text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span>المهام ({TOTAL_MISSIONS_COUNT + 1})</span>
        </button>
        <button
          type="button"
          onClick={() => setView('leaderboard')}
          className={`flex-1 px-2.5 py-2 rounded-xl text-[11px] sm:text-xs font-extrabold cursor-pointer flex items-center justify-center gap-1.5 transition-all ${
            view === 'leaderboard'
              ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 shadow-sm'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          <Trophy className="w-3.5 h-3.5 shrink-0" />
          <span>المتصدرون</span>
        </button>
      </div>

      {view === 'missions' ? (
        showDesignMission ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 bg-white dark:bg-[#121215] border border-slate-200 dark:border-[#26262b] rounded-2xl p-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setShowDesignMission(false)}
                  className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-[#1e242e] text-slate-800 dark:text-white flex items-center justify-center cursor-pointer shrink-0"
                  aria-label="رجوع للمهام"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <div className="min-w-0">
                  <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                    6. مهمة تصميم الدوائر المنزلية (عملي متقدم)
                  </div>
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    وصّل الأسلاك على البراغي الحقيقية لكل جهاز لجمع نقاط إضافية
                  </div>
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-rose-500 to-orange-500 text-white flex items-center justify-center shrink-0 shadow">
                <Zap className="w-5 h-5" />
              </div>
            </div>
            <HomeCircuitDesignChallenge
              completedIds={progress.completedDesignIds}
              onComplete={handleCompleteDesign}
            />
          </div>
        ) : selectedMission ? (
          /* 10 Stages Inside Selected Mission */
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 bg-white dark:bg-[#121215] border border-slate-200 dark:border-[#26262b] rounded-2xl p-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setSelectedMissionId(null)}
                  className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-[#1e242e] text-slate-800 dark:text-white flex items-center justify-center cursor-pointer shrink-0"
                  aria-label="رجوع للمهام"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <div className="min-w-0">
                  <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                    {selectedMission.id}. {selectedMission.titleAr}
                  </div>
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    5 مراحل أسئلة · 5 مراحل تطبيق عملي
                  </div>
                </div>
              </div>
              <div
                className={`w-10 h-10 rounded-xl bg-gradient-to-br ${selectedMission.colorGradient} text-white flex items-center justify-center shrink-0 shadow`}
              >
                {renderMissionIcon(selectedMission.iconKey, 'w-5 h-5')}
              </div>
            </div>

            {(() => {
              const quizStages = getMissionQuizStages(selectedMission);
              const practicalStages = getMissionPracticalStages(selectedMission);
              const allKeys = [...quizStages.map((s) => s.stageKey), ...practicalStages.map((s) => s.stageKey)];

              return (
                <div className="space-y-3">
                  <div className="text-[11px] font-extrabold text-cyan-700 dark:text-cyan-300 px-1">
                    أولاً: مراحل الأسئلة (1 - 5)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {quizStages.map((stage, idx) => {
                      const isDone = progress.completedStageKeys.includes(stage.stageKey);
                      const isUnlocked = idx === 0 || progress.completedStageKeys.includes(allKeys[idx - 1]);
                      const bestPts = progress.stageBestPoints[stage.stageKey] || 0;
                      const stars = progress.stageStars[stage.stageKey] || 0;
                      const maxPossible = stage.basePointsPerQuestion * 5 + stage.stageBonusPoints;

                      return (
                        <button
                          key={stage.stageKey}
                          type="button"
                          disabled={!isUnlocked}
                          onClick={() => startStage(stage)}
                          className={`w-full text-right rounded-2xl border p-3 flex items-center justify-between gap-2.5 transition-all ${
                            isDone
                              ? 'bg-white dark:bg-[#121215] border-emerald-400/70 dark:border-emerald-500/50 cursor-pointer hover:border-emerald-400'
                              : isUnlocked
                              ? 'bg-white dark:bg-[#121215] border-blue-300 dark:border-cyan-500/50 cursor-pointer hover:scale-[1.01] shadow-xs'
                              : 'bg-slate-100/70 dark:bg-[#0c0c0f] border-slate-200 dark:border-[#242429] opacity-65 cursor-not-allowed'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className={`w-10 h-10 rounded-xl flex items-center justify-center font-mono-tech text-sm font-black shrink-0 ${
                                isDone
                                  ? 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white'
                                  : isUnlocked
                                  ? `bg-gradient-to-br ${selectedMission.colorGradient} text-white`
                                  : 'bg-slate-300 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400'
                              }`}
                            >
                              {isDone ? (
                                <CheckCircle2 className="w-5 h-5" />
                              ) : isUnlocked ? (
                                stage.stageNumber
                              ) : (
                                <Lock className="w-4 h-4" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                                المرحلة {stage.stageNumber}: {stage.titleAr}
                              </div>
                              <div className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5">
                                <span>5 أسئلة</span>
                                <span>·</span>
                                <span>{stage.timeLimitSec}ث</span>
                                <span>·</span>
                                <span className="text-amber-600 dark:text-amber-400">
                                  {isDone ? `${bestPts} نقطة` : `حتى ${maxPossible}+ نقطة`}
                                </span>
                              </div>
                            </div>
                          </div>
                          <div className="flex flex-col items-end gap-1 shrink-0">
                            {isDone ? (
                              <div className="flex items-center gap-0.5">
                                {[1, 2, 3].map((s) => (
                                  <Star
                                    key={s}
                                    className={`w-3.5 h-3.5 ${
                                      s <= stars ? 'text-amber-400 fill-amber-400' : 'text-slate-300 dark:text-zinc-700'
                                    }`}
                                  />
                                ))}
                              </div>
                            ) : isUnlocked ? (
                              <span className="px-2 py-1 rounded-lg bg-blue-600 text-white text-[10px] font-extrabold">
                                ابدأ
                              </span>
                            ) : (
                              <span className="text-[10px] font-bold text-slate-400">مغلق</span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="text-[11px] font-extrabold text-rose-600 dark:text-orange-300 px-1 pt-1">
                    ثانياً: مراحل التطبيق العملي (6 - 10)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {practicalStages.map((pStage, pIdx) => {
                      const globalIdx = 5 + pIdx;
                      const isDone = progress.completedStageKeys.includes(pStage.stageKey);
                      const isUnlocked = progress.completedStageKeys.includes(allKeys[globalIdx - 1]);
                      return (
                        <button
                          key={pStage.stageKey}
                          type="button"
                          disabled={!isUnlocked}
                          onClick={() => startPracticalStage(pStage)}
                          className={`w-full text-right rounded-2xl border p-3 flex items-center justify-between gap-2.5 transition-all ${
                            isDone
                              ? 'bg-white dark:bg-[#121215] border-emerald-400/70 dark:border-emerald-500/50 cursor-pointer hover:border-emerald-400'
                              : isUnlocked
                              ? 'bg-gradient-to-l from-rose-50/60 to-amber-50/60 dark:from-rose-950/25 dark:to-amber-950/20 border-orange-300 dark:border-orange-500/50 cursor-pointer hover:scale-[1.01] shadow-xs'
                              : 'bg-slate-100/70 dark:bg-[#0c0c0f] border-slate-200 dark:border-[#242429] opacity-65 cursor-not-allowed'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className={`w-10 h-10 rounded-xl flex items-center justify-center font-mono-tech text-sm font-black shrink-0 ${
                                isDone
                                  ? 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white'
                                  : isUnlocked
                                  ? 'bg-gradient-to-br from-rose-500 to-orange-500 text-white'
                                  : 'bg-slate-300 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400'
                              }`}
                            >
                              {isDone ? (
                                <CheckCircle2 className="w-5 h-5" />
                              ) : isUnlocked ? (
                                pStage.stageNumber
                              ) : (
                                <Lock className="w-4 h-4" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                                عملي {pStage.stageNumber}: {pStage.titleAr}
                              </div>
                              <div className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5">
                                <Zap className="w-3 h-3 text-orange-500" />
                                <span>توصيل أسلاك</span>
                                <span>·</span>
                                <span className="text-amber-600 dark:text-amber-400">
                                  +{pStage.challenge.points} نقطة
                                </span>
                              </div>
                            </div>
                          </div>
                          <div className="flex flex-col items-end gap-1 shrink-0">
                            {isDone ? (
                              <span className="px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-extrabold">
                                مكتملة ✓
                              </span>
                            ) : isUnlocked ? (
                              <span className="px-2 py-1 rounded-lg bg-gradient-to-l from-rose-500 to-orange-500 text-white text-[10px] font-extrabold">
                                توصيل
                              </span>
                            ) : (
                              <span className="text-[10px] font-bold text-slate-400">مغلق</span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
          </div>
        ) : (
          /* 5 Missions Overview Grid */
          <div className="space-y-2.5">
            {USTA_MISSIONS.map((mission, mIdx) => {
              const allKeys = getMissionAllStageKeys(mission);
              const doneInMission = allKeys.filter((k) =>
                progress.completedStageKeys.includes(k)
              ).length;
              const missionPts = allKeys.reduce(
                (sum, k) => sum + (progress.stageBestPoints[k] || 0),
                0
              );
              const pct = Math.round((doneInMission / Math.max(1, allKeys.length)) * 100);
              const unlocked = isMissionUnlocked(mIdx);
              return (
                <button
                  key={mission.id}
                  type="button"
                  disabled={!unlocked}
                  onClick={() => {
                    if (unlocked) setSelectedMissionId(mission.id);
                  }}
                  className={`w-full text-right rounded-3xl border p-3.5 shadow-xs transition-all space-y-2.5 ${
                    unlocked
                      ? 'bg-white dark:bg-[#121215] border-slate-200 dark:border-[#26262b] hover:border-cyan-400/70 cursor-pointer active:scale-[0.99]'
                      : 'bg-slate-100/80 dark:bg-[#0d0d10] border-slate-200 dark:border-[#222227] opacity-65 cursor-not-allowed'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-md ${
                          unlocked
                            ? `bg-gradient-to-br ${mission.colorGradient} text-white`
                            : 'bg-slate-300 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400'
                        }`}
                      >
                        {unlocked ? renderMissionIcon(mission.iconKey, 'w-6 h-6') : <Lock className="w-5 h-5" />}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                          {mission.id}. {mission.titleAr}
                        </div>
                        <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {unlocked ? mission.subtitleAr : `مغلقة — أكمل المهمة ${mission.id - 1} أولاً`}
                        </div>
                      </div>
                    </div>
                    <div className="text-left shrink-0">
                      <div className="font-mono-tech text-xs font-black text-amber-600 dark:text-amber-400">
                        {missionPts.toLocaleString()} ن
                      </div>
                      <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                        {doneInMission}/{allKeys.length} مراحل
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-zinc-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full bg-gradient-to-r ${mission.colorGradient} transition-all duration-300`}
                        style={{ width: `${Math.max(pct > 0 ? 4 : 0, pct)}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 dark:text-slate-400">
                      <span>5 مراحل أسئلة + 5 تطبيق عملي</span>
                      <span className={unlocked ? 'text-blue-600 dark:text-cyan-400 font-extrabold' : 'text-slate-400'}>
                        {!unlocked
                          ? 'مغلقة 🔒'
                          : doneInMission === allKeys.length
                          ? 'مكتملة بالكامل ✓'
                          : 'دخول للمراحل ←'}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}

            {/* Mission 6: Free Practice All 8 Circuits (unlocks after completing Mission 5) */}
            {(() => {
              const allMissionsDone = USTA_MISSIONS.every((m) => isMissionComplete(m));
              return (
                <button
                  type="button"
                  disabled={!allMissionsDone}
                  onClick={() => {
                    if (allMissionsDone) setShowDesignMission(true);
                  }}
                  className={`w-full text-right rounded-3xl border p-3.5 shadow-xs transition-all space-y-2.5 ${
                    allMissionsDone
                      ? 'bg-gradient-to-l from-rose-50/80 via-white to-amber-50/80 dark:from-rose-950/30 dark:via-[#121215] dark:to-amber-950/25 border-rose-300/80 dark:border-rose-500/45 hover:border-amber-400 cursor-pointer active:scale-[0.99]'
                      : 'bg-slate-100/80 dark:bg-[#0d0d10] border-slate-200 dark:border-[#222227] opacity-65 cursor-not-allowed'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-md ${
                          allMissionsDone
                            ? 'bg-gradient-to-br from-rose-500 to-orange-500 text-white'
                            : 'bg-slate-300 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400'
                        }`}
                      >
                        {allMissionsDone ? <Zap className="w-6 h-6" /> : <Lock className="w-5 h-5" />}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                          6. تصميم الدوائر المنزلية (عملي متقدم)
                        </div>
                        <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 truncate mt-0.5">
                          {allMissionsDone
                            ? 'وصّل الأسلاك مباشرة على البراغي الحقيقية لكل جهاز'
                            : 'مغلقة — أكمل المهمة 5 أولاً'}
                        </div>
                      </div>
                    </div>
                    <div className="text-left shrink-0">
                      <div className="font-mono-tech text-xs font-black text-rose-600 dark:text-rose-400">
                        متقدم
                      </div>
                      <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                        {progress.completedDesignIds.length}/8 دوائر
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-zinc-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-rose-500 to-orange-500 transition-all duration-300"
                        style={{
                          width: `${Math.max(
                            progress.completedDesignIds.length > 0 ? 4 : 0,
                            Math.round((progress.completedDesignIds.length / 8) * 100)
                          )}%`,
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 dark:text-slate-400">
                      <span>8 تحديات عملية لتصميم الدوائر</span>
                      <span className={allMissionsDone ? 'text-rose-600 dark:text-orange-400 font-extrabold' : 'text-slate-400'}>
                        {!allMissionsDone
                          ? 'مغلقة 🔒'
                          : progress.completedDesignIds.length === 8
                          ? 'مكتملة بالكامل ✓'
                          : 'دخول للتحدي العملي ←'}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })()}
          </div>
        )
      ) : (
        /* Leaderboard View (Monthly Top Free Subscription + All-time Balance) */
        <div className="rounded-3xl bg-white dark:bg-[#121215] border border-blue-200/80 dark:border-[#26262b] p-3.5 space-y-3 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Trophy className="w-4 h-4 text-amber-500" />
              <span>{boardMode === 'monthly' ? `متصدرو شهر ${currentMonthLabel}` : 'الرصيد الكلي'}</span>
            </h3>
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-[#0c0c0f] p-0.5 rounded-xl border border-slate-200 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => setBoardMode('monthly')}
                className={`px-2.5 py-1 rounded-lg text-[10.5px] font-extrabold cursor-pointer ${
                  boardMode === 'monthly' ? 'bg-amber-400 text-slate-950' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                الشهر
              </button>
              <button
                type="button"
                onClick={() => setBoardMode('all')}
                className={`px-2.5 py-1 rounded-lg text-[10.5px] font-extrabold cursor-pointer ${
                  boardMode === 'all' ? 'bg-blue-600 text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                الرصيد الكلي
              </button>
            </div>
          </div>

          {loadingBoard && leaderboard.length === 0 ? (
            <p className="py-8 text-center text-xs font-bold text-slate-500">جاري تحميل الترتيب...</p>
          ) : leaderboard.length === 0 ? (
            <p className="py-8 text-center text-xs font-bold text-slate-500">
              كن أول متصدر في مسابقة الأسطه واحجز الاشتراك الشهري المجاني!
            </p>
          ) : (
            <div className="space-y-1.5">
              {leaderboard.map((entry, idx) => {
                const isMe = auth.currentUser?.uid === entry.uid;
                const shownPts =
                  boardMode === 'monthly'
                    ? entry.monthKey === currentMonthKey
                      ? entry.monthlyPoints ?? entry.points
                      : 0
                    : entry.points;
                const badge =
                  idx === 0
                    ? 'bg-amber-400 text-slate-950'
                    : idx === 1
                    ? 'bg-slate-300 text-slate-900'
                    : idx === 2
                    ? 'bg-orange-400 text-white'
                    : 'bg-slate-100 dark:bg-[#0c0c0f] text-slate-600 dark:text-slate-300';
                return (
                  <div
                    key={entry.uid}
                    className={`flex items-center justify-between gap-2 p-2.5 rounded-2xl border ${
                      isMe
                        ? 'bg-blue-50 dark:bg-blue-950/35 border-blue-400'
                        : idx === 0 && boardMode === 'monthly'
                        ? 'bg-amber-50 dark:bg-amber-950/25 border-amber-400/70'
                        : 'bg-[#f8fbff] dark:bg-[#000000] border-blue-100 dark:border-[#26262b]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-lg font-mono-tech text-xs font-black flex items-center justify-center shrink-0 ${badge}`}
                      >
                        {idx === 0 ? <Crown className="w-4 h-4" /> : idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate flex items-center gap-1.5">
                          <span>
                            {entry.displayName} {isMe ? '(أنت)' : ''}
                          </span>
                          {idx === 0 && boardMode === 'monthly' && shownPts > 0 && (
                            <span className="px-1.5 py-0.2 rounded bg-amber-400/25 text-amber-800 dark:text-amber-200 text-[9.5px] font-extrabold">
                              اشتراك مجاني
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                          {entry.governorate} · {entry.completedStages}/{TOTAL_STAGES_COUNT} مرحلة
                          {entry.rewardEligible && ' · بلغ الحد الأعلى'}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono-tech text-xs font-black text-emerald-600 dark:text-emerald-400 shrink-0">
                      {shownPts.toLocaleString()} ن
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          <div className="pt-1 flex items-center justify-center gap-1.5 text-[10.5px] font-bold text-slate-500 dark:text-slate-400">
            <Award className="w-3.5 h-3.5 text-amber-500" />
            <span>تُحفظ النقاط في رصيدك وتُحتسب جائزة الاشتراك لأعلى نقاط في الشهر.</span>
          </div>
        </div>
      )}
    </div>
  );
};
