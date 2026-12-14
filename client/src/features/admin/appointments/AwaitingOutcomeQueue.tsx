import type { AdminAppointment } from '@future/shared';
import { useQueryClient } from '@tanstack/react-query';
import {
  Calendar,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Clock,
  Eye,
  Loader2,
  MessageCircle,
  UserX,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { dateLabel, relativeDateLabel, timeLabel } from '../../../lib/api';
import { adminApi } from '../../../lib/portal-api';
import { refreshAdmin } from '../lib/cache';

type Outcome = 'complete' | 'no_show';
type FilterTab = 'all' | 'today' | 'past';

const PREVIEW_COUNT = 3;

const outcomeCopy: Record<Outcome, { action: string; confirm: string; confirmBtn: string }> = {
  complete: {
    action: 'تم الحضور',
    confirm: 'تأكيد تسجيل حضور المريض؟',
    confirmBtn: 'نعم، تأكيد الحضور',
  },
  no_show: {
    action: 'لم يحضر',
    confirm: 'تأكيد تسجيل عدم الحضور (اعتذار/غياب)؟',
    confirmBtn: 'نعم، تسجيل عدم الحضور',
  },
};

function getInitial(name: string): string {
  if (!name) return 'م';
  const parts = name.trim().split(/\s+/);
  return parts[0]?.charAt(0) || 'م';
}

function getTodayCairo(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

/**
 * Confirmed visits whose time has passed without a recorded outcome.
 * Redesigned with UI/UX Pro Max standards:
 * - Crisp emerald/slate visual harmony (no outdated muddy beige box)
 * - Collapsible overview bar for zero clutter
 * - Filter tabs (All / Today / Past Days)
 * - Premium interactive cards with direct WhatsApp, patient avatar & clear feedback
 */
export function AwaitingOutcomeQueue({
  appointments,
  total,
  onOpen,
}: {
  appointments: AdminAppointment[];
  total: number;
  onOpen: (reference: string) => void;
}) {
  const client = useQueryClient();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [filterTab, setFilterTab] = useState<FilterTab>('all');
  const [expandedRows, setExpandedRows] = useState(false);
  const [confirming, setConfirming] = useState<{ reference: string; outcome: Outcome } | null>(
    null,
  );
  const [busy, setBusy] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const todayStr = useMemo(() => getTodayCairo(), []);

  // Split counts for filter tabs
  const todayAppointments = useMemo(
    () => appointments.filter((a) => a.date === todayStr),
    [appointments, todayStr],
  );
  const pastAppointments = useMemo(
    () => appointments.filter((a) => a.date < todayStr),
    [appointments, todayStr],
  );

  const filtered = useMemo(() => {
    if (filterTab === 'today') return todayAppointments;
    if (filterTab === 'past') return pastAppointments;
    return appointments;
  }, [filterTab, appointments, todayAppointments, pastAppointments]);

  if (total === 0) return null;

  const visibleList = expandedRows ? filtered : filtered.slice(0, PREVIEW_COUNT);

  async function record(reference: string, outcome: Outcome) {
    setBusy(reference);
    setErrors((e) => ({ ...e, [reference]: '' }));
    try {
      await adminApi.decision(reference, { action: outcome });
      setConfirming(null);
      refreshAdmin(client);
    } catch (e) {
      setErrors((prev) => ({ ...prev, [reference]: (e as Error).message }));
    } finally {
      setBusy('');
    }
  }

  // Collapsed Minimalist State (Non-intrusive)
  if (isCollapsed) {
    return (
      <section className="awaiting-outcome-collapsed" aria-label="مواعيد بانتظار تسجيل الحضور">
        <div className="awaiting-collapsed-inner">
          <div className="awaiting-collapsed-info">
            <span className="awaiting-collapsed-icon">
              <CalendarClock size={18} />
            </span>
            <div className="awaiting-collapsed-text">
              <strong>مواعيد بانتظار تسجيل الحضور</strong>
              <span>
                يوجد <b>{total}</b> موعداً انقضى وقته ولم يُسجل حضوره بعد.
              </span>
            </div>
          </div>
          <button
            type="button"
            className="btn-awaiting-toggle-open"
            onClick={() => setIsCollapsed(false)}
          >
            <span>عرض وتأكيد المواعيد</span>
            <ChevronDown size={15} />
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="awaiting-outcome-panel" aria-labelledby="awaiting-outcome-heading">
      {/* Top Accent Gradient Line */}
      <div className="awaiting-panel-accent-line" />

      {/* Header Tier */}
      <header className="awaiting-panel-header">
        <div className="awaiting-header-main">
          <div className="awaiting-icon-container">
            <CalendarClock size={22} />
          </div>
          <div className="awaiting-header-titles">
            <div className="awaiting-title-row">
              <h2 id="awaiting-outcome-heading">مواعيد بانتظار تسجيل الحضور</h2>
              <span className="awaiting-pulse-badge">
                <span className="awaiting-pulse-dot" />
                <span>{total} موعد حان وقتها</span>
              </span>
            </div>
            <p className="awaiting-header-desc">
              مواعيد مؤكدة انقضى وقت كشفها اليوم أو في أيام سابقة ولم يُسجل حضورها أو اعتذارها بعد.
              تسجيلك للحالة يضبط إحصائيات الدخل والتحليلات فوراً.
            </p>
          </div>
        </div>

        {/* Header Action: Collapse Button */}
        <div className="awaiting-header-tools">
          <button
            type="button"
            className="btn-awaiting-collapse"
            onClick={() => setIsCollapsed(true)}
            title="طي هذه القائمة مؤقتاً للتركيز على جدول اليوم"
          >
            <span>طي القائمة</span>
            <ChevronUp size={15} />
          </button>
        </div>
      </header>

      {/* Filter Tabs Tier */}
      <div className="awaiting-filter-tabs-bar">
        <div className="awaiting-tabs-group" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={filterTab === 'all'}
            className={`awaiting-tab-pill ${filterTab === 'all' ? 'is-active' : ''}`}
            onClick={() => setFilterTab('all')}
          >
            <span>الكل</span>
            <span className="tab-pill-count">{appointments.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filterTab === 'today'}
            className={`awaiting-tab-pill ${filterTab === 'today' ? 'is-active' : ''}`}
            onClick={() => setFilterTab('today')}
          >
            <Clock size={13} />
            <span>مواعيد اليوم</span>
            <span className="tab-pill-count">{todayAppointments.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filterTab === 'past'}
            className={`awaiting-tab-pill ${filterTab === 'past' ? 'is-active' : ''}`}
            onClick={() => setFilterTab('past')}
          >
            <Calendar size={13} />
            <span>أيام سابقة</span>
            <span className="tab-pill-count">{pastAppointments.length}</span>
          </button>
        </div>

        <div className="awaiting-view-stat">
          <span>
            عرض {visibleList.length} من أصل {filtered.length} موعد
          </span>
        </div>
      </div>

      {/* Cards List */}
      {filtered.length === 0 ? (
        <div className="awaiting-empty-tab">
          <CheckCircle2 size={24} className="text-emerald-600" />
          <p>لا توجد مواعيد متبقية في هذا التبويب.</p>
        </div>
      ) : (
        <ul className="awaiting-cards-list" role="list">
          {visibleList.map((a) => {
            const isToday = a.date === todayStr;
            const isConfirming = confirming?.reference === a.reference;
            const pendingOutcome = isConfirming ? confirming.outcome : null;
            const isBusy = busy === a.reference;
            const initial = getInitial(a.name);

            return (
              <li
                key={a.reference}
                className={`awaiting-card-item ${isConfirming ? 'is-confirming' : ''}`}
              >
                <div className="awaiting-card-grid">
                  {/* Col 1: Patient Identity */}
                  <div className="awaiting-patient-cell">
                    <div className="awaiting-avatar-box" aria-hidden="true">
                      <span>{initial}</span>
                    </div>
                    <div className="awaiting-patient-info">
                      <div className="awaiting-patient-name-row">
                        <strong className="awaiting-patient-name">{a.name}</strong>
                        {a.fileNumber && (
                          <span className="awaiting-file-tag">
                            ملف <bdi dir="ltr">#{a.fileNumber}</bdi>
                          </span>
                        )}
                      </div>
                      <div className="awaiting-patient-sub-row">
                        <span className="awaiting-service-name">{a.serviceTitle}</span>
                        {a.whatsapp && (
                          <a
                            href={`https://wa.me/${a.whatsapp.replace(/[^0-9]/g, '')}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="awaiting-wa-link"
                            title="مراسلة واتساب"
                          >
                            <MessageCircle size={13} />
                            <span>واتساب</span>
                          </a>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Col 2: Date & Time Info */}
                  <div className="awaiting-timing-cell">
                    <div className="awaiting-time-badges">
                      <span className="awaiting-badge-time">
                        <Clock size={13} />
                        <span>{timeLabel(a.time)}</span>
                      </span>
                      <span className="awaiting-badge-date">
                        <Calendar size={13} />
                        <span>{dateLabel(a.date)}</span>
                      </span>
                    </div>
                    <div className="awaiting-urgency-row">
                      {isToday ? (
                        <span className="awaiting-urgency-chip is-today">
                          <span className="chip-dot" />
                          <span>مرّ وقته اليوم</span>
                        </span>
                      ) : (
                        <span className="awaiting-urgency-chip is-past">
                          <span>{relativeDateLabel(a.date) || 'يوم سابق'}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Col 3: Actions Cell */}
                  <div className="awaiting-actions-cell">
                    {pendingOutcome ? (
                      <div className="awaiting-confirm-inline">
                        <span className="awaiting-confirm-prompt">
                          {outcomeCopy[pendingOutcome].confirm}
                        </span>
                        <div className="awaiting-confirm-buttons">
                          <button
                            type="button"
                            className={`btn-confirm-save ${
                              pendingOutcome === 'complete' ? 'is-present' : 'is-noshow'
                            }`}
                            disabled={isBusy}
                            onClick={() => void record(a.reference, pendingOutcome)}
                          >
                            {isBusy ? (
                              <>
                                <Loader2 size={14} className="animate-spin" />
                                <span>جارٍ الحفظ…</span>
                              </>
                            ) : (
                              <span>{outcomeCopy[pendingOutcome].confirmBtn}</span>
                            )}
                          </button>
                          <button
                            type="button"
                            className="btn-confirm-dismiss"
                            disabled={isBusy}
                            onClick={() => setConfirming(null)}
                          >
                            تراجع
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="awaiting-normal-buttons">
                        <button
                          type="button"
                          className="btn-outcome-action is-present"
                          onClick={() =>
                            setConfirming({ reference: a.reference, outcome: 'complete' })
                          }
                          title="تسجيل حضور المريض وإتمام الكشف"
                        >
                          <CheckCircle2 size={16} />
                          <span>{outcomeCopy.complete.action}</span>
                        </button>
                        <button
                          type="button"
                          className="btn-outcome-action is-noshow"
                          onClick={() =>
                            setConfirming({ reference: a.reference, outcome: 'no_show' })
                          }
                          title="تسجيل عدم الحضور واعتذار المريض"
                        >
                          <UserX size={15} />
                          <span>{outcomeCopy.no_show.action}</span>
                        </button>
                        <button
                          type="button"
                          className="btn-outcome-action is-details"
                          onClick={() => onOpen(a.reference)}
                          title="عرض تفاصيل الحجز والملاحظات"
                        >
                          <Eye size={14} />
                          <span>التفاصيل</span>
                          <ChevronLeft size={13} className="details-chevron" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {errors[a.reference] && (
                  <div className="awaiting-card-error" role="alert">
                    <span>{errors[a.reference]}</span>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {/* Footer Controls / Show More */}
      {filtered.length > PREVIEW_COUNT && (
        <footer className="awaiting-panel-footer">
          <button
            type="button"
            className="btn-awaiting-toggle-more"
            onClick={() => setExpandedRows((v) => !v)}
            aria-expanded={expandedRows}
          >
            <span>{expandedRows ? 'عرض أقل' : `عرض باقي المواعيد (${filtered.length})`}</span>
            {expandedRows ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </button>
          {total > appointments.length && expandedRows && (
            <p className="awaiting-footer-note">
              يُعرض حالياً أقدم {appointments.length} من أصل {total} موعداً. ستظهر بقية المواعيد
              تلقائياً بعد البت في هذه المجموعة.
            </p>
          )}
        </footer>
      )}
    </section>
  );
}
