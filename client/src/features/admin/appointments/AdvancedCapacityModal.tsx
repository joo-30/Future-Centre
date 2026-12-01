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
const SLOT_INTERVALS = [
  { val: 15, label: 'كل 15 دقيقة' },
  { val: 20, label: 'كل 20 دقيقة' },
  { val: 30, label: 'كل 30 دقيقة' },
  { val: 45, label: 'كل 45 دقيقة' },
] as const;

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
  const defaultLimit = dailyLimit?.maxPatients || 12;

  // Local state drafts for weekly limits
  const [weeklyDraft, setWeeklyDraft] = useState<Record<string, number>>({});
  const [targetDate, setTargetDate] = useState<string>(selectedAgendaDate || today());
  const [targetLimit, setTargetLimit] = useState<number>(defaultLimit);
  const [slotInterval, setSlotInterval] = useState<number>(45);
  const [slotCapacity, setSlotCapacity] = useState<number>(1);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (dailyLimit) {
      const wLimits: Record<string, number> = {};
      WEEKDAYS.forEach((w) => {
        wLimits[String(w.id)] =
          dailyLimit.weekdayLimits?.[String(w.id)] ?? defaultLimit;
      });
      setWeeklyDraft(wLimits);
      setSlotInterval(dailyLimit.slotIntervalMinutes || 45);
      setSlotCapacity(dailyLimit.slotCapacity || 1);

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
    slotCapacity?: number;
    slotIntervalMinutes?: number;
  }) => {
    if (!dailyLimit) return;
    setSaving(true);
    try {
      await adminApi.saveCapacity({
        enabled: dailyLimit.enabled ?? true,
        showToPatients: dailyLimit.showToPatients ?? true,
        maxPatients: dailyLimit.maxPatients || 12,
        weekdayLimits: patch.weekdayLimits ?? dailyLimit.weekdayLimits ?? {},
        dateOverrides: patch.dateOverrides ?? dailyLimit.dateOverrides ?? {},
        ...(patch.slotCapacity !== undefined ? { slotCapacity: patch.slotCapacity } : {}),
        ...(patch.slotIntervalMinutes !== undefined
          ? { slotIntervalMinutes: patch.slotIntervalMinutes }
          : {}),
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

  const handleSaveSlotPolicy = () =>
    saveCapacityAndClose({ slotCapacity, slotIntervalMinutes: slotInterval });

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
              <span>فواصل المواعيد بالجدول</span>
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
                      <Sparkles size={13} />
                      معدل: <strong>{dailyAverage} كشف / يوم</strong>
                    </span>
                  </div>
                  <p className="wst-desc">
                    حددي سعة كل يوم في الأسبوع مقدماً؛ تُطبّق تلقائياً كل أسبوع للتحكم في الحجوزات المتاحة للمراجعين.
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

                      {/* Row 2: Tactile Stepper Row */}
                      <div className="weekly-stepper-row">
                        <span className="weekly-stepper-label">تعديل السعة:</span>
                        <div className="weekly-stepper-wrap">
                          <button
                            type="button"
                            className="weekly-step-btn is-minus"
                            onClick={() =>
                              handleWeekdayChange(w.id, Math.max(1, currentVal - 1))
                            }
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
                                handleWeekdayChange(
                                  w.id,
                                  Math.max(1, Number(e.target.value) || 1),
                                )
                              }
                              className="weekly-step-input"
                              dir="ltr"
                            />
                            <span className="weekly-step-unit">حالة</span>
                          </div>

                          <button
                            type="button"
                            className="weekly-step-btn is-plus"
                            onClick={() =>
                              handleWeekdayChange(w.id, Math.min(100, currentVal + 1))
                            }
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
                    السعة المعتمدة في الخطة الأسبوعية لهذا اليوم: <strong>{targetBaseLimit} حالة</strong>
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
                      يوجد سعة استثنائية مخصصة لهذا اليوم: <strong>{targetLimit} حالة</strong> (تتجاوز خطة الأسبوع).
                    </span>
                  </>
                ) : (
                  <>
                    <CalendarDays size={18} />
                    <span>
                      هذا التاريخ يتبع تلقائياً سعة خطة الأسبوع (<strong>{targetBaseLimit} حالة</strong>). يمكنك تحديد سعة استثنائية له بالأسفل.
                    </span>
                  </>
                )}
              </div>

              {/* Capacity Stepper & Presets */}
              <div className="specific-controls-box">
                <span className="specific-controls-label">
                  حددي سعة الكشف المطلوبة لهذا اليوم بالتحديد:
                </span>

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
                        setTargetLimit(
                          Math.max(1, Math.min(100, Number(e.target.value) || 1)),
                        )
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
                  إعداد فاصل الفترات الأساسية في الجدول الموحد للموقع والسكرتيرة (تُحجز الخانات تلقائياً حسب المدة التخطيطية لكل خدمة + هامش الأمان، بدون أي حد يومي إجباري).
                </span>
              </div>

              <div className="specific-controls-box">
                <span className="specific-controls-label">1. الفاصل الزمني الأساسي بين المواعيد:</span>
                <div className="specific-preset-pills" style={{ justifyContent: 'flex-start' }}>
                  {SLOT_INTERVALS.map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      className={`specific-pill-btn ${slotInterval === opt.val ? 'is-active' : ''}`}
                      onClick={() => setSlotInterval(opt.val)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="specific-controls-box">
                <span className="specific-controls-label">2. عدد الحالات المسموح بها في نفس التوقيت:</span>
                <div className="specific-stepper-row">
                  <button
                    type="button"
                    className="specific-step-btn"
                    onClick={() => setSlotCapacity((prev) => Math.max(1, prev - 1))}
                    aria-label="إنقاص"
                  >
                    <Minus size={18} />
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={slotCapacity}
                    onChange={(e) => setSlotCapacity(Math.max(1, Math.min(10, Number(e.target.value) || 1)))}
                    className="specific-step-input"
                    dir="ltr"
                  />
                  <button
                    type="button"
                    className="specific-step-btn"
                    onClick={() => setSlotCapacity((prev) => Math.min(10, prev + 1))}
                    aria-label="زيادة"
                  >
                    <Plus size={18} />
                  </button>
                  <span className="specific-stepper-unit">حالة في نفس الفترة</span>
                </div>
                <p style={{ margin: '10px 0 0', fontSize: '12.5px', color: '#475569', fontWeight: 600 }}>
                  الوضع القياسي للعيادة هو حالة واحدة في نفس التوقيت (منع التداخل) مع فتح الموعد التالي مباشرة فور انتهاء المدة التخطيطية.
                </p>
              </div>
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
                <span>
                  {saving
                    ? 'جاري اعتماد الخطة...'
                    : 'اعتماد الخطة الأسبوعية الكاملة'}
                </span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={onClose}
                className="acm-dismiss-btn"
              >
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

              <button
                type="button"
                disabled={saving}
                onClick={onClose}
                className="acm-dismiss-btn"
              >
                <span>إلغاء</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveSlotPolicy}
                className="acm-confirm-btn"
              >
                <Check size={18} />
                <span>{saving ? 'جاري الحفظ...' : 'اعتماد إعدادات مرونة المواعيد'}</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={onClose}
                className="acm-dismiss-btn"
              >
                <span>إلغاء</span>
              </button>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}
