import type { DeviceCourse } from '@future/shared';
import { ArrowUpRight, Calendar, CheckCircle2, Clock, Flame, MapPin, UserCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatPrice, relativeDateLabel, shortDateLabel } from '../../../lib/api';

interface PatientDeviceCoursesTabProps {
  courses: DeviceCourse[];
  compact?: boolean;
}

const STATUS_META: Record<DeviceCourse['status'], { label: string; cls: string }> = {
  active: { label: 'كورس نشط', cls: 'is-active' },
  completed: { label: 'مكتمل الجلسات', cls: 'is-completed' },
  paused: { label: 'متوقف مؤقتاً', cls: 'is-paused' },
  cancelled: { label: 'ملغي', cls: 'is-cancelled' },
};

export function PatientDeviceCoursesTab({ courses, compact = false }: PatientDeviceCoursesTabProps) {
  if (!courses || courses.length === 0) {
    return (
      <div className={compact ? 'ph-empty-state' : 'ppf-empty-card'}>
        <Flame size={compact ? 32 : 40} />
        <h4>لا توجد جلسات أجهزة أو كورسات تفتيت مسجلة</h4>
        <p>ستظهر هنا جميع كورسات أجهزة نحت القوام، المناطق المستهدفة، وسجل حضور الجلسات.</p>
        <Link to="/admin/device-sessions" className="pdc-link-pill">
          <span>فتح صفحة أجهزة التفتيت</span>
          <ArrowUpRight size={14} />
        </Link>
      </div>
    );
  }

  return (
    <div className={`pdc-courses-stack ${compact ? 'is-compact' : ''}`}>
      {courses.map((course) => {
        const pct =
          course.totalSessions > 0
            ? Math.min(100, Math.round((course.completedSessions / course.totalSessions) * 100))
            : 0;
        const statusInfo = STATUS_META[course.status] || STATUS_META.active;
        const sessionsNewestFirst = [...(course.sessionsLog || [])].sort(
          (a, b) => b.sessionNumber - a.sessionNumber,
        );

        return (
          <article key={course.id} className="pdc-course-card">
            <header className="pdc-course-head">
              <div className="pdc-course-title-group">
                <div className="pdc-course-badges">
                  <span className="pdc-course-ref">
                    كورس <bdi dir="ltr">#{course.reference}</bdi>
                  </span>
                  <span className={`pdc-status-pill ${statusInfo.cls}`}>{statusInfo.label}</span>
                </div>
                <h4 className="pdc-course-title">{course.packageTitle}</h4>
                <div className="pdc-course-submeta">
                  {course.deviceType && <span>{course.deviceType}</span>}
                  {course.startDate && (
                    <span>
                      <Calendar size={12} /> بدأ في {shortDateLabel(course.startDate)} (
                      {relativeDateLabel(course.startDate)})
                    </span>
                  )}
                </div>
              </div>

              <div className="pdc-course-progress-box">
                <div className="pdc-progress-label-row">
                  <span>تقدم الجلسات</span>
                  <strong>
                    {course.completedSessions} من {course.totalSessions} جلسة ({pct}%)
                  </strong>
                </div>
                <div className="pdc-progress-track">
                  <div className="pdc-progress-fill" style={{ width: `${pct}%` }} />
                </div>
                <div className="pdc-payment-row">
                  <span>
                    المدفوع: <b>{formatPrice(course.paidAmount)} ج.م</b> من{' '}
                    {formatPrice(course.finalPrice)} ج.م
                  </span>
                  {course.remainingAmount > 0 ? (
                    <span className="pdc-rem-warn">متبقي {formatPrice(course.remainingAmount)} ج.م</span>
                  ) : (
                    <span className="pdc-rem-paid">
                      <CheckCircle2 size={12} /> مسدد بالكامل
                    </span>
                  )}
                </div>
              </div>
            </header>

            {course.notes && <p className="pdc-course-notes">ملاحظة الكورس: {course.notes}</p>}

            <div className="pdc-sessions-section">
              <div className="pdc-sessions-head">
                <strong>سجل الجلسات المنفذة ({sessionsNewestFirst.length})</strong>
                <Link to="/admin/device-sessions" className="pdc-link-inline">
                  <span>إدارة الجلسات</span>
                  <ArrowUpRight size={13} />
                </Link>
              </div>

              {sessionsNewestFirst.length === 0 ? (
                <p className="pdc-no-sessions">لم تُسجل جلسات منفذة في هذا الكورس حتى الآن.</p>
              ) : (
                <div className="pdc-sessions-list">
                  {sessionsNewestFirst.map((s) => (
                    <div key={s.id} className="pdc-session-row">
                      <div className="pdc-session-num">جلسة #{s.sessionNumber}</div>
                      <div className="pdc-session-body">
                        <div className="pdc-session-top">
                          <span className="pdc-session-date">
                            <Calendar size={12} /> {shortDateLabel(s.date)} (
                            {relativeDateLabel(s.date)})
                          </span>
                          {s.time && (
                            <span className="pdc-session-time">
                              <Clock size={12} /> <bdi dir="ltr">{s.time}</bdi>
                            </span>
                          )}
                          {s.targetArea && (
                            <span className="pdc-session-area">
                              <MapPin size={12} /> المنطقة: <b>{s.targetArea}</b>
                            </span>
                          )}
                        </div>
                        {s.notes && <p className="pdc-session-notes">{s.notes}</p>}
                      </div>
                      <div className="pdc-session-meta-end">
                        {s.paidAmount > 0 && (
                          <span className="pdc-session-paid">{formatPrice(s.paidAmount)} ج.م</span>
                        )}
                        {s.recordedByName && (
                          <span className="pdc-session-staff">
                            <UserCheck size={11} /> {s.recordedByName}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
