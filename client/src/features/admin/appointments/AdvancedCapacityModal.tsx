import { TURN_ARRIVE_EARLY_MINUTES, turnPaceMinutes } from '@future/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CalendarDays,
  CalendarRange,
  Check,
  CheckCircle2,
  Clock,
  Minus,
  Plus,
  RotateCcw,
  Sparkles,
  Zap,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { DatePicker } from '../../../components/forms/DatePicker';
import { Loading, Modal } from '../../../components/ui';
import { dateLabel, shortDateLabel, today } from '../../../lib/api';
import { adminApi } from '../../../lib/portal-api';

const WEEKDAYS = [
  { id: 6, name: 'السبت', short: 'سبت' },
  { id: 7, name: 'الأحد', short: 'أحد' },
  { id: 1, name: 'الاثنين', short: 'اثنين' },
  { id: 2, name: 'الثلاثاء', short: 'ثلاثاء' },
  { id: 3, name: 'الأربعاء', short: 'أربعاء' },
  { id: 4, name: 'الخميس', short: 'خميس' },
  { id: 5, name: 'الجمعة', short: 'جمعة', isWeekend: true },
] as const;

const COMMON_PRESETS = [10, 15, 20, 25, 30, 35, 45] as const;
/** Below this many minutes per turn the day is very likely to overrun. */
const TIGHT_PACE_MINUTES = 12;

export function AdvancedCapacityModal({
  open,
  onClose,
  selectedAgendaDate,
  initialTab,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  selectedAgendaDate: string;
  initialTab?: 'weekly' | 'specific' | 'slots';
  onSaved?: () => void;
}) {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'weekly' | 'specific' | 'slots'>(initialTab || 'weekly');

  useEffect(() => {
    if (open && initialTab) {
      setTab(initialTab);
    }
  }, [open, initialTab]);

  const capacityQuery = useQuery({
    queryKey: ['admin', 'capacity', 14],
    queryFn: () => adminApi.capacity(14),
    enabled: open,
  });

  const dailyLimit = capacityQuery.data?.dailyLimit;
  const defaultLimit = dailyLimit?.maxPatients || 20;

  // Local state drafts for weekly limits
  const [weeklyDraft, setWeeklyDraft] = useState<Record<string, number>>({});
  const [targetDate, setTargetDate] = useState<string>(selectedAgendaDate || today());
  const [targetLimit, setTargetLimit] = useState<number>(defaultLimit);
  const [turnsEnabled, setTurnsEnabled] = useState<boolean>(true);
  const [saving, setSaving] = useState(false);

  const clinicHours = capacityQuery.data?.clinicHours;
  /** Minutes between turns for a weekday at a given limit; null when the day is closed. */
  const paceFor = (weekday: number, limit: number) => {
    const hours = clinicHours?.find((h) => h.weekday === weekday);
    if (!hours?.open) return null;
    const pace = turnPaceMinutes(hours, limit);
    return pace ? Math.round(pace) : null;
  };
  const paceHint = (weekday: number, limit: number) => {
    const pace = paceFor(weekday, limit);
    if (pace === null) return null;
    const tight = pace < TIGHT_PACE_MINUTES;
    return (
      <span
        style={{
          display: 'block',
          marginTop: 4,
          fontSize: '12px',
          fontWeight: 700,
          color: tight ? '#b45309' : '#475569',
        }}
      >
        {tight ? '⚠️ ' : ''}دور كل {pace} دقيقة تقريبًا
        {tight ? ' — اليوم غالبًا هيطوّل عن مواعيد العمل' : ''}
      </span>
    );
  };

  useEffect(() => {
    if (dailyLimit) {
      const wLimits: Record<string, number> = {};
      WEEKDAYS.forEach((w) => {
        wLimits[String(w.id)] = dailyLimit.weekdayLimits?.[String(w.id)] ?? defaultLimit;
      });
      setWeeklyDraft(wLimits);
      setTurnsEnabled(dailyLimit.enabled ?? true);

      // Target date draft
      const currentOverride = dailyLimit.dateOverrides?.[targetDate];
      const targetDayJs = new Date(targetDate + 'T12:00:00Z').getUTCDay();
      const targetDayLuxon = targetDayJs === 0 ? 7 : targetDayJs;
      const targetWeekdayVal = dailyLimit.weekdayLimits?.[String(targetDayLuxon)];

      setTargetLimit(currentOverride ?? targetWeekdayVal ?? defaultLimit);
    }
  }, [dailyLimit, defaultLimit, targetDate]);

  useEffect(() => {
    if (selectedAgendaDate) {
      setTargetDate(selectedAgendaDate);
    }
  }, [selectedAgendaDate]);

  const handleWeekdayChange = (weekdayId: number, val: number) => {
    const clamped = Math.max(1, Math.min(100, val));
    setWeeklyDraft((prev) => ({
      ...prev,
      [String(weekdayId)]: clamped,
    }));
  };

  const handleApplyAllWeekdays = (val: number) => {
    const wLimits: Record<string, number> = {};
    WEEKDAYS.forEach((w) => {
      wLimits[String(w.id)] = val;
    });
    setWeeklyDraft(wLimits);
  };

  const saveCapacityAndClose = async (patch: {
    weekdayLimits?: Record<string, number>;
    dateOverrides?: Record<string, number>;
    enabled?: boolean;
  }) => {
    if (!dailyLimit) return;
    setSaving(true);
    try {
      await adminApi.saveCapacity({
        enabled: patch.enabled ?? dailyLimit.enabled ?? true,
        showToPatients: dailyLimit.showToPatients ?? true,
        maxPatients: dailyLimit.maxPatients || 20,
        weekdayLimits: patch.weekdayLimits ?? dailyLimit.weekdayLimits ?? {},
        dateOverrides: patch.dateOverrides ?? dailyLimit.dateOverrides ?? {},
        closedMessage: dailyLimit.closedMessage,
      });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'capacity'] });
      await queryClient.invalidateQueries({ queryKey: ['availability'] });
      onSaved?.();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleSaveWeekly = () => saveCapacityAndClose({ weekdayLimits: weeklyDraft });

  const handleSaveTurns = () => saveCapacityAndClose({ enabled: turnsEnabled });

  const handleSaveSpecificDate = () => {
    if (!dailyLimit || !targetDate) return;
    const currentOverrides = { ...(dailyLimit.dateOverrides || {}) };
    currentOverrides[targetDate] = targetLimit;
    return saveCapacityAndClose({ dateOverrides: currentOverrides });
  };

  const handleResetSpecificDate = () => {
    if (!dailyLimit || !targetDate) return;
    const currentOverrides = { ...(dailyLimit.dateOverrides || {}) };
    delete currentOverrides[targetDate];
    return saveCapacityAndClose({ dateOverrides: currentOverrides });
  };

  const isTargetDateOverridden = Boolean(dailyLimit?.dateOverrides?.[targetDate]);
  const weeklyTotal = Object.values(weeklyDraft).reduce((sum, v) => sum + v, 0);
  const dailyAverage = Math.round(weeklyTotal / 7);

  // Baseline limit for target date from weekly draft
  const targetDayJs = new Date(targetDate + 'T12:00:00Z').getUTCDay();
  const targetDayLuxon = targetDayJs === 0 ? 7 : targetDayJs;
  const targetBaseLimit =
    weeklyDraft[String(targetDayLuxon)] ??
    dailyLimit?.weekdayLimits?.[String(targetDayLuxon)] ??
    defaultLimit;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="تخطيط وتعيين سعة الكشوفات (الجدول الأسبوعي واليومي)"
      className="advanced-capacity-modal-dialog"
    >
      <div className="acm-dialog-shell">
        {/* Scrollable Main Body */}
        <div className="acm-dialog-scrollable">
          {/* Modern Segmented Navigation Tabs */}
          <div className="capacity-modal-tabs" role="tablist">
            <button
              type="button"
              className={`capacity-tab-btn ${tab === 'weekly' ? 'is-active' : ''}`}
              onClick={() => setTab('weekly')}
              role="tab"
              aria-selected={tab === 'weekly'}
            >
              <CalendarRange size={17} />
              <span>الخطة الأسبوعية التلقائية (أيام الأسبوع)</span>
            </button>
            <button
              type="button"
              className={`capacity-tab-btn ${tab === 'specific' ? 'is-active' : ''}`}
              onClick={() => setTab('specific')}
              role="tab"
              aria-selected={tab === 'specific'}
            >
              <Clock size={17} />
              <span>سعة تاريخ استثنائي ({shortDateLabel(targetDate)})</span>
            </button>
            <button
              type="button"
              className={`capacity-tab-btn ${tab === 'slots' ? 'is-active' : ''}`}
              onClick={() => setTab('slots')}
              role="tab"
              aria-selected={tab === 'slots'}
            >
              <span>نظام الأدوار</span>
            </button>
          </div>

          {capacityQuery.isPending ? (
            <Loading />
          ) : tab === 'weekly' ? (
            <>
              {/* Executive Summary & Bulk Toolbar */}
              <div className="weekly-summary-toolbar">
                <div className="weekly-summary-left">
                  <div className="wst-badges-row">
                    <span className="wst-kpi-badge">
                      <CheckCircle2 size={15} />
                      إجمالي السعة الأسبوعية: <strong>{weeklyTotal} حالة</strong>
                    </span>
                    <span className="wst-avg-badge">
                      معدل: <strong>{dailyAverage} كشف / يوم</strong>
                    </span>
                  </div>
                  <p className="wst-desc">
                    حددي سعة كل يوم في الأسبوع مقدماً؛ تُطبّق تلقائياً كل أسبوع للتحكم في الحجوزات
                    المتاحة للمراجعين.
                  </p>
                </div>

                <div className="weekly-bulk-wrap">
                  <span className="weekly-bulk-label">
                    <Zap size={14} />
                    تطبيق موحد وسريع لكل الأيام:
                  </span>
                  <div className="weekly-bulk-chips">
                    {[15, 20, 25, 30, 35, 45].map((num) => (
                      <button
                        key={num}
                        type="button"
                        className="weekly-bulk-btn"
                        onClick={() => handleApplyAllWeekdays(num)}
                        title={`تعيين ${num} حالة لكل أيام الأسبوع`}
                      >
                        <span className="bulk-num">{num}</span>
                        <span className="bulk-unit"> حالة</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* 7 Weekday Cards List */}
              <div className="weekly-capacity-container">
                {WEEKDAYS.map((w) => {
                  const currentVal = weeklyDraft[String(w.id)] ?? defaultLimit;
                  return (
                    <div
                      key={w.id}
                      className={`weekly-day-card ${'isWeekend' in w && w.isWeekend ? 'is-weekend' : ''}`}
                    >
                      {/* Row 1: Day Name Tag & Prominent Capacity Status */}
                      <div className="weekly-day-header-row">
                        <div className="weekly-day-title-wrap">
                          <span className="weekly-day-name-tag">{w.name}</span>
                          {'isWeekend' in w && w.isWeekend && (
                            <span className="weekly-weekend-tag">عطلة</span>
                          )}
                        </div>
                        <div className="weekly-day-status-badge">
                          <span className="status-label">السعة:</span>
                          <strong className="status-number">{currentVal}</strong>
                          <span className="status-unit">كشف متاح</span>
                        </div>
                      </div>
                      {turnsEnabled && paceHint(w.id, currentVal)}

                      {/* Row 2: Tactile Stepper Row */}
                      <div className="weekly-stepper-row">
                        <span className="weekly-stepper-label">تعديل السعة:</span>
                        <div className="weekly-stepper-wrap">
                          <button
                            type="button"
                            className="weekly-step-btn is-minus"
                            onClick={() => handleWeekdayChange(w.id, Math.max(1, currentVal - 1))}
                            aria-label={`إنقاص سعة يوم ${w.name}`}
                          >
                            <Minus size={15} />
                          </button>

                          <div className="weekly-step-input-wrap">
                            <input
                              type="number"
                              min={1}
                              max={100}
                              value={currentVal}
                              onChange={(e) =>
                                handleWeekdayChange(w.id, Math.max(1, Number(e.target.value) || 1))
                              }
                              className="weekly-step-input"
                              dir="ltr"
                            />
                            <span className="weekly-step-unit mr-1.5">حالة</span>
                          </div>

                          <button
                            type="button"
                            className="weekly-step-btn is-plus"
                            onClick={() => handleWeekdayChange(w.id, Math.min(100, currentVal + 1))}
                            aria-label={`زيادة سعة يوم ${w.name}`}
                          >
                            <Plus size={15} />
                          </button>
                        </div>
                      </div>

                      {/* Row 3: Quick Preset Chips */}
                      <div className="weekly-quick-chips-row">
                        <span className="weekly-chips-kicker">سريعة:</span>
                        <div className="weekly-chips-grid">
                          {COMMON_PRESETS.map((val) => (
                            <button
                              key={val}
                              type="button"
                              className={`weekly-chip-btn ${currentVal === val ? 'is-active' : ''}`}
                              onClick={() => handleWeekdayChange(w.id, val)}
                            >
                              {val}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : tab === 'specific' ? (
            /* Specific Date Override View */
            <div className="specific-date-capacity-box">
              {/* Date Selection Row using Project Luxury Arabic DatePicker */}
              <div className="specific-date-header-card">
                <div className="specific-date-col">
                  <span className="specific-date-kicker">تاريخ الكشف الاستثنائي:</span>
                  <strong className="specific-date-display">
                    {dateLabel(targetDate, {
                      weekday: 'long',
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    })}
                  </strong>
                  <span className="specific-date-baseline">
                    السعة المعتمدة في الخطة الأسبوعية لهذا اليوم:{' '}
                    <strong>{targetBaseLimit} حالة</strong>
                  </span>
                </div>

                <div className="specific-datepicker-container">
                  <span className="specific-picker-label">تغيير اليوم من التقويم:</span>
                  <DatePicker
                    value={targetDate}
                    onChange={(newDate) => {
                      if (newDate) setTargetDate(newDate);
                    }}
                  />
                </div>
              </div>

              {/* Status Alert Badge */}
              <div
                className={`specific-status-banner ${
                  isTargetDateOverridden ? 'is-custom' : 'is-default'
                }`}
              >
                {isTargetDateOverridden ? (
                  <>
                    <CheckCircle2 size={18} />
                    <span>
                      يوجد سعة استثنائية مخصصة لهذا اليوم: <strong>{targetLimit} حالة</strong>{' '}
                      (تتجاوز خطة الأسبوع).
                    </span>
                  </>
                ) : (
                  <>
                    <CalendarDays size={18} />
                    <span>
                      هذا التاريخ يتبع تلقائياً سعة خطة الأسبوع (
                      <strong>{targetBaseLimit} حالة</strong>). يمكنك تحديد سعة استثنائية له
                      بالأسفل.
                    </span>
                  </>
                )}
              </div>

              {/* Capacity Stepper & Presets */}
              <div className="specific-controls-box">
                <span className="specific-controls-label">
                  حددي سعة الكشف المطلوبة لهذا اليوم بالتحديد:
                </span>

                {turnsEnabled && paceHint(targetDayLuxon, targetLimit)}
                <div className="specific-stepper-cluster">
                  <div className="specific-stepper-row">
                    <button
                      type="button"
                      className="specific-step-btn"
                      onClick={() => setTargetLimit((prev) => Math.max(1, prev - 1))}
                      aria-label="إنقاص"
                    >
                      <Minus size={18} />
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={targetLimit}
                      onChange={(e) =>
                        setTargetLimit(Math.max(1, Math.min(100, Number(e.target.value) || 1)))
                      }
                      className="specific-step-input"
                      dir="ltr"
                    />
                    <button
                      type="button"
                      className="specific-step-btn"
                      onClick={() => setTargetLimit((prev) => Math.min(100, prev + 1))}
                      aria-label="زيادة"
                    >
                      <Plus size={18} />
                    </button>
                    <span className="specific-stepper-unit">حالة كشف</span>
                  </div>

                  {/* Preset Pills */}
                  <div className="specific-preset-pills">
                    {[10, 15, 20, 25, 30, 35, 45].map((num) => (
                      <button
                        key={num}
                        type="button"
                        className={`specific-pill-btn ${targetLimit === num ? 'is-active' : ''}`}
                        onClick={() => setTargetLimit(num)}
                      >
                        <span className="pill-num">{num}</span>
                        <span className="pill-unit"> حالة</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="specific-date-capacity-box">
              <div className="specific-status-banner is-default">
                <Sparkles size={18} />
                <span>
                  السيستم بيقسم ساعات شغل اليوم على عدد حالات اليوم، وكل حالة بتاخد دور له وقت
                  تقريبي (مثلًا 24 حالة من 1 لـ 9 = دور كل 20 دقيقة). الموقع والعيادة بيحجزوا من نفس
                  الأدوار، فمستحيل اتنين ياخدوا نفس الدور. المريض بيشوف رقم دوره ووقته التقريبي،
                  وبيتطلب منه يحضر قبلها بـ {TURN_ARRIVE_EARLY_MINUTES} دقيقة.
                </span>
              </div>

              <div className="specific-controls-box">
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={turnsEnabled}
                    onChange={(e) => setTurnsEnabled(e.target.checked)}
                  />
                  <span>تفعيل نظام الأدوار (عدد حالات اليوم يحدد الأدوار)</span>
                </label>
                {!turnsEnabled && (
                  <p
                    style={{
                      margin: '10px 0 0',
                      fontSize: '12.5px',
                      color: '#b45309',
                      fontWeight: 700,
                    }}
                  >
                    بدون نظام الأدوار، كل حجز بيقفل مدة الخدمة كاملة (45 أو 30 دقيقة)، فاليوم بيوسع
                    حالات أقل بكتير.
                  </p>
                )}
              </div>

              {turnsEnabled && (
                <div className="specific-controls-box">
                  <span className="specific-controls-label">الأدوار في كل يوم حسب عدد حالاته:</span>
                  <div style={{ display: 'grid', gap: '6px', marginTop: '8px' }}>
                    {WEEKDAYS.map((w) => {
                      const limit = weeklyDraft[String(w.id)] ?? defaultLimit;
                      const pace = paceFor(w.id, limit);
                      return (
                        <div
                          key={w.id}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            gap: '8px',
                            fontSize: '13px',
                          }}
                        >
                          <strong>{w.name}</strong>
                          <span
                            style={{
                              color:
                                pace !== null && pace < TIGHT_PACE_MINUTES ? '#b45309' : '#334155',
                              fontWeight: 700,
                            }}
                          >
                            {pace === null ? 'عطلة' : `${limit} حالة · دور كل ${pace} دقيقة`}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  <p
                    style={{
                      margin: '10px 0 0',
                      fontSize: '12.5px',
                      color: '#475569',
                      fontWeight: 600,
                    }}
                  >
                    لو غيّرتي عدد حالات يوم بعد ما الحجز اتفتح، المحجوزين بيفضلوا على أوقاتهم،
                    والأدوار الجديدة بتتحط في الأماكن الفاضية بس. الأفضل تحديد العدد قبل فتح الحجز.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Fixed, Opaque, Full-Height Bottom Footer Bar - Perfectly padded, no clipping */}
        <div className="acm-dialog-footer">
          {tab === 'weekly' ? (
            <>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveWeekly}
                className="acm-confirm-btn"
              >
                <Check size={18} />
                <span>{saving ? 'جاري اعتماد الخطة...' : 'اعتماد الخطة الأسبوعية الكاملة'}</span>
              </button>
              <button type="button" disabled={saving} onClick={onClose} className="acm-dismiss-btn">
                <span>إلغاء</span>
              </button>
            </>
          ) : tab === 'specific' ? (
            <>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveSpecificDate}
                className="acm-confirm-btn"
              >
                <Check size={18} />
                <span>
                  {saving
                    ? 'جاري الحفظ...'
                    : `اعتماد سعة تاريخ (${dateLabel(targetDate, { day: 'numeric', month: 'short' })})`}
                </span>
              </button>

              {isTargetDateOverridden && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleResetSpecificDate}
                  className="acm-revert-btn"
                >
                  <RotateCcw size={16} />
                  <span>إلغاء التخصيص والعودة للخطة ({targetBaseLimit} حالة)</span>
                </button>
              )}

              <button type="button" disabled={saving} onClick={onClose} className="acm-dismiss-btn">
                <span>إلغاء</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveTurns}
                className="acm-confirm-btn"
              >
                <Check size={18} />
                <span>{saving ? 'جاري الحفظ...' : 'اعتماد نظام الأدوار'}</span>
              </button>
              <button type="button" disabled={saving} onClick={onClose} className="acm-dismiss-btn">
                <span>إلغاء</span>
              </button>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}
