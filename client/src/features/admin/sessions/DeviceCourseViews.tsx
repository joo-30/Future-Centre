import type { DeviceCourse } from '@future/shared';
import {
  Check,
  FileText,
  MoreVertical,
  Pencil,
  ReceiptText,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { WhatsAppIcon } from '../../../components/icons/WhatsAppIcon';
import { formatPrice, whatsappUrl } from '../../../lib/api';

export const COURSE_STATUS_LABELS: Record<DeviceCourse['status'], string> = {
  active: 'كورس نشط',
  completed: 'مكتمل الجلسات',
  paused: 'موقوف مؤقتًا',
  cancelled: 'ملغي',
};

const ARABIC_MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

function formatShortArabicDate(isoDate?: string): string {
  if (!isoDate) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) return isoDate;
  const day = Number(match[3]);
  const monthIdx = Number(match[2]) - 1;
  const monthName = ARABIC_MONTHS[monthIdx] || match[2];
  return `${day} ${monthName}`;
}

interface CourseSummary {
  hasDebt: boolean;
  allSessionsDone: boolean;
  lastDateLabel: string;
  lastAreaLabel: string;
  staffName: string;
  waUrl: string;
}

function getCourseSummary(course: DeviceCourse): CourseSummary {
  const hasDebt = course.remainingAmount > 0;
  const allSessionsDone = course.completedSessions >= Math.max(course.totalSessions, 1);

  const logs = course.sessionsLog || [];
  const lastSession = logs.length > 0 ? logs[logs.length - 1] : undefined;
  const lastPayment =
    course.payments && course.payments.length > 0
      ? course.payments[course.payments.length - 1]
      : undefined;

  const lastDateLabel = lastSession
    ? formatShortArabicDate(lastSession.date)
    : formatShortArabicDate(course.startDate);
  const lastAreaLabel = lastSession?.targetArea ? ` (${lastSession.targetArea})` : '';
  const staffName =
    lastSession?.recordedByName || lastPayment?.recordedByName || course.recordedByName || '';

  const waMsg =
    `مرحباً ${course.patientName} 🌸، تذكير من مركز المستقبل بكورس ${course.packageTitle}:\n` +
    `تم حضور ${course.completedSessions} من ${course.totalSessions} جلسات.\n` +
    `المسدد: ${formatPrice(course.paidAmount)} | المتبقي: ${formatPrice(course.remainingAmount)}.\n` +
    `بانتظارك في جلستك القادمة بكل الود! ✨`;

  return {
    hasDebt,
    allSessionsDone,
    lastDateLabel,
    lastAreaLabel,
    staffName,
    waUrl: whatsappUrl(course.patientPhone, waMsg),
  };
}

interface SessionStepperProps {
  completed: number;
  total: number;
  compact?: boolean;
}

/** Visual segmented session bar capped cleanly at 12 segments for extreme course lengths. */
function SessionStepper({ completed, total, compact = false }: SessionStepperProps) {
  const safeTotal = Math.max(1, total);
  const segmentCount = Math.min(safeTotal, 12);
  const filledSegments =
    safeTotal <= 12
      ? Math.min(completed, segmentCount)
      : Math.round((Math.min(completed, safeTotal) / safeTotal) * segmentCount);

  return (
    <div
      className={`ds-stepper-track ${compact ? 'is-compact' : ''}`}
      style={{ gridTemplateColumns: `repeat(${segmentCount}, minmax(0, 1fr))` }}
      aria-label={`تم تنفيذ ${completed} من ${total} جلسات`}
    >
      {Array.from({ length: segmentCount }).map((_, idx) => (
        <span key={idx} className={`ds-stepper-seg ${idx < filledSegments ? 'is-done' : ''}`} />
      ))}
    </div>
  );
}

interface CourseOverflowMenuProps {
  course: DeviceCourse;
  onEdit: (c: DeviceCourse) => void;
  onDelete: (c: DeviceCourse) => void;
}

/** Lightweight overflow menu keeping card/row footers clean while preserving edit and delete actions. */
function CourseOverflowMenu({ course, onEdit, onDelete }: CourseOverflowMenuProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocMouseDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div className="ds-overflow-wrap" ref={wrapRef}>
      <button
        type="button"
        className={`ds-icon-action ${open ? 'is-open' : ''}`}
        onClick={() => setOpen((prev) => !prev)}
        aria-label="المزيد من الإجراءات"
        aria-expanded={open}
        title="تعديل أو حذف الكورس"
      >
        <MoreVertical size={15} />
      </button>
      {open && (
        <div className="ds-overflow-popover" role="menu">
          <button
            type="button"
            className="ds-overflow-item"
            onClick={() => {
              setOpen(false);
              onEdit(course);
            }}
          >
            <Pencil size={14} />
            <span>تعديل السعر أو الجلسات</span>
          </button>
          <button
            type="button"
            className="ds-overflow-item is-danger"
            onClick={() => {
              setOpen(false);
              onDelete(course);
            }}
          >
            <Trash2 size={14} />
            <span>حذف الكورس</span>
          </button>
        </div>
      )}
    </div>
  );
}

export interface CourseViewsProps {
  courses: DeviceCourse[];
  onAttend: (c: DeviceCourse) => void;
  onPay: (c: DeviceCourse) => void;
  onRenew: (c: DeviceCourse) => void;
  onHistory: (c: DeviceCourse) => void;
  onEdit: (c: DeviceCourse) => void;
  onDelete: (c: DeviceCourse) => void;
}

/** Shared primary CTA pair for both Card and Table views so debt/renewal behavior never diverges. */
function CoursePrimaryActions({
  course,
  summary,
  compact = false,
  onAttend,
  onPay,
  onRenew,
}: {
  course: DeviceCourse;
  summary: CourseSummary;
  compact?: boolean;
  onAttend: (c: DeviceCourse) => void;
  onPay: (c: DeviceCourse) => void;
  onRenew: (c: DeviceCourse) => void;
}) {
  if (!summary.allSessionsDone) {
    return (
      <>
        <button
          type="button"
          onClick={() => onAttend(course)}
          className={compact ? 'ds-tbl-btn-primary' : 'ds-c-btn-primary'}
          title="تسجيل حضور جلسة جديدة"
        >
          <Check size={compact ? 13 : 15} strokeWidth={2.5} />
          <span>حضور جلسة</span>
        </button>
        {summary.hasDebt ? (
          <button
            type="button"
            onClick={() => onPay(course)}
            className={compact ? 'ds-tbl-btn-amber' : 'ds-c-btn-secondary is-debt'}
            title="سداد قسط مالي من متبقي الكورس"
          >
            {!compact && <ReceiptText size={14} />}
            <span>{compact ? 'قسط' : 'سداد قسط'}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onRenew(course)}
            className={compact ? 'ds-tbl-btn-outline' : 'ds-c-btn-secondary'}
            title="تجديد كورس جديد للمريض"
          >
            <span>{compact ? 'تجديد' : 'تجديد كورس'}</span>
          </button>
        )}
      </>
    );
  }

  if (summary.hasDebt) {
    return (
      <>
        <button
          type="button"
          onClick={() => onPay(course)}
          className={compact ? 'ds-tbl-btn-primary is-amber' : 'ds-c-btn-primary is-amber'}
          title="تحصيل المبلغ المتبقي"
        >
          <span>تحصيل {formatPrice(course.remainingAmount)}</span>
        </button>
        <button
          type="button"
          onClick={() => onRenew(course)}
          className={compact ? 'ds-tbl-btn-outline' : 'ds-c-btn-secondary'}
          title="تجديد كورس جديد للمريض"
        >
          <span>تجديد</span>
        </button>
      </>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onRenew(course)}
      className={compact ? 'ds-tbl-btn-outline' : 'ds-c-btn-primary is-renew'}
      title="تجديد كورس أو اشتراك جديد للمريض"
    >
      <RefreshCw size={compact ? 12 : 14} />
      <span>{compact ? 'تجديد' : 'تجديد كورس'}</span>
    </button>
  );
}

/** Ultra-minimal clinical card grid (Option A). */
export function CourseCardsGrid({
  courses,
  onAttend,
  onPay,
  onRenew,
  onHistory,
  onEdit,
  onDelete,
}: CourseViewsProps) {
  return (
    <div className="ds-v2-cards-grid">
      {courses.map((c) => {
        const summary = getCourseSummary(c);
        const statusTone =
          c.status === 'active'
            ? 'is-active'
            : c.status === 'completed'
              ? 'is-completed'
              : 'is-muted';

        return (
          <article key={c.id} className="ds-v2-card">
            <div className="ds-v2-head">
              <div className="ds-v2-person">
                <div className="ds-v2-avatar">{c.patientName.trim().charAt(0) || 'م'}</div>
                <div className="ds-v2-person-meta">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <h3 className="ds-v2-name">{c.patientName}</h3>
                    {typeof c.patientFileNumber === 'number' && c.patientFileNumber > 0 && (
                      <span
                        className="file-tag-pill"
                        style={{
                          background: '#f0fdf4',
                          color: '#064e3b',
                          borderColor: '#bbf7d0',
                          fontSize: '11px',
                          padding: '1px 7px',
                          fontWeight: 800,
                        }}
                      >
                        ملف <bdi dir="ltr">#{c.patientFileNumber}</bdi>
                      </span>
                    )}
                    {typeof c.patientAge === 'number' && c.patientAge > 0 && (
                      <span
                        className="file-tag-pill"
                        style={{
                          background: '#ecfdf5',
                          color: '#065f46',
                          borderColor: '#a7f3d0',
                          fontSize: '11px',
                          padding: '1px 6px',
                        }}
                      >
                        {c.patientAge} سنة
                      </span>
                    )}
                  </div>
                  <span className="ds-v2-phone">{c.patientPhone}</span>
                </div>
              </div>
              <span className="ds-v2-code" title="رقم كورس الأجهزة">
                كورس <bdi dir="ltr">#{c.reference}</bdi>
              </span>
            </div>

            <div className="ds-v2-device-line">
              <span className="ds-v2-device-title">{c.packageTitle}</span>
              <span className={`ds-v2-status-dot ${statusTone}`}>
                <i />
                {COURSE_STATUS_LABELS[c.status] || c.status}
              </span>
            </div>

            <div className="ds-v2-sessions-block">
              <div className="ds-v2-block-row">
                <span>تقدم الجلسات</span>
                <strong>
                  {c.completedSessions} من {c.totalSessions} جلسات
                </strong>
              </div>
              <SessionStepper completed={c.completedSessions} total={c.totalSessions} />
              <div className="ds-v2-last-note">
                {c.sessionsLog && c.sessionsLog.length > 0 ? (
                  <>
                    آخر زيارة: {summary.lastDateLabel}
                    {summary.lastAreaLabel}
                    {summary.staffName ? ` • بواسطة ${summary.staffName}` : ''}
                  </>
                ) : (
                  <>
                    بداية الكورس: {summary.lastDateLabel}
                    {summary.staffName ? ` • بواسطة ${summary.staffName}` : ''}
                  </>
                )}
              </div>
            </div>

            <div className="ds-v2-finance-row">
              <span className="ds-v2-paid-text">
                سُدّد <b>{formatPrice(c.paidAmount)}</b> من {formatPrice(c.finalPrice)}
              </span>
              <span className={`ds-v2-balance-pill ${summary.hasDebt ? 'is-debt' : 'is-clear'}`}>
                {summary.hasDebt ? `متبقي ${formatPrice(c.remainingAmount)}` : 'خالص بالكامل'}
              </span>
            </div>

            <div className="ds-v2-footer">
              <CoursePrimaryActions
                course={c}
                summary={summary}
                onAttend={onAttend}
                onPay={onPay}
                onRenew={onRenew}
              />

              <a
                href={summary.waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="ds-icon-action is-wa"
                title="إرسال إيصال وتذكير عبر واتساب"
              >
                <WhatsAppIcon size={15} color="#15803d" />
              </a>

              <button
                type="button"
                onClick={() => onHistory(c)}
                className="ds-icon-action"
                title="كشف حساب وسجل الجلسات"
              >
                <FileText size={15} />
              </button>

              <CourseOverflowMenu course={c} onEdit={onEdit} onDelete={onDelete} />
            </div>
          </article>
        );
      })}
    </div>
  );
}

/** Smart Clinic Ledger Table View (Option B). */
export function CourseLedgerTable({
  courses,
  onAttend,
  onPay,
  onRenew,
  onHistory,
  onEdit,
  onDelete,
}: CourseViewsProps) {
  return (
    <div className="ds-table-card">
      <div className="ds-table-scroll">
        <table className="ds-ledger-table">
          <thead>
            <tr>
              <th>رقم الملف / الكورس</th>
              <th>العميل</th>
              <th>الجهاز والبرنامج</th>
              <th>الجلسات</th>
              <th>المدفوع / الإجمالي</th>
              <th>المتبقي</th>
              <th>آخر جلسة</th>
              <th style={{ textAlign: 'left' }}>إجراءات</th>
            </tr>
          </thead>
          <tbody>
            {courses.map((c) => {
              const summary = getCourseSummary(c);
              return (
                <tr key={c.id}>
                  <td>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', alignItems: 'flex-start' }}>
                      {typeof c.patientFileNumber === 'number' && c.patientFileNumber > 0 && (
                        <span
                          className="file-tag-pill"
                          style={{
                            background: '#f0fdf4',
                            color: '#064e3b',
                            borderColor: '#bbf7d0',
                            fontSize: '11px',
                            padding: '1px 7px',
                            fontWeight: 800,
                          }}
                        >
                          ملف <bdi dir="ltr">#{c.patientFileNumber}</bdi>
                        </span>
                      )}
                      <span className="ds-v2-code">
                        كورس <bdi dir="ltr">#{c.reference}</bdi>
                      </span>
                    </div>
                  </td>
                  <td>
                    <div className="ds-tbl-patient">
                      <div className="ds-v2-avatar is-sm">
                        {c.patientName.trim().charAt(0) || 'م'}
                      </div>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <strong className="ds-tbl-patient-name">{c.patientName}</strong>
                          {typeof c.patientAge === 'number' && c.patientAge > 0 && (
                            <span
                              className="file-tag-pill"
                              style={{
                                background: '#ecfdf5',
                                color: '#065f46',
                                borderColor: '#a7f3d0',
                                fontSize: '11px',
                                padding: '1px 6px',
                              }}
                            >
                              {c.patientAge} سنة
                            </span>
                          )}
                        </div>
                        <span className="ds-tbl-patient-phone">{c.patientPhone}</span>
                      </div>
                    </div>
                  </td>
                  <td>
                    <strong className="ds-tbl-device">{c.packageTitle}</strong>
                    <span
                      className={`ds-tbl-status ${c.status === 'completed' ? 'is-completed' : ''}`}
                    >
                      {COURSE_STATUS_LABELS[c.status] || c.status}
                    </span>
                  </td>
                  <td>
                    <div className="ds-tbl-sessions">
                      <strong>
                        {c.completedSessions} من {c.totalSessions}
                      </strong>
                      <SessionStepper
                        completed={c.completedSessions}
                        total={c.totalSessions}
                        compact
                      />
                    </div>
                  </td>
                  <td className="ds-tbl-money">
                    <strong>{formatPrice(c.paidAmount)}</strong>
                    <small> / {formatPrice(c.finalPrice)}</small>
                  </td>
                  <td>
                    <span
                      className={`ds-v2-balance-pill ${summary.hasDebt ? 'is-debt' : 'is-clear'}`}
                    >
                      {summary.hasDebt ? formatPrice(c.remainingAmount) : 'خالص'}
                    </span>
                  </td>
                  <td>
                    <span className="ds-tbl-date">{summary.lastDateLabel}</span>
                    {summary.staffName && (
                      <small className="ds-tbl-staff">بواسطة: {summary.staffName}</small>
                    )}
                  </td>
                  <td>
                    <div className="ds-tbl-actions">
                      <CoursePrimaryActions
                        course={c}
                        summary={summary}
                        compact
                        onAttend={onAttend}
                        onPay={onPay}
                        onRenew={onRenew}
                      />
                      <button
                        type="button"
                        onClick={() => onHistory(c)}
                        className="ds-icon-action"
                        title="كشف حساب وسجل الجلسات"
                      >
                        <FileText size={14} />
                      </button>
                      <a
                        href={summary.waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="ds-tbl-btn-wa"
                        title="واتساب"
                      >
                        <WhatsAppIcon size={14} color="#15803d" />
                      </a>
                      <CourseOverflowMenu course={c} onEdit={onEdit} onDelete={onDelete} />
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
