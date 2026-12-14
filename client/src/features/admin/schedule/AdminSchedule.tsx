import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarRange, Clock, ListOrdered, Save, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { ErrorState, Loading } from '../../../components/ui';
import { today } from '../../../lib/api';
import { adminApi } from '../../../lib/portal-api';
import { AdvancedCapacityModal } from '../appointments/AdvancedCapacityModal';
import { ConsoleTitle } from '../components/ConsoleTitle';
import { Notice } from '../components/Notice';
import { ScheduleEditor, type TurnLimits } from './ScheduleEditor';

export function AdminSchedule() {
  const queryClient = useQueryClient();
  const scheduleQuery = useQuery({ queryKey: ['admin', 'schedule'], queryFn: adminApi.schedule });
  const durationsQuery = useQuery({
    queryKey: ['admin', 'scheduling-durations'],
    queryFn: adminApi.schedulingDurations,
  });
  const capacityQuery = useQuery({
    queryKey: ['admin', 'capacity', 14],
    queryFn: () => adminApi.capacity(14),
  });
  const [capacityModal, setCapacityModal] = useState<null | 'weekly' | 'specific' | 'slots'>(null);

  const dailyLimit = capacityQuery.data?.dailyLimit;
  const turnsOn = Boolean(dailyLimit?.enabled);
  const turns = useMemo<TurnLimits | undefined>(() => {
    if (!dailyLimit) return undefined;
    const fallback = dailyLimit.maxPatients || 20;
    return {
      enabled: Boolean(dailyLimit.enabled),
      limitFor: (weekday) => Number(dailyLimit.weekdayLimits?.[String(weekday)]) || fallback,
    };
  }, [dailyLimit]);

  const [bufferDraft, setBufferDraft] = useState<number>(0);
  const [plannedDrafts, setPlannedDrafts] = useState<Record<string, number>>({});
  const [savingDurations, setSavingDurations] = useState(false);
  const [saveMsg, setSaveMsg] = useState('');
  const [saveErr, setSaveErr] = useState('');

  useEffect(() => {
    if (durationsQuery.data) {
      setBufferDraft(durationsQuery.data.safetyBufferMinutes);
      const map: Record<string, number> = {};
      for (const s of durationsQuery.data.services) {
        map[s.serviceId] = s.plannedDurationMinutes;
      }
      setPlannedDrafts(map);
    }
  }, [durationsQuery.data]);

  async function handleSaveDurations(e: React.FormEvent) {
    e.preventDefault();
    if (!durationsQuery.data) return;
    setSavingDurations(true);
    setSaveMsg('');
    setSaveErr('');
    try {
      await adminApi.saveSchedulingDurations({
        safetyBufferMinutes: bufferDraft,
        services: durationsQuery.data.services.map((s) => ({
          serviceId: s.serviceId,
          plannedDurationMinutes: plannedDrafts[s.serviceId] ?? s.plannedDurationMinutes,
        })),
      });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'scheduling-durations'] });
      await queryClient.invalidateQueries({ queryKey: ['availability'] });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'manual-slots'] });
      setSaveMsg(
        'تم حفظ مدد الحجز التخطيطية وهامش الأمان بنجاح. الحجوزات المؤكدة السابقة لم تتأثر.',
      );
    } catch (err) {
      setSaveErr((err as Error).message || 'تعذر حفظ إعدادات المدد.');
    } finally {
      setSavingDurations(false);
    }
  }

  return (
    <>
      <ConsoleTitle
        title="أوقات العمل والتوافر"
        description="أيام العمل والاستراحات وعدد الحالات في كل يوم. السيستم بيقسم ساعات اليوم على عدد الحالات ويطلّع الأدوار تلقائياً."
      />

      {/* One place for the day's setup: the turn system lives next to the hours it divides. */}
      {capacityQuery.data && (
        <section className="console-panel schedule-turns-card">
          <div className="schedule-turns-head">
            <span className="schedule-turns-icon" aria-hidden="true">
              <ListOrdered size={20} />
            </span>
            <div>
              <h2>{turnsOn ? 'نظام الأدوار شغّال' : 'نظام الأدوار متوقف'}</h2>
              <p>
                {turnsOn
                  ? 'كل يوم بيتقسم على عدد حالاته، وكل حالة ليها دور ووقت تقريبي. الموقع والعيادة بيحجزوا من نفس الأدوار، فمفيش تضارب.'
                  : 'دلوقتي كل حجز بيقفل مدة الخدمة كاملة (مثلاً 45 دقيقة)، فاليوم بيوسع حالات أقل بكتير. فعّلي نظام الأدوار علشان اليوم يتقسم على عدد الحالات.'}
              </p>
            </div>
          </div>
          <div className="schedule-turns-actions">
            <button type="button" className="btn" onClick={() => setCapacityModal('weekly')}>
              <CalendarRange size={16} aria-hidden="true" />
              <span>عدد حالات كل يوم</span>
            </button>
            <button
              type="button"
              className="btn outline"
              onClick={() => setCapacityModal('specific')}
            >
              <span>عدد حالات تاريخ معيّن</span>
            </button>
            <button type="button" className="btn outline" onClick={() => setCapacityModal('slots')}>
              <span>{turnsOn ? 'إعدادات نظام الأدوار' : 'تفعيل نظام الأدوار'}</span>
            </button>
          </div>
        </section>
      )}
      <AdvancedCapacityModal
        open={capacityModal !== null}
        onClose={() => setCapacityModal(null)}
        selectedAgendaDate={today()}
        initialTab={capacityModal || 'weekly'}
        onSaved={() => void queryClient.invalidateQueries({ queryKey: ['admin', 'capacity'] })}
      />
      {scheduleQuery.isPending ? (
        <Loading />
      ) : scheduleQuery.error || !scheduleQuery.data ? (
        <ErrorState message={scheduleQuery.error?.message || 'تعذر تحميل الجدول.'} />
      ) : (
        <ScheduleEditor initial={scheduleQuery.data} turns={turns} />
      )}

      {/* Duration-based settings only matter when the turn system is off. */}
      {durationsQuery.data && capacityQuery.data && !turnsOn && (
        <section
          className="panel"
          style={{
            marginTop: '1.5rem',
            padding: '1.25rem',
            borderRadius: '14px',
            border: '1.5px solid #e2e8f0',
            background: '#ffffff',
          }}
        >
          <div
            style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '0.4rem' }}
          >
            <Clock size={18} color="#064e3b" />
            <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 850, color: '#0f172a' }}>
              إعدادات الوقت التخطيطي لكل خدمة وهامش الأمان
            </h2>
          </div>
          <p style={{ margin: '0 0 1rem', fontSize: '0.85rem', color: '#475569' }}>
            الوقت التخطيطي يحدد المدة المحجوزة في الجدول لحساب أول ميعاد متاح تالٍ ومنع التعارض
            (مثال: 3:00 لمدة 45 د ← الموعد التالي 3:45). تغيير هذه الإعدادات لا يغيّر المواعيد
            المؤكدة مسبقاً.
          </p>

          {saveMsg && <Notice message={saveMsg} />}
          {saveErr && <Notice message={saveErr} error />}

          <form
            onSubmit={(e) => void handleSaveDurations(e)}
            style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}
          >
            <div
              style={{
                padding: '0.85rem 1rem',
                borderRadius: '10px',
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '0.75rem',
              }}
            >
              <div>
                <strong style={{ fontSize: '0.9rem', color: '#0f172a' }}>
                  هامش الأمان بين المواعيد (دقائق)
                </strong>
                <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                  يُضاف فوق الوقت التخطيطي لكل حجز جديد لتقليل التزاحم (كل 5 دقائق، 0 لإلغائه).
                </div>
              </div>
              <select
                value={bufferDraft}
                onChange={(e) => setBufferDraft(Number(e.target.value))}
                style={{
                  padding: '0.45rem 0.75rem',
                  borderRadius: '8px',
                  border: '1.5px solid #cbd5e1',
                  fontWeight: 700,
                }}
              >
                {[0, 5, 10, 15, 20, 25, 30].map((m) => (
                  <option key={m} value={m}>
                    {m === 0 ? 'بدون هامش أمان (0 د)' : `${m} دقائق`}
                  </option>
                ))}
              </select>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                gap: '0.75rem',
              }}
            >
              {durationsQuery.data.services.map((s) => {
                const draftVal = plannedDrafts[s.serviceId] ?? s.plannedDurationMinutes;
                return (
                  <div
                    key={s.serviceId}
                    style={{
                      border: '1px solid #e2e8f0',
                      borderRadius: '10px',
                      padding: '0.85rem',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.5rem',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '6px',
                      }}
                    >
                      <strong style={{ fontSize: '0.88rem', color: '#0f172a' }}>{s.title}</strong>
                      {s.isInitialDefault && (
                        <span
                          style={{
                            fontSize: '10.5px',
                            background: '#fffbeb',
                            color: '#92400e',
                            border: '1px solid #fde68a',
                            padding: '1px 6px',
                            borderRadius: '5px',
                            fontWeight: 700,
                          }}
                        >
                          قيمة ابتدائية
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: '#475569' }}>
                      {s.completedSamplesCount > 0 && s.avgActualDurationMinutes !== null ? (
                        <>
                          متوسط الكشف الفعلي:{' '}
                          <strong style={{ color: '#065f46' }}>
                            {s.avgActualDurationMinutes} دقيقة
                          </strong>{' '}
                          (مبني على {s.completedSamplesCount} زيارة مكتملة)
                        </>
                      ) : (
                        <span>
                          البيانات الفعلية غير كافية بعد — يُستخدم الوقت الابتدائي (
                          {s.displayDuration} د).
                        </span>
                      )}
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        flexWrap: 'wrap',
                      }}
                    >
                      <label style={{ fontSize: '0.8rem', fontWeight: 700, color: '#334155' }}>
                        الوقت التخطيطي المحجوز (د):
                      </label>
                      <input
                        type="number"
                        min={5}
                        max={180}
                        step={5}
                        value={draftVal}
                        onChange={(e) =>
                          setPlannedDrafts((prev) => ({
                            ...prev,
                            [s.serviceId]: Math.max(5, Math.min(180, Number(e.target.value) || 5)),
                          }))
                        }
                        style={{
                          width: '78px',
                          padding: '0.35rem 0.5rem',
                          borderRadius: '7px',
                          border: '1.5px solid #cbd5e1',
                          fontWeight: 800,
                          textAlign: 'center',
                        }}
                      />
                      {s.suggestedPlannedMinutes && s.suggestedPlannedMinutes !== draftVal && (
                        <button
                          type="button"
                          onClick={() =>
                            setPlannedDrafts((prev) => ({
                              ...prev,
                              [s.serviceId]: s.suggestedPlannedMinutes!,
                            }))
                          }
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            fontSize: '11px',
                            padding: '3px 8px',
                            borderRadius: '6px',
                            background: '#ecfdf5',
                            color: '#065f46',
                            border: '1px solid #a7f3d0',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          <Sparkles size={11} /> اعتماد التقدير ({s.suggestedPlannedMinutes} د)
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="submit"
                disabled={savingDurations}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '0.55rem 1.2rem',
                  borderRadius: '10px',
                  background: '#064e3b',
                  color: '#ffffff',
                  border: 0,
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                <Save size={15} />
                <span>{savingDurations ? 'جاري الحفظ...' : 'حفظ إعدادات المدد وهامش الأمان'}</span>
              </button>
            </div>
          </form>
        </section>
      )}
    </>
  );
}
