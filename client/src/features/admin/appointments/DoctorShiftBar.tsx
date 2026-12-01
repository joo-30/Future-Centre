import { useState, useEffect } from 'react';
import {
  Play,
  Pause,
  StopCircle,
  AlertTriangle,
  Zap,
  CheckCircle2,
  PhoneCall,
  Coffee,
  HelpCircle,
  ChevronDown,
} from 'lucide-react';
import type {
  ClinicOperationalStatus,
  DoctorPauseReason,
  DoctorShiftPublic,
} from '@future/shared';
import { pauseReasonLabels } from '@future/shared';

interface DoctorShiftBarProps {
  shift?: DoctorShiftPublic;
  drift?: ClinicOperationalStatus;
  isToday: boolean;
  onStartShift: () => Promise<void>;
  onEndShift: () => Promise<void>;
  onOpenPauseModal: () => void;
  onResumeShift: () => Promise<void>;
  isBusy: boolean;
  /** Earliest booked time today ("HH:MM"), used to show how late the doctor is. */
  firstBookedTime?: string;
}

/** Minute of day in Cairo for an instant. */
function cairoMinute(ms: number) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Cairo',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date(ms));
  const h = Number(parts.find((p) => p.type === 'hour')?.value || 0) % 24;
  const m = Number(parts.find((p) => p.type === 'minute')?.value || 0);
  return h * 60 + m;
}

function clockLabel(minute: number) {
  const h = Math.floor(minute / 60);
  const m = minute % 60;
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'ص' : 'م'}`;
}

export function DoctorShiftBar({
  shift,
  drift,
  isToday,
  onStartShift,
  onEndShift,
  onOpenPauseModal,
  onResumeShift,
  isBusy,
  firstBookedTime,
}: DoctorShiftBarProps) {
  const [showDriftBreakdown, setShowDriftBreakdown] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());

  // Tick while paused (pause timer) and while waiting for the doctor (lateness counter).
  const waitingForDoctor = !shift?.startedAt;
  useEffect(() => {
    if (!shift?.isPaused && !waitingForDoctor) return;
    const interval = setInterval(() => setNowMs(Date.now()), 15000);
    return () => clearInterval(interval);
  }, [shift?.isPaused, waitingForDoctor]);

  if (!isToday) return null;

  const isStarted = Boolean(shift?.startedAt);
  const isEnded = Boolean(shift?.endedAt);
  const isPaused = Boolean(shift?.isPaused);

  const firstMinute = firstBookedTime
    ? Number(firstBookedTime.split(':')[0]) * 60 + Number(firstBookedTime.split(':')[1] || 0)
    : null;
  // Before arrival: how late she is now. After arrival: how late she arrived.
  const lateNow = !isStarted && firstMinute !== null ? cairoMinute(nowMs) - firstMinute : 0;
  const arrivedMinute = shift?.startedAt ? cairoMinute(new Date(shift.startedAt).getTime()) : null;
  const lateAtArrival =
    arrivedMinute !== null && firstMinute !== null ? arrivedMinute - firstMinute : 0;

  let activePauseMinutes = 0;
  if (isPaused && shift?.currentPauseStartedAt) {
    activePauseMinutes = Math.max(
      1,
      Math.floor((nowMs - new Date(shift.currentPauseStartedAt).getTime()) / 60000),
    );
  }

  const pauseIcon = (reason?: DoctorPauseReason | null) => {
    switch (reason) {
      case 'phone_call':
        return <PhoneCall size={14} className="text-amber-600" />;
      case 'emergency':
        return <AlertTriangle size={14} className="text-rose-600" />;
      case 'break':
        return <Coffee size={14} className="text-emerald-700" />;
      default:
        return <HelpCircle size={14} className="text-slate-600" />;
    }
  };

  return (
    <div className="doctor-shift-control-bar bg-white border border-slate-200/90 rounded-2xl p-3.5 mb-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Left Side: Doctor Status & Pause State */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl font-medium text-xs sm:text-sm border transition-colors bg-slate-50 border-slate-200 text-slate-800">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                isPaused
                  ? 'bg-amber-500 animate-pulse'
                  : isEnded
                  ? 'bg-slate-400'
                  : isStarted
                  ? 'bg-emerald-500 animate-pulse'
                  : 'bg-slate-300'
              }`}
            />
            <span className="font-semibold text-slate-800">
              عمل الدكتورة:
            </span>
            <span>
              {isPaused
                ? `متوقفة مؤقتاً (${pauseReasonLabels[shift?.currentPauseReason || 'break']})`
                : isEnded
                ? 'انتهى عمل اليوم'
                : isStarted
                ? 'تعمل حالياً بالعيادة'
                : 'لسه موصلتش'}
            </span>
          </div>

          {!isStarted && lateNow > 0 && firstMinute !== null && (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium">
              <AlertTriangle size={14} className="text-amber-600" />
              <span>
                أول ميعاد {clockLabel(firstMinute)} · متأخرة {lateNow} دقيقة. أوقات الدخول المتوقعة
                هتتحسب أول ما تدوسي «الدكتورة وصلت».
              </span>
            </div>
          )}

          {isStarted && arrivedMinute !== null && lateAtArrival >= 5 && (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 text-xs font-medium">
              <span>
                وصلت {clockLabel(arrivedMinute)} · بعد أول ميعاد بـ {lateAtArrival} دقيقة
              </span>
            </div>
          )}

          {isPaused && (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium animate-fadeIn">
              {pauseIcon(shift?.currentPauseReason)}
              <span>منذ {activePauseMinutes} دقيقة</span>
              {shift?.currentPauseNotes && (
                <span className="text-amber-600 font-normal">
                  • {shift.currentPauseNotes}
                </span>
              )}
            </div>
          )}

          {/* Pauses count badge */}
          {shift && (shift.pauses.length > 0 || shift.totalPausedMinutes > 0) && (
            <div className="text-xs text-slate-500 font-medium px-2 py-1 bg-slate-100 rounded-lg">
              إجمالي التوقفات: {shift.totalPausedMinutes} دقيقة ({shift.pauses.length} فترات)
            </div>
          )}
        </div>

        {/* Center: Live Schedule Drift Engine Badge */}
        {drift && drift.status !== 'not_started' && (
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowDriftBreakdown(!showDriftBreakdown)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold border transition-all ${
                drift.status === 'delayed'
                  ? 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100'
                  : drift.status === 'ahead'
                  ? 'bg-blue-50 text-blue-900 border-blue-300 hover:bg-blue-100'
                  : 'bg-emerald-50 text-emerald-900 border-emerald-300 hover:bg-emerald-100'
              }`}
              title="انقري لعرض تحليل أسباب الانحراف الزمني"
            >
              {drift.status === 'delayed' ? (
                <AlertTriangle size={15} className="text-amber-600" />
              ) : drift.status === 'ahead' ? (
                <Zap size={15} className="text-blue-600" />
              ) : (
                <CheckCircle2 size={15} className="text-emerald-600" />
              )}
              <span>{drift.label}</span>
              <ChevronDown size={13} className={`transition-transform ${showDriftBreakdown ? 'rotate-180' : ''}`} />
            </button>

            {showDriftBreakdown && (
              <div className="absolute left-0 mt-2 w-72 bg-white border border-slate-200 rounded-xl shadow-xl p-3 z-30 text-xs text-slate-700 space-y-2">
                <div className="font-bold border-b pb-1.5 text-slate-900 flex justify-between">
                  <span>محرك الانحراف الزمني (Drift Engine)</span>
                  <span className="text-slate-500">{drift.status}</span>
                </div>
                <div className="space-y-1.5 text-[11.5px]">
                  <div className="flex justify-between">
                    <span className="text-slate-600">صافي فارق الجدول:</span>
                    <strong className={drift.signedDriftMinutes > 0 ? 'text-amber-700' : 'text-emerald-700'}>
                      {drift.signedDriftMinutes > 0 ? `+${drift.signedDriftMinutes} دقيقة` : `${drift.signedDriftMinutes} دقيقة`}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">حالة الدكتورة:</span>
                    <span>
                      {isEnded
                        ? 'انتهى عمل اليوم'
                        : isPaused
                          ? 'توقف مؤقت نشط'
                          : isStarted
                            ? 'تعمل حالياً'
                            : 'لم تبدأ بعد'}
                    </span>
                  </div>
                  {isPaused && (
                    <div className="flex justify-between text-amber-700 font-medium">
                      <span>مدة التوقف النشط:</span>
                      <span>{activePauseMinutes} دقيقة</span>
                    </div>
                  )}
                  {shift && shift.totalPausedMinutes > 0 && (
                    <div className="flex justify-between">
                      <span className="text-slate-600">مجموع التوقفات السابقة:</span>
                      <span>{shift.totalPausedMinutes} دقيقة</span>
                    </div>
                  )}
                </div>
                <div className="text-[10.5px] text-slate-400 border-t pt-1">
                  * يتم حساب الانحراف لحظياً وفق سرعة الكشوفات الفعلية وتأخير الحضور والتوقفات.
                </div>
              </div>
            )}
          </div>
        )}

        {/* Right Side: Shift Action Buttons */}
        <div className="flex items-center gap-2">
          {!isStarted ? (
            <button
              type="button"
              disabled={isBusy}
              onClick={onStartShift}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-medium text-xs sm:text-sm shadow-sm transition-all"
            >
              <Play size={14} />
              <span>الدكتورة وصلت</span>
            </button>
          ) : isEnded ? (
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold text-xs sm:text-sm">
                <CheckCircle2 size={14} />
                <span>تم إنهاء عمل اليوم</span>
              </span>
              <button
                type="button"
                disabled={isBusy}
                onClick={onStartShift}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-600 font-medium text-xs transition-all"
                title="إعادة فتح العمل اليوم في حال الرغبة باستقبال كشوفات إضافية"
              >
                <Play size={12} />
                <span>إعادة فتح اليوم</span>
              </button>
            </div>
          ) : isPaused ? (
            <button
              type="button"
              disabled={isBusy}
              onClick={onResumeShift}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-medium text-xs sm:text-sm shadow-sm transition-all animate-pulse"
            >
              <Play size={14} />
              <span>استئناف العمل</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={isBusy}
                onClick={onOpenPauseModal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 font-medium text-xs sm:text-sm transition-all"
                title="تسجيل توقف مؤقت (مكالمة، ظرف طارئ، استراحة)"
              >
                <Pause size={14} />
                <span>توقف مؤقت</span>
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={onEndShift}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium text-xs transition-all"
                title="تسجيل انتهاء وردية وعمل اليوم"
              >
                <StopCircle size={14} />
                <span>إنهاء اليوم</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
