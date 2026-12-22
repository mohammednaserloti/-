import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Check, RefreshCw, X } from 'lucide-react';

interface CapturedShot {
  id: string;
  file: File;
  url: string;
}

interface MultiShotCameraModalProps {
  customerName: string;
  onSavePhotos: (files: File[]) => void;
  onFallbackNativeCamera: () => void;
  onClose: () => void;
}

export const MultiShotCameraModal: React.FC<MultiShotCameraModalProps> = ({
  customerName,
  onSavePhotos,
  onFallbackNativeCamera,
  onClose,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const shotsRef = useRef<CapturedShot[]>([]);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [shots, setShots] = useState<CapturedShot[]>([]);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [flash, setFlash] = useState(false);
  const [saving, setSaving] = useState(false);

  const stopStream = useCallback(() => {
    const s = streamRef.current;
    if (s) {
      s.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    setReady(false);
    setCameraError(null);
    stopStream();

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('الكاميرا السريعة غير مدعومة بهذا الجهاز، استخدم كاميرا الهاتف بالأسفل.');
      return;
    }

    navigator.mediaDevices
      .getUserMedia({
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => undefined);
        }
        setReady(true);
      })
      .catch((err) => {
        if (cancelled) return;
        const msg =
          err instanceof DOMException && err.name === 'NotAllowedError'
            ? 'لم يتم السماح بالوصول للكاميرا. فعّل الإذن أو استخدم كاميرا الهاتف بالأسفل.'
            : 'تعذر فتح الكاميرا المباشرة. استخدم كاميرا الهاتف بالأسفل.';
        setCameraError(msg);
      });

    return () => {
      cancelled = true;
      stopStream();
    };
  }, [facingMode, stopStream]);

  useEffect(() => {
    shotsRef.current = shots;
  }, [shots]);

  useEffect(() => {
    return () => {
      shotsRef.current.forEach((shot) => URL.revokeObjectURL(shot.url));
    };
  }, []);

  const handleSnap = () => {
    const video = videoRef.current;
    if (!video || !ready || video.videoWidth <= 0 || video.videoHeight <= 0) return;

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    setFlash(true);
    window.setTimeout(() => setFlash(false), 120);
    try {
      navigator.vibrate?.(20);
    } catch {
      // ignore
    }

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const id = `shot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const file = new File([blob], `${id}.jpg`, { type: 'image/jpeg' });
        const url = URL.createObjectURL(blob);
        setShots((prev) => [...prev, { id, file, url }]);
      },
      'image/jpeg',
      0.88
    );
  };

  const handleRemoveShot = (id: string) => {
    setShots((prev) => {
      const target = prev.find((s) => s.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((s) => s.id !== id);
    });
  };

  const handleConfirmSave = () => {
    if (shots.length === 0 || saving) return;
    setSaving(true);
    const files = shots.map((s) => s.file);
    stopStream();
    onSavePhotos(files);
  };

  return (
    <div className="fixed inset-0 z-[130] bg-black flex flex-col text-white">
      {/* Top Bar */}
      <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-3 bg-slate-950/90 border-b border-white/10">
        <div className="min-w-0">
          <div className="text-sm font-extrabold truncate">تصوير سريع — {customerName}</div>
          <div className="text-[11px] text-slate-300">
            {shots.length > 0
              ? `تم التقاط ${shots.length} ${shots.length === 1 ? 'صورة' : 'صور'} — استمر بالتصوير أو اضغط حفظ الكل`
              : 'اضغط زر الالتقاط لأخذ أكثر من صورة بسرعة'}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {!cameraError && (
            <button
              type="button"
              onClick={() =>
                setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))
              }
              aria-label="تبديل الكاميرا"
              title="تبديل الكاميرا"
              className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              stopStream();
              onClose();
            }}
            aria-label="إغلاق الكاميرا"
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Live Preview */}
      <div className="relative flex-1 min-h-0 bg-black flex items-center justify-center overflow-hidden">
        {cameraError ? (
          <div className="p-6 text-center space-y-4 max-w-sm">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-white/10 flex items-center justify-center text-amber-400">
              <Camera className="w-7 h-7" />
            </div>
            <p className="text-sm font-bold text-slate-200 leading-relaxed">{cameraError}</p>
            <button
              type="button"
              onClick={() => {
                stopStream();
                onFallbackNativeCamera();
              }}
              className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-extrabold cursor-pointer"
            >
              فتح كاميرا الهاتف
            </button>
          </div>
        ) : (
          <>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover"
            />
            {flash && <div className="absolute inset-0 bg-white/80 pointer-events-none" />}
            {shots.length > 0 && (
              <div className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-emerald-600/90 text-white text-xs font-mono-tech font-extrabold shadow-lg">
                {shots.length}
              </div>
            )}
          </>
        )}
      </div>

      {/* Thumbnail Strip */}
      {shots.length > 0 && (
        <div className="shrink-0 bg-slate-950/95 border-t border-white/10 px-3 py-2 flex items-center gap-2 overflow-x-auto">
          {shots.map((shot, idx) => (
            <div key={shot.id} className="relative w-14 h-14 rounded-lg overflow-hidden shrink-0 border border-white/25">
              <img src={shot.url} alt={`لقطة ${idx + 1}`} className="w-full h-full object-cover" />
              <button
                type="button"
                onClick={() => handleRemoveShot(shot.id)}
                aria-label="حذف اللقطة"
                className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-red-600/95 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Controls Bar */}
      <div className="shrink-0 bg-slate-950 px-5 py-4 flex items-center justify-between gap-3 border-t border-white/10">
        <button
          type="button"
          onClick={() => {
            stopStream();
            onFallbackNativeCamera();
          }}
          className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-[11px] font-bold text-slate-200 cursor-pointer shrink-0"
        >
          كاميرا الجهاز
        </button>

        <button
          type="button"
          disabled={!ready || Boolean(cameraError)}
          onClick={handleSnap}
          aria-label="التقاط صورة"
          className="w-16 h-16 rounded-full border-4 border-white bg-white/20 active:scale-90 disabled:opacity-40 flex items-center justify-center cursor-pointer transition-transform shrink-0"
        >
          <span className="w-12 h-12 rounded-full bg-white" />
        </button>

        <button
          type="button"
          disabled={shots.length === 0 || saving}
          onClick={handleConfirmSave}
          className="px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-35 text-xs font-extrabold text-white flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <Check className="w-4 h-4" />
          <span>حفظ ({shots.length})</span>
        </button>
      </div>
    </div>
  );
};
