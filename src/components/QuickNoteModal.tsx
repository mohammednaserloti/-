import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Camera,
  Check,
  CheckSquare,
  Edit3,
  FileText,
  Gauge,
  Image as ImageIcon,
  Mic,
  MicOff,
  Plus,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { AppSelect } from './AppSelect';
import type {
  FieldNote,
  MeasurementUnit,
  NoteChecklistItem,
  NoteColorId,
  NoteDraft,
  NoteTemplate,
  NoteType,
} from '../types/notes';
import {
  MEASUREMENT_UNITS,
  NOTE_COLOR_META,
  NOTE_TEMPLATES,
  NOTE_TYPE_LABELS,
} from '../types/notes';
import {
  compressWorkshopImage,
  loadNoteDraft,
  saveNoteDraft,
} from '../utils/notesFaultsStore';
import {
  loadAllSavedCustomerNames,
  normalizeCustomerKey,
  type SavedProjectMeta,
} from '../utils/projectStore';
import { ImageAnnotatorModal } from './ImageAnnotatorModal';

interface QuickNoteModalProps {
  initialNote?: FieldNote | null;
  initialTemplate?: NoteTemplate | null;
  savedProjects: SavedProjectMeta[];
  onSaveNote: (note: FieldNote) => void;
  onClose: () => void;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionInstance) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as Record<string, unknown>;
  return (w.SpeechRecognition || w.webkitSpeechRecognition || null) as
    | (new () => SpeechRecognitionInstance)
    | null;
}

export const QuickNoteModal: React.FC<QuickNoteModalProps> = ({
  initialNote,
  initialTemplate,
  savedProjects,
  onSaveNote,
  onClose,
}) => {
  const isEditing = Boolean(initialNote);

  const initState = (): NoteDraft => {
    if (initialNote) {
      return {
        id: initialNote.id,
        type: initialNote.type,
        title: initialNote.title ?? '',
        text: initialNote.text,
        checklist: initialNote.checklist ? initialNote.checklist.map((c) => ({ ...c })) : [],
        measurement: initialNote.measurement
          ? { ...initialNote.measurement }
          : { pointName: '', value: '', unit: 'V' },
        imageDataUrl: initialNote.imageDataUrl,
        imageCaption: initialNote.imageCaption ?? '',
        color: initialNote.color,
        tagsText: initialNote.tags.join(' '),
        projectId: initialNote.projectId,
        projectName: initialNote.projectName,
        clientName: initialNote.clientName,
        location: initialNote.location ?? '',
        reminderAt: initialNote.reminderAt,
        updatedAt: Date.now(),
      };
    }

    if (initialTemplate) {
      return {
        type: initialTemplate.type,
        title: initialTemplate.title,
        text: initialTemplate.text,
        checklist: (initialTemplate.checklist ?? []).map((t, idx) => ({
          id: `chk_${Date.now()}_${idx}`,
          text: t,
          done: false,
        })),
        measurement: {
          pointName: initialTemplate.measurementPoint ?? '',
          value: '',
          unit: initialTemplate.measurementUnit ?? 'V',
        },
        color: initialTemplate.color,
        tagsText: initialTemplate.tags,
        location: '',
        updatedAt: Date.now(),
      };
    }

    const existingDraft = loadNoteDraft();
    if (existingDraft) {
      return existingDraft;
    }

    return {
      type: 'text',
      title: '',
      text: '',
      checklist: [],
      measurement: { pointName: '', value: '', unit: 'V' },
      color: 'blue',
      tagsText: '',
      location: '',
      updatedAt: Date.now(),
    };
  };

  const [draft, setDraft] = useState<NoteDraft>(initState);
  const [newTaskText, setNewTaskText] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(
    Boolean(
      initialNote?.projectName ||
        initialNote?.location ||
        initialNote?.reminderAt ||
        initialNote?.tags?.length
    )
  );
  const [isListening, setIsListening] = useState(false);
  const [voiceMsg, setVoiceMsg] = useState<string | null>(null);
  const [annotatingImage, setAnnotatingImage] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [savedClients] = useState<string[]>(() => loadAllSavedCustomerNames(savedProjects));
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  // Gracefully display legacy linked client stored only in projectName
  const resolvedClientValue =
    draft.clientName?.trim() ||
    (draft.projectName &&
    savedClients.some(
      (c) => normalizeCustomerKey(c) === normalizeCustomerKey(draft.projectName || '')
    )
      ? draft.projectName.trim()
      : '');

  // Auto-save draft continuously while typing for new notes
  useEffect(() => {
    if (isEditing) return;
    const hasContent =
      Boolean(draft.title.trim()) ||
      Boolean(draft.text.trim()) ||
      draft.checklist.length > 0 ||
      Boolean(draft.measurement.value.trim()) ||
      Boolean(draft.imageDataUrl);
    if (hasContent) {
      saveNoteDraft({ ...draft, updatedAt: Date.now() });
    }
  }, [draft, isEditing]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  const applyTemplate = (tpl: NoteTemplate) => {
    setDraft((prev) => ({
      ...prev,
      type: tpl.type,
      color: tpl.color,
      title: tpl.title,
      text: tpl.text,
      tagsText: tpl.tags,
      checklist: (tpl.checklist ?? []).map((txt, idx) => ({
        id: `chk_${Date.now()}_${idx}`,
        text: txt,
        done: false,
      })),
      measurement: {
        pointName: tpl.measurementPoint ?? prev.measurement.pointName,
        value: prev.measurement.value,
        unit: tpl.measurementUnit ?? prev.measurement.unit,
      },
    }));
  };

  const toggleVoiceInput = () => {
    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setIsListening(false);
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setVoiceMsg('ميزة الإملاء الصوتي غير مدعومة في هذا المتصفح — يمكنك استخدام مايكروفون الكيبورد.');
      return;
    }

    if (!navigator.onLine) {
      setVoiceMsg('بدون إنترنت: قد يتطلب التعرّف الصوتي اتصالاً بالشبكة أو استخدام مايكروفون الكيبورد.');
    } else {
      setVoiceMsg('تكلّم الآن باللهجة العراقية أو العربية...');
    }

    try {
      const rec = new Ctor();
      rec.lang = 'ar-IQ';
      rec.continuous = false;
      rec.interimResults = false;
      rec.onresult = (ev) => {
        const last = ev.results[ev.results.length - 1];
        const spoken = last?.[0]?.transcript?.trim();
        if (spoken) {
          setDraft((prev) => ({
            ...prev,
            text: prev.text ? `${prev.text.trim()} ${spoken}` : spoken,
          }));
          setVoiceMsg('تم تحويل الصوت إلى نص وحفظ المسودة.');
        }
      };
      rec.onerror = () => {
        setVoiceMsg('تعذر التقاط الصوت — تأكد من صلاحية المايكروفون أو جرّب مايكروفون الكيبورد.');
        setIsListening(false);
      };
      rec.onend = () => {
        setIsListening(false);
      };
      recognitionRef.current = rec;
      rec.start();
      setIsListening(true);
    } catch {
      setVoiceMsg('تعذر تشغيل المايكروفون على هذا الجهاز.');
      setIsListening(false);
    }
  };

  const handleAddChecklistItem = () => {
    const clean = newTaskText.trim();
    if (!clean) return;
    const item: NoteChecklistItem = {
      id: `chk_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      text: clean,
      done: false,
    };
    setDraft((prev) => ({ ...prev, checklist: [...prev.checklist, item] }));
    setNewTaskText('');
  };

  const handlePickPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoBusy(true);
    try {
      const compressed = await compressWorkshopImage(file, 720, 0.72);
      setDraft((prev) => ({ ...prev, type: 'photo', imageDataUrl: compressed }));
    } catch {
      setVoiceMsg('تعذر تحميل الصورة المختارة.');
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleCommit = (closeAfter = true) => {
    const pendingTask = newTaskText.trim();
    const finalChecklist = pendingTask
      ? [
          ...draft.checklist,
          { id: `chk_${Date.now()}`, text: pendingTask, done: false },
        ]
      : draft.checklist;

    const tags = draft.tagsText
      .split(/[\s,،]+/)
      .map((t) => t.trim())
      .filter(Boolean)
      .map((t) => (t.startsWith('#') ? t : `#${t}`));

    const hasMeaningfulContent =
      Boolean(draft.title.trim()) ||
      Boolean(draft.text.trim()) ||
      finalChecklist.length > 0 ||
      Boolean(draft.measurement.value.trim()) ||
      Boolean(draft.imageDataUrl);

    if (!hasMeaningfulContent) {
      if (closeAfter) onClose();
      return;
    }

    const nowIso = new Date().toISOString();
    const saved: FieldNote = {
      id: initialNote?.id || `note_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: draft.type,
      title: draft.title.trim() || undefined,
      text: draft.text.trim(),
      checklist: draft.type === 'checklist' ? finalChecklist : initialNote?.checklist,
      measurement:
        draft.type === 'measurement'
          ? {
              pointName: draft.measurement.pointName.trim() || 'نقطة فحص',
              value: draft.measurement.value.trim(),
              unit: draft.measurement.unit,
            }
          : initialNote?.measurement,
      imageDataUrl: draft.type === 'photo' ? draft.imageDataUrl : initialNote?.imageDataUrl,
      imageCaption: draft.type === 'photo' ? draft.imageCaption?.trim() : initialNote?.imageCaption,
      color: draft.color,
      tags,
      projectId: draft.projectId || undefined,
      projectName: draft.projectName || undefined,
      clientName: draft.clientName?.trim() || undefined,
      location: draft.location.trim() || undefined,
      pinned: initialNote?.pinned ?? false,
      done: initialNote?.done ?? false,
      reminderAt: draft.reminderAt || undefined,
      reminderNotified:
        initialNote && initialNote.reminderAt === draft.reminderAt
          ? initialNote.reminderNotified
          : false,
      createdAt: initialNote?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    onSaveNote(saved);
    if (!isEditing) saveNoteDraft(null);
    if (closeAfter) onClose();
  };

  const handleCloseWithAutoDraft = () => {
    if (!isEditing) {
      const hasContent =
        Boolean(draft.title.trim()) ||
        Boolean(draft.text.trim()) ||
        draft.checklist.length > 0 ||
        Boolean(draft.measurement.value.trim()) ||
        Boolean(draft.imageDataUrl);
      if (hasContent) {
        saveNoteDraft({ ...draft, updatedAt: Date.now() });
      }
    }
    onClose();
  };

  const typeButtons: { id: NoteType; label: string; icon: React.ReactNode }[] = [
    { id: 'text', label: 'نص', icon: <FileText className="w-4 h-4" /> },
    { id: 'checklist', label: 'مهام', icon: <CheckSquare className="w-4 h-4" /> },
    { id: 'measurement', label: 'قياس', icon: <Gauge className="w-4 h-4" /> },
    { id: 'photo', label: 'صورة', icon: <ImageIcon className="w-4 h-4" /> },
  ];

  return (
    <>
      <div
        onClick={handleCloseWithAutoDraft}
        className="fixed inset-0 z-[60] bg-slate-950/65 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full sm:max-w-lg bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col max-h-[92dvh] animate-popover-in"
        >
          {/* Sheet handle for mobile */}
          <div className="sm:hidden flex justify-center pt-2">
            <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-600" />
          </div>

          {/* Header */}
          <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-blue-100 dark:border-[#303947]">
            <div>
              <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                {isEditing ? 'تعديل الملاحظة' : 'ملاحظة سريعة'}
              </h3>
              {!isEditing && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  تُحفظ المسودة تلقائياً أثناء الكتابة
                </p>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              {!isEditing && (draft.text || draft.title || draft.checklist.length > 0 || draft.imageDataUrl) && (
                <button
                  type="button"
                  onClick={() => {
                    saveNoteDraft(null);
                    setDraft({
                      type: 'text',
                      title: '',
                      text: '',
                      checklist: [],
                      measurement: { pointName: '', value: '', unit: 'V' },
                      color: 'blue',
                      tagsText: '',
                      location: '',
                      updatedAt: Date.now(),
                    });
                  }}
                  title="مسح المسودة"
                  className="px-2.5 h-9 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 text-xs font-bold cursor-pointer"
                >
                  تفريغ
                </button>
              )}
              <button
                type="button"
                onClick={handleCloseWithAutoDraft}
                className="w-9 h-9 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
            {/* Quick Templates Strip */}
            {!isEditing && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {NOTE_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => applyTemplate(tpl)}
                    className="whitespace-nowrap shrink-0 px-3 py-1.5 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] hover:bg-blue-100 dark:hover:bg-[#2a3340] border border-blue-200 dark:border-[#303947] text-[11px] font-bold text-blue-700 dark:text-blue-300 cursor-pointer"
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            )}

            {/* Type Selector */}
            <div className="grid grid-cols-4 gap-1.5 p-1 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-100 dark:border-[#303947]">
              {typeButtons.map((t) => {
                const active = draft.type === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, type: t.id }))}
                    className={`min-h-[40px] rounded-lg text-xs font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                      active
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-[#222831]'
                    }`}
                  >
                    {t.icon}
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Color Classification Row */}
            <div className="grid grid-cols-4 gap-1.5">
              {(['red', 'yellow', 'green', 'blue'] as NoteColorId[]).map((cid) => {
                const meta = NOTE_COLOR_META[cid];
                const selected = draft.color === cid;
                return (
                  <button
                    key={cid}
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, color: cid }))}
                    className={`min-h-[38px] rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                      selected
                        ? `${meta.cardTint} ${meta.borderTint} ${meta.textTint} ring-1 ring-current`
                        : 'bg-white dark:bg-[#191f28] border-blue-100 dark:border-[#303947] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <span className={`w-2.5 h-2.5 rounded-full ${meta.dotBg}`} />
                    <span>{meta.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Optional Title */}
            <input
              type="text"
              value={draft.title}
              onChange={(e) => setDraft((prev) => ({ ...prev, title: e.target.value }))}
              placeholder="عنوان الملاحظة (اختياري)"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />

            {/* Primary Text Area + Voice Mic Button */}
            <div className="relative">
              <textarea
                autoFocus
                rows={draft.type === 'text' ? 4 : 2}
                value={draft.text}
                onChange={(e) => setDraft((prev) => ({ ...prev, text: e.target.value }))}
                placeholder={`اكتب ${NOTE_TYPE_LABELS[draft.type]} هنا...`}
                className="w-full px-3.5 py-2.5 pl-12 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-sm text-slate-900 dark:text-white leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="button"
                onClick={toggleVoiceInput}
                title={isListening ? 'إيقاف التسجيل' : 'إملاء صوتي'}
                className={`absolute left-2 bottom-2.5 w-9 h-9 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                  isListening
                    ? 'bg-red-600 text-white animate-pulse'
                    : 'bg-blue-600/12 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300 hover:bg-blue-600 hover:text-white'
                }`}
              >
                {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
            </div>

            {voiceMsg && (
              <div className="text-[11px] font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-[#191f28] border border-blue-200/70 dark:border-[#303947] rounded-xl px-3 py-2">
                {voiceMsg}
              </div>
            )}

            {/* Type-Specific Body: Checklist */}
            {draft.type === 'checklist' && (
              <div className="p-3 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newTaskText}
                    onChange={(e) => setNewTaskText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddChecklistItem();
                      }
                    }}
                    placeholder="أضف مهمة أو مادة (مثلاً: شراء 3 قواطع)"
                    className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] text-xs font-bold text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={handleAddChecklistItem}
                    className="w-10 h-10 rounded-xl bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
                {draft.checklist.length > 0 && (
                  <div className="space-y-1.5">
                    {draft.checklist.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-white dark:bg-[#222831] border border-blue-100 dark:border-[#303947]"
                      >
                        <input
                          type="checkbox"
                          checked={item.done}
                          onChange={() =>
                            setDraft((prev) => ({
                              ...prev,
                              checklist: prev.checklist.map((x) =>
                                x.id === item.id ? { ...x, done: !x.done } : x
                              ),
                            }))
                          }
                          className="w-4 h-4 accent-blue-600 cursor-pointer"
                        />
                        <span
                          className={`flex-1 text-xs font-semibold ${
                            item.done ? 'line-through text-slate-400' : 'text-slate-800 dark:text-slate-100'
                          }`}
                        >
                          {item.text}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              checklist: prev.checklist.filter((x) => x.id !== item.id),
                            }))
                          }
                          className="p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Type-Specific Body: Measurement */}
            {draft.type === 'measurement' && (
              <div className="p-3 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] space-y-2.5">
                <input
                  type="text"
                  value={draft.measurement.pointName}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      measurement: { ...prev.measurement, pointName: e.target.value },
                    }))
                  }
                  placeholder="اسم النقطة المقاسة (مثال: بنل المطبخ L1-N)"
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] text-xs font-bold text-slate-900 dark:text-white"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={draft.measurement.value}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        measurement: { ...prev.measurement, value: e.target.value },
                      }))
                    }
                    placeholder="القيمة (مثلاً 224)"
                    className="px-3 py-2 rounded-xl bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] text-sm font-mono-tech font-bold text-slate-900 dark:text-white text-center"
                  />
                  <div className="grid grid-cols-4 gap-1">
                    {MEASUREMENT_UNITS.map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            measurement: {
                              ...prev.measurement,
                              unit: u.id as MeasurementUnit,
                            },
                          }))
                        }
                        title={u.label}
                        className={`rounded-lg text-xs font-mono-tech font-bold border cursor-pointer ${
                          draft.measurement.unit === u.id
                            ? 'bg-blue-600 border-blue-500 text-white'
                            : 'bg-white dark:bg-[#222831] border-blue-200 dark:border-[#303947] text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {u.id}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Type-Specific Body: Photo */}
            {draft.type === 'photo' && (
              <div className="p-3 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] space-y-2.5">
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handlePickPhoto}
                  className="hidden"
                />
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePickPhoto}
                  className="hidden"
                />
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={photoBusy}
                    onClick={() => cameraInputRef.current?.click()}
                    className="min-h-[42px] rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    <span>التقاط بالكاميرا</span>
                  </button>
                  <button
                    type="button"
                    disabled={photoBusy}
                    onClick={() => galleryInputRef.current?.click()}
                    className="min-h-[42px] rounded-xl bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] text-slate-800 dark:text-slate-100 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ImageIcon className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <span>اختيار من المعرض</span>
                  </button>
                </div>

                {draft.imageDataUrl && (
                  <div className="space-y-2">
                    <div className="relative rounded-xl overflow-hidden border border-blue-200 dark:border-[#303947] bg-slate-900">
                      <img
                        src={draft.imageDataUrl}
                        alt="صورة الملاحظة"
                        className="w-full max-h-56 object-contain"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setAnnotatingImage(draft.imageDataUrl ?? null)}
                        className="flex-1 min-h-[38px] rounded-xl bg-blue-600/12 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>رسم سهم / دائرة</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDraft((prev) => ({ ...prev, imageDataUrl: undefined }))}
                        className="px-3 min-h-[38px] rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 text-xs font-bold cursor-pointer"
                      >
                        حذف
                      </button>
                    </div>
                  </div>
                )}

                <input
                  type="text"
                  value={draft.imageCaption ?? ''}
                  onChange={(e) => setDraft((prev) => ({ ...prev, imageCaption: e.target.value }))}
                  placeholder="تعليق على الصورة..."
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] text-xs font-semibold text-slate-900 dark:text-white"
                />
              </div>
            )}

            {/* Direct Saved-Client Link (Stage 6: appears on client page without copying) */}
            <div className="p-2.5 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200/80 dark:border-[#303947] space-y-1.5 text-xs">
              <div className="flex items-center gap-1.5 font-extrabold text-blue-700 dark:text-blue-300">
                <UserCheck className="w-3.5 h-3.5 shrink-0" />
                <span>ربط بزبون محفوظ</span>
              </div>
              <AppSelect
                value={resolvedClientValue}
                onChange={(val) =>
                  setDraft((prev) => {
                    const nextClient = val || undefined;
                    const clearingLegacy =
                      !nextClient &&
                      !prev.clientName?.trim() &&
                      Boolean(prev.projectName?.trim()) &&
                      savedClients.some(
                        (c) =>
                          normalizeCustomerKey(c) ===
                          normalizeCustomerKey(prev.projectName || '')
                      );
                    return {
                      ...prev,
                      clientName: nextClient,
                      projectName: clearingLegacy ? undefined : prev.projectName,
                    };
                  })
                }
                options={[
                  { value: '', label: 'بدون ربط بزبون' },
                  ...(resolvedClientValue &&
                  !savedClients.some(
                    (c) => normalizeCustomerKey(c) === normalizeCustomerKey(resolvedClientValue)
                  )
                    ? [{ value: resolvedClientValue, label: resolvedClientValue }]
                    : []),
                  ...savedClients.map((name) => ({
                    value: name,
                    label: name,
                  })),
                ]}
              />
              {savedClients.length === 0 && (
                <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                  ماكو أسماء زبائن محفوظة بعد — أضف زبون من قسم «الزبائن» حتى يظهر هنا للربط.
                </p>
              )}
            </div>

            {/* Toggle extra details (Project, Location, Tags, Reminder) */}
            <button
              type="button"
              onClick={() => setShowAdvanced((s) => !s)}
              className="w-full py-2 rounded-xl border border-dashed border-blue-300 dark:border-[#364152] text-xs font-bold text-blue-700 dark:text-blue-300 hover:bg-blue-50/70 dark:hover:bg-[#191f28] cursor-pointer"
            >
              {showAdvanced ? 'إخفاء المشروع والوسوم والتذكير' : '+ مشروع، موقع، وسوم #، أو تذكير'}
            </button>

            {showAdvanced && (
              <div className="p-3 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] space-y-2.5 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="font-bold text-slate-600 dark:text-slate-300">
                    <span className="block mb-1">المشروع المرتبط</span>
                    <AppSelect
                      value={draft.projectId ?? ''}
                      onChange={(val) => {
                        const found = savedProjects.find((p) => p.id === val);
                        setDraft((prev) => ({
                          ...prev,
                          projectId: found?.id,
                          projectName: found?.nameAr,
                        }));
                      }}
                      options={[
                        { value: '', label: 'بدون مشروع' },
                        ...savedProjects.map((p) => ({
                          value: p.id,
                          label: p.nameAr,
                        })),
                      ]}
                    />
                  </div>
                  <label className="font-bold text-slate-600 dark:text-slate-300">
                    الموقع (طابق / غرفة / بنل)
                    <input
                      type="text"
                      value={draft.location}
                      onChange={(e) => setDraft((prev) => ({ ...prev, location: e.target.value }))}
                      placeholder="مثلاً: الطابق الثاني - بنل المطبخ"
                      className="w-full mt-1 px-2.5 py-2 rounded-xl bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] text-slate-900 dark:text-white font-bold"
                    />
                  </label>
                </div>

                <label className="block font-bold text-slate-600 dark:text-slate-300">
                  وسوم حرة (مثال: #إيرث #سبلت)
                  <input
                    type="text"
                    value={draft.tagsText}
                    onChange={(e) => setDraft((prev) => ({ ...prev, tagsText: e.target.value }))}
                    placeholder="#إيرث #سبلت #بنل"
                    className="w-full mt-1 px-2.5 py-2 rounded-xl bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] text-blue-700 dark:text-blue-300 font-bold"
                  />
                </label>

                <label className="block font-bold text-slate-600 dark:text-slate-300">
                  <span className="flex items-center gap-1">
                    <Bell className="w-3.5 h-3.5 text-amber-500" />
                    تذكير اختياري بوقت محدد
                  </span>
                  <input
                    type="datetime-local"
                    value={draft.reminderAt ?? ''}
                    onChange={(e) => setDraft((prev) => ({ ...prev, reminderAt: e.target.value || undefined }))}
                    className="w-full mt-1 px-2.5 py-2 rounded-xl bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] text-slate-900 dark:text-white font-mono-tech font-bold"
                  />
                </label>
              </div>
            )}
          </div>

          {/* Footer CTA */}
          <div className="flex items-center gap-2 p-3 border-t border-blue-100 dark:border-[#303947]">
            <button
              type="button"
              onClick={() => handleCommit(true)}
              className="flex-1 min-h-[44px] rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-extrabold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Check className="w-4 h-4" />
              <span>{isEditing ? 'حفظ التعديل' : 'إضافة للملاحظات'}</span>
            </button>
            <button
              type="button"
              onClick={handleCloseWithAutoDraft}
              className="min-h-[44px] px-4 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-slate-700 dark:text-slate-200 text-sm font-bold cursor-pointer"
            >
              {isEditing ? 'إلغاء' : 'لاحقاً'}
            </button>
          </div>
        </div>
      </div>

      {annotatingImage && (
        <ImageAnnotatorModal
          imageDataUrl={annotatingImage}
          onSave={(updated) => {
            setDraft((prev) => ({ ...prev, imageDataUrl: updated }));
            setAnnotatingImage(null);
          }}
          onClose={() => setAnnotatingImage(null)}
        />
      )}
    </>
  );
};
