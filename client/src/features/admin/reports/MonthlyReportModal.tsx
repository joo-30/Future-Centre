import type { ExpenseCategory, MonthlyReport } from '@future/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarRange,
  CheckCircle2,
  Clock,
  Coins,
  Download,
  FileSpreadsheet,
  Flame,
  Lock,
  Printer,
  RefreshCw,
  TrendingUp,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { MonthPicker } from '../../../components/forms/MonthPicker';
import { formatPrice, today } from '../../../lib/api';
import { adminApi } from '../../../lib/portal-api';
import { EXPENSE_CATEGORY_LABEL_MAP } from '../components/ExpensesDrawerModal';
import { ReportDiscountsSection } from './ReportDiscountsSection';

interface MonthlyReportModalProps {
  open: boolean;
  onClose: () => void;
  initialMonth?: string; // YYYY-MM
}

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: 'نقدي (كاش)',
  vodafone_cash: 'فودافون كاش',
  instapay: 'إنستاباي (InstaPay)',
  card: 'بطاقة بنكية',
  other: 'أخرى',
};

const numberFmt = new Intl.NumberFormat('ar-EG-u-nu-latn');
const shortDayFormat = new Intl.DateTimeFormat('ar-EG', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

function formatDayShort(iso: string): string {
  return shortDayFormat.format(new Date(iso + 'T12:00:00Z'));
}

function formatMinutesAsHours(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `${numberFmt.format(m)} د`;
  if (!m) return `${numberFmt.format(h)} س`;
  return `${numberFmt.format(h)} س ${numberFmt.format(m)} د`;
}

function DeltaBadge({
  delta,
  inverted = false,
}: {
  delta: number | null;
  inverted?: boolean;
}) {
  if (delta === null) {
    return (
      <span
        style={{
          fontSize: '0.75rem',
          color: inverted ? 'rgba(255, 255, 255, 0.85)' : '#64748b',
          fontWeight: 600,
        }}
      >
        لا توجد مقارنة سابقة
      </span>
    );
  }
  const positive = delta >= 0;
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.2rem',
        fontSize: '0.76rem',
        fontWeight: 800,
        color: inverted ? '#ffffff' : positive ? '#059669' : '#dc2626',
        background: inverted
          ? positive
            ? 'rgba(255, 255, 255, 0.18)'
            : 'rgba(239, 68, 68, 0.35)'
          : positive
            ? '#ecfdf5'
            : '#fef2f2',
        padding: '0.18rem 0.55rem',
        borderRadius: '999px',
      }}
    >
      {positive ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
      {positive ? '+' : ''}
      {numberFmt.format(delta)}% عن الشهر السابق
    </span>
  );
}

export function MonthlyReportModal({ open, onClose, initialMonth }: MonthlyReportModalProps) {
  const queryClient = useQueryClient();
  const defaultMonth = (initialMonth || today()).slice(0, 7);
  const [selectedMonth, setSelectedMonth] = useState<string>(defaultMonth);
  const [forceRefreshToken, setForceRefreshToken] = useState(0);
  const [summaryNotes, setSummaryNotes] = useState('');
  const [finalizing, setFinalizing] = useState(false);
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    if (open && initialMonth) {
      setSelectedMonth(initialMonth.slice(0, 7));
    }
  }, [open, initialMonth]);

  const reportQuery = useQuery<MonthlyReport>({
    queryKey: ['admin', 'monthly-report', selectedMonth, forceRefreshToken],
    queryFn: () => adminApi.monthlyReport(selectedMonth, forceRefreshToken > 0),
    enabled: open && Boolean(selectedMonth),
  });

  useEffect(() => {
    setSummaryNotes(reportQuery.data?.summaryNotes || '');
  }, [reportQuery.data?.month, reportQuery.data?.summaryNotes]);

  useEffect(() => {
    if (open) {
      document.body.classList.add('eod-report-active');
      return () => {
        document.body.classList.remove('eod-report-active');
      };
    }
  }, [open]);

  if (!open) return null;

  const report = reportQuery.data;
  const m = report?.metrics;

  async function handleFinalize() {
    if (!report) return;
    if (m && m.unresolvedCount > 0) {
      const ok = window.confirm(
        `يوجد ${m.unresolvedCount} موعد لم يُحسم بعد خلال هذا الشهر. هل تريدين اعتماد التقرير الشهري الآن؟`,
      );
      if (!ok) return;
    }
    setFinalizing(true);
    setActionError('');
    try {
      await adminApi.finalizeMonthlyReport({
        month: selectedMonth,
        summaryNotes,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'monthly-report'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'analytics'] }),
      ]);
    } catch (err) {
      setActionError((err as Error).message || 'تعذر اعتماد التقرير الشهري.');
    } finally {
      setFinalizing(false);
    }
  }

  function handleExportCsv() {
    if (!report || !m) return;
    const lines: string[][] = [
      ['التقرير الشهري لمركز المستقبل', report.monthLabel, `${report.startDate} إلى ${report.endDate}`],
      [],
      ['الملخص المالي', 'القيمة (ج.م)'],
      ['إجمالي دخل العيادة (المحصل)', String(m.grossRevenue)],
      ['دخل الكشوفات والاستشارات', String(m.clinicAppointmentsRevenue)],
      ['دخل الاشتراكات والبرامج', String(m.subscriptionsCollectedRevenue)],
      ['تحصيل جلسات الأجهزة', String(m.deviceSessionsCollectedRevenue)],
      ['تحصيل InBody', String(m.inbodyCollectedRevenue ?? 0)],
      ['عدد حالات InBody المحصلة', String(m.inbodyPaidCount ?? 0)],
      ['إجمالي المصروفات', String(m.totalExpenses)],
      ['مصروفات الدرج اليومي', String(m.dailyDrawerExpenses)],
      ['مصروفات الميزانية الشهرية', String(m.monthlyBudgetExpenses)],
      ['صافي دخل العيادة في الشهر', String(m.netClinicIncome)],
      ['هامش الربح %', `${m.profitMarginPercent}%`],
      ['الزكاة المتوقعة', String(m.zakatExpectedAmount)],
      ['الزكاة المسددة', String(m.zakatRecordedAmount)],
      ['إجمالي الخصومات والمجانيات', String(m.totalDiscountsAmount ?? 0)],
      ['حالات بالمجان', String(m.freeVisitsCount ?? 0)],
      ['حالات بخصم', String(m.discountedVisitsCount ?? 0)],
      [],
      ['إحصائيات المرضى والحالات', 'العدد'],
      ['إجمالي الحجوزات', String(m.totalBookings)],
      ['الحالات المكتملة', String(m.completedTotal)],
      ['المرضى الفريدون', String(m.uniquePatientsCount)],
      ['مرضى جدد', String(m.newPatientsCount)],
      ['مرضى متابعة', String(m.returningPatientsCount)],
      ['عدم حضور (No-Show)', String(m.noShowCount)],
      ['ملغي', String(m.cancelledCount)],
      [],
      [
        'التاريخ',
        'الكشوفات المكتملة',
        'دخل الكشوفات',
        'دخل الأجهزة',
        'دخل الاشتراكات',
        'تحصيل InBody',
        'إجمالي الدخل',
        'مصروف الدرج',
        'مصروف الميزانية',
        'صافي اليوم',
      ],
      ...report.dailyBreakdown.map((d) => [
        d.date,
        String(d.completedCount),
        String(d.appointmentsRevenue),
        String(d.deviceRevenue),
        String(d.subscriptionsRevenue),
        String(d.inbodyRevenue ?? 0),
        String(d.grossRevenue),
        String(d.drawerExpenses),
        String(d.budgetExpenses),
        String(d.netRevenue),
      ]),
    ];

    const csv =
      '\uFEFF' +
      lines.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `future-center-monthly-report-${report.month}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return createPortal(
    <div className="eod-modal-backdrop" onClick={onClose}>
      <div
        className="eod-modal-container"
        onClick={(e) => e.stopPropagation()}
        style={{
          background: '#f8fafc',
          borderRadius: '16px',
          maxWidth: '1080px',
          width: '96vw',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.28)',
          overflow: 'hidden',
          direction: 'rtl',
        }}
      >
        {/* Top Controls (Hidden on print) */}
        <div
          className="eod-no-print"
          style={{
            padding: '1rem 1.35rem',
            background: '#ffffff',
            borderBottom: '1.5px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '0.85rem',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div
              style={{
                width: '42px',
                height: '42px',
                borderRadius: '11px',
                background: 'linear-gradient(135deg, #064e3b, #059669)',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <FileSpreadsheet size={22} />
            </div>
            <div>
              <h2 style={{ fontSize: '1.2rem', fontWeight: 900, color: '#0f172a', margin: 0 }}>
                التقرير الشهري الشامل للعيادة
              </h2>
              <p style={{ fontSize: '0.8rem', color: '#64748b', margin: '0.15rem 0 0 0' }}>
                صافي الدخل، الإيرادات، المصروفات، الكشوفات، الأجهزة، وأعداد المرضى
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <MonthPicker value={selectedMonth} onChange={setSelectedMonth} />

            <button
              type="button"
              onClick={() => setForceRefreshToken((n) => n + 1)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.55rem 0.8rem',
                borderRadius: '8px',
                background: '#ffffff',
                color: '#334155',
                border: '1px solid #cbd5e1',
                fontWeight: 700,
                fontSize: '0.82rem',
                cursor: 'pointer',
              }}
              title="إعادة احتساب الأرقام من السجلات"
            >
              <RefreshCw size={15} />
              <span>تحديث</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={!report}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.55rem 0.85rem',
                borderRadius: '8px',
                background: '#ecfdf5',
                color: '#065f46',
                border: '1px solid #a7f3d0',
                fontWeight: 750,
                fontSize: '0.82rem',
                cursor: 'pointer',
              }}
              title="تصدير الجدول الشهري كملف Excel CSV"
            >
              <Download size={15} />
              <span>Excel</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              disabled={!report}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.55rem 0.95rem',
                borderRadius: '8px',
                background: '#0f172a',
                color: '#ffffff',
                border: 'none',
                fontWeight: 750,
                fontSize: '0.84rem',
                cursor: 'pointer',
              }}
            >
              <Printer size={15} />
              <span>طباعة / PDF</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              style={{
                background: '#f1f5f9',
                border: 'none',
                borderRadius: '8px',
                width: '36px',
                height: '36px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#475569',
                cursor: 'pointer',
              }}
              aria-label="إغلاق"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Scrollable Document */}
        <div
          className="eod-modal-scroll-area"
          style={{ padding: '1.35rem', overflowY: 'auto', flex: 1 }}
        >
          {reportQuery.isLoading && (
            <div style={{ textAlign: 'center', padding: '3rem', color: '#64748b' }}>
              <RefreshCw size={30} className="spin" style={{ margin: '0 auto 0.85rem auto' }} />
              <div>جارٍ تجميع وحساب التقرير الشهري الشامل...</div>
            </div>
          )}

          {reportQuery.isError && (
            <div
              style={{
                padding: '1.25rem',
                background: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#b91c1c',
                borderRadius: '12px',
              }}
            >
              {(reportQuery.error as Error)?.message || 'تعذر تحميل التقرير للشهر المحدد.'}
            </div>
          )}

          {report && m && (
            <div
              className="eod-report-document"
              style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}
            >
              {/* 1. Document Header Banner */}
              <div
                style={{
                  background: '#ffffff',
                  border: '1.5px solid #e2e8f0',
                  borderRadius: '14px',
                  padding: '1.15rem 1.25rem',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '1rem',
                }}
              >
                <div>
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      color: '#047857',
                      marginBottom: '0.25rem',
                    }}
                  >
                    <CalendarRange size={14} />
                    <span>تقرير شهر {report.monthLabel}</span>
                    <span>•</span>
                    <span>
                      من {report.startDate} إلى {report.endDate}
                    </span>
                  </div>
                  <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 900, color: '#0f172a' }}>
                    {report.clinicName}
                  </h3>
                  <div style={{ fontSize: '0.84rem', color: '#475569', marginTop: '0.2rem' }}>
                    إشراف: <strong>{report.doctorName}</strong> · أيام العمل الفعلية:{' '}
                    <strong>{numberFmt.format(m.workingDaysCount)} يوم</strong>
                  </div>
                </div>

                <div style={{ textAlign: 'left' }}>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      padding: '0.35rem 0.85rem',
                      borderRadius: '999px',
                      fontSize: '0.82rem',
                      fontWeight: 800,
                      background: report.status === 'final' ? '#ecfdf5' : '#fffbeb',
                      color: report.status === 'final' ? '#047857' : '#b45309',
                      border: `1px solid ${report.status === 'final' ? '#a7f3d0' : '#fde68a'}`,
                    }}
                  >
                    {report.status === 'final' ? <CheckCircle2 size={15} /> : <Clock size={15} />}
                    {report.status === 'final' ? 'تقرير شهري معتمد' : 'مسودة الشهر'}
                  </span>
                  {report.finalizedAt && (
                    <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '0.35rem' }}>
                      اعتمد في {report.finalizedAt.slice(0, 10)}
                      {report.finalizedByName ? ` بواسطة ${report.finalizedByName}` : ''}
                    </div>
                  )}
                </div>
              </div>

              {/* 2. 4 Headline Executive Cards */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: '0.9rem',
                }}
              >
                {/* Net Clinic Income */}
                <div
                  style={{
                    background:
                      m.netClinicIncome >= 0
                        ? 'linear-gradient(135deg, #064e3b 0%, #047857 100%)'
                        : 'linear-gradient(135deg, #7f1d1d 0%, #b91c1c 100%)',
                    color: '#ffffff',
                    borderRadius: '14px',
                    padding: '1.1rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.45rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', opacity: 0.9 }}>
                    <span style={{ fontSize: '0.84rem', fontWeight: 700 }}>
                      صافي دخل العيادة في الشهر
                    </span>
                    <TrendingUp size={18} />
                  </div>
                  <div style={{ fontSize: '1.65rem', fontWeight: 900 }}>
                    {formatPrice(m.netClinicIncome)}
                  </div>
                  <div style={{ fontSize: '0.78rem', opacity: 0.92 }}>
                    هامش الربح: <strong>{numberFmt.format(m.profitMarginPercent)}%</strong> (بعد خصم
                    الدرج والميزانية)
                  </div>
                  <div style={{ marginTop: '0.2rem' }}>
                    <DeltaBadge delta={report.previousMonth.netIncomeDeltaPercent} inverted />
                  </div>
                </div>

                {/* Gross Revenue */}
                <div
                  style={{
                    background: '#ffffff',
                    border: '1.5px solid #e2e8f0',
                    borderRadius: '14px',
                    padding: '1.1rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.45rem',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      color: '#0f172a',
                    }}
                  >
                    <span style={{ fontSize: '0.84rem', fontWeight: 700, color: '#475569' }}>
                      إجمالي دخل العيادة (المحصل)
                    </span>
                    <Coins size={18} color="#059669" />
                  </div>
                  <div style={{ fontSize: '1.55rem', fontWeight: 900, color: '#0f172a' }}>
                    {formatPrice(m.grossRevenue)}
                  </div>
                  <div style={{ fontSize: '0.84rem', color: '#1e293b', fontWeight: 600, lineHeight: 1.65 }}>
                    كشوفات: {formatPrice(m.clinicAppointmentsRevenue)} · اشتراكات:{' '}
                    {formatPrice(m.subscriptionsCollectedRevenue)} · أجهزة:{' '}
                    {formatPrice(m.deviceSessionsCollectedRevenue)} · InBody:{' '}
                    {formatPrice(m.inbodyCollectedRevenue ?? 0)}
                  </div>
                  <div style={{ marginTop: '0.2rem' }}>
                    <DeltaBadge delta={report.previousMonth.revenueDeltaPercent} />
                  </div>
                </div>

                {/* Total Expenses */}
                <div
                  style={{
                    background: '#ffffff',
                    border: '1.5px solid #e2e8f0',
                    borderRadius: '14px',
                    padding: '1.1rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.45rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: '0.84rem', fontWeight: 700, color: '#475569' }}>
                      إجمالي المصروفات الشهرية
                    </span>
                    <Wallet size={18} color="#d97706" />
                  </div>
                  <div style={{ fontSize: '1.55rem', fontWeight: 900, color: '#b45309' }}>
                    {formatPrice(m.totalExpenses)}
                  </div>
                  <div style={{ fontSize: '0.76rem', color: '#475569', lineHeight: 1.5 }}>
                    الدرج اليومي: {formatPrice(m.dailyDrawerExpenses)} · الميزانية الشهرية:{' '}
                    {formatPrice(m.monthlyBudgetExpenses)}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                    منها زكاة مسددة: <strong>{formatPrice(m.zakatRecordedAmount)}</strong> · استردادات:{' '}
                    <strong>{formatPrice(m.refundedAmount)}</strong>
                  </div>
                </div>

                {/* Patients Count */}
                <div
                  style={{
                    background: '#ffffff',
                    border: '1.5px solid #e2e8f0',
                    borderRadius: '14px',
                    padding: '1.1rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.45rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: '0.84rem', fontWeight: 700, color: '#475569' }}>
                      عدد المرضى والحالات
                    </span>
                    <Users size={18} color="#2563eb" />
                  </div>
                  <div style={{ fontSize: '1.55rem', fontWeight: 900, color: '#0f172a' }}>
                    {numberFmt.format(m.uniquePatientsCount)}{' '}
                    <span style={{ fontSize: '0.88rem', fontWeight: 700, color: '#475569' }}>
                      مريض فعلي ({numberFmt.format(m.completedTotal)} كشف وزيارة)
                    </span>
                  </div>
                  <div style={{ fontSize: '0.76rem', color: '#475569', lineHeight: 1.5 }}>
                    مرضى جدد: <strong>{numberFmt.format(m.newPatientsCount)}</strong> · متابعة:{' '}
                    <strong>{numberFmt.format(m.returningPatientsCount)}</strong> · اشتراكات:{' '}
                    <strong>{numberFmt.format(m.subscriptionsStartedCount)}</strong>
                  </div>
                  <div style={{ marginTop: '0.2rem' }}>
                    <DeltaBadge delta={report.previousMonth.patientsDeltaPercent} />
                  </div>
                </div>
              </div>

              {/* 3. Month-over-Month + Receivables + Zakat + Efficiency */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))',
                  gap: '0.9rem',
                }}
              >
                <div
                  style={{
                    background: '#ffffff',
                    border: '1.5px solid #e2e8f0',
                    borderRadius: '14px',
                    padding: '1rem 1.15rem',
                  }}
                >
                  <h4 style={{ margin: '0 0 0.7rem 0', fontSize: '0.95rem', fontWeight: 800 }}>
                    مقارنة مع الشهر السابق ({report.previousMonth.monthLabel})
                  </h4>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))', gap: '0.6rem', fontSize: '0.82rem' }}>
                    <div style={{ background: '#f8fafc', padding: '0.6rem', borderRadius: '8px' }}>
                      <div style={{ color: '#64748b' }}>دخل الشهر السابق</div>
                      <strong style={{ fontSize: '0.95rem' }}>
                        {formatPrice(report.previousMonth.grossRevenue)}
                      </strong>
                    </div>
                    <div style={{ background: '#f8fafc', padding: '0.6rem', borderRadius: '8px' }}>
                      <div style={{ color: '#64748b' }}>صافي الشهر السابق</div>
                      <strong style={{ fontSize: '0.95rem' }}>
                        {formatPrice(report.previousMonth.netClinicIncome)}
                      </strong>
                    </div>
                    <div style={{ background: '#f8fafc', padding: '0.6rem', borderRadius: '8px' }}>
                      <div style={{ color: '#64748b' }}>مصروفات الشهر السابق</div>
                      <strong style={{ fontSize: '0.95rem' }}>
                        {formatPrice(report.previousMonth.totalExpenses)}
                      </strong>
                    </div>
                    <div style={{ background: '#f8fafc', padding: '0.6rem', borderRadius: '8px' }}>
                      <div style={{ color: '#64748b' }}>مرضى الشهر السابق</div>
                      <strong style={{ fontSize: '0.95rem' }}>
                        {numberFmt.format(report.previousMonth.uniquePatientsCount)} مريض (
                        {numberFmt.format(report.previousMonth.completedTotal)} زيارة)
                      </strong>
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    background: '#ffffff',
                    border: '1.5px solid #e2e8f0',
                    borderRadius: '14px',
                    padding: '1rem 1.15rem',
                  }}
                >
                  <h4 style={{ margin: '0 0 0.7rem 0', fontSize: '0.95rem', fontWeight: 800 }}>
                    المستحقات، الزكاة، وكفاءة التشغيل
                  </h4>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))', gap: '0.6rem', fontSize: '0.82rem' }}>
                    <div style={{ background: '#fffbeb', padding: '0.6rem', borderRadius: '8px' }}>
                      <div style={{ color: '#92400e' }}>أقساط أجهزة متبقية (نشطة)</div>
                      <strong style={{ fontSize: '0.95rem', color: '#b45309' }}>
                        {formatPrice(m.outstandingDeviceDebtAmount)}
                      </strong>
                    </div>
                    <div style={{ background: '#fffbeb', padding: '0.6rem', borderRadius: '8px' }}>
                      <div style={{ color: '#92400e' }}>حجوزات غير محسومة</div>
                      <strong style={{ fontSize: '0.95rem', color: '#b45309' }}>
                        {numberFmt.format(m.unresolvedCount)} ({formatPrice(m.outstandingAppointmentsAmount)})
                      </strong>
                    </div>
                    <div style={{ background: '#ecfdf5', padding: '0.6rem', borderRadius: '8px' }}>
                      <div style={{ color: '#065f46' }}>الزكاة الشهرية</div>
                      <strong style={{ fontSize: '0.86rem', color: '#047857' }}>
                        مستحق: {formatPrice(m.zakatExpectedAmount)} · مسدد:{' '}
                        {formatPrice(m.zakatRecordedAmount)}
                      </strong>
                    </div>
                    <div style={{ background: '#f8fafc', padding: '0.6rem', borderRadius: '8px' }}>
                      <div style={{ color: '#475569' }}>ساعات الدكتورة · الانتظار</div>
                      <strong style={{ fontSize: '0.92rem' }}>
                        {formatMinutesAsHours(m.totalDoctorShiftActiveMinutes)} ·{' '}
                        {numberFmt.format(m.averageWaitMinutes)} د
                      </strong>
                    </div>
                    <div
                      style={{
                        background: (m.totalDiscountsAmount ?? 0) > 0 ? '#f0fdf4' : '#f8fafc',
                        border: (m.totalDiscountsAmount ?? 0) > 0 ? '1px solid #bbf7d0' : 'none',
                        padding: '0.6rem',
                        borderRadius: '8px',
                        gridColumn: '1 / -1',
                      }}
                    >
                      <div style={{ color: '#065f46' }}>خصومات ومجانيات الحالات خلال الشهر</div>
                      <strong style={{ fontSize: '0.9rem', color: '#047857' }}>
                        {formatPrice(m.totalDiscountsAmount ?? 0)} ({numberFmt.format(m.freeVisitsCount ?? 0)} مجاناً ·{' '}
                        {numberFmt.format(m.discountedVisitsCount ?? 0)} خصم)
                      </strong>
                    </div>
                  </div>
                </div>
              </div>

              {/* 4. Services & Consultations Breakdown */}
              <div
                style={{
                  background: '#ffffff',
                  border: '1.5px solid #e2e8f0',
                  borderRadius: '14px',
                  padding: '1rem 1.15rem',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '0.5rem',
                    marginBottom: '0.75rem',
                  }}
                >
                  <h4 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 800 }}>
                    تفصيل الكشوفات والاستشارات والخدمات الطبية
                  </h4>
                  <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                    إجمالي الحجوزات: {numberFmt.format(m.totalBookings)} · مكتمل:{' '}
                    {numberFmt.format(m.completedTotal)} · غياب: {numberFmt.format(m.noShowCount)} ·
                    ملغي: {numberFmt.format(m.cancelledCount)}
                  </div>
                </div>

                {report.servicesBreakdown.length === 0 ? (
                  <div style={{ color: '#64748b', fontSize: '0.84rem' }}>
                    لا توجد كشوفات مسجلة في هذا الشهر.
                  </div>
                ) : (
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
                      <thead>
                        <tr style={{ background: '#f8fafc', textAlign: 'right', color: '#475569' }}>
                          <th style={{ padding: '0.55rem', borderBottom: '1px solid #e2e8f0' }}>الخدمة</th>
                          <th style={{ padding: '0.55rem', borderBottom: '1px solid #e2e8f0' }}>الحجوزات</th>
                          <th style={{ padding: '0.55rem', borderBottom: '1px solid #e2e8f0' }}>المكتمل</th>
                          <th style={{ padding: '0.55rem', borderBottom: '1px solid #e2e8f0' }}>الدخل المحصل</th>
                          <th style={{ padding: '0.55rem', borderBottom: '1px solid #e2e8f0' }}>النسبة</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.servicesBreakdown.map((row, idx) => (
                          <tr key={`${row.serviceId}-${row.title}-${idx}`}>
                            <td style={{ padding: '0.55rem', borderBottom: '1px solid #f1f5f9', fontWeight: 700 }}>
                              {row.title}
                            </td>
                            <td style={{ padding: '0.55rem', borderBottom: '1px solid #f1f5f9' }}>
                              {numberFmt.format(row.bookingsCount)}
                            </td>
                            <td style={{ padding: '0.55rem', borderBottom: '1px solid #f1f5f9' }}>
                              {numberFmt.format(row.completedCount)}
                            </td>
                            <td style={{ padding: '0.55rem', borderBottom: '1px solid #f1f5f9', fontWeight: 700, color: '#047857' }}>
                              {formatPrice(row.revenue)}
                            </td>
                            <td style={{ padding: '0.55rem', borderBottom: '1px solid #f1f5f9' }}>
                              {numberFmt.format(row.sharePercent)}%
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr style={{ background: '#f8fafc', fontWeight: 900, color: '#0f172a' }}>
                          <td style={{ padding: '0.55rem', borderTop: '1.5px solid #e2e8f0' }}>الإجمالي</td>
                          <td style={{ padding: '0.55rem', borderTop: '1.5px solid #e2e8f0' }}>
                            {numberFmt.format(m.totalBookings)}
                          </td>
                          <td style={{ padding: '0.55rem', borderTop: '1.5px solid #e2e8f0' }}>
                            {numberFmt.format(m.completedTotal)}
                          </td>
                          <td style={{ padding: '0.55rem', borderTop: '1.5px solid #e2e8f0', color: '#047857' }}>
                            {formatPrice(m.clinicAppointmentsRevenue)}
                          </td>
                          <td style={{ padding: '0.55rem', borderTop: '1.5px solid #e2e8f0' }}>100%</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
              </div>

              {/* 5. Devices, Subscriptions & Payment Methods */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))',
                  gap: '0.9rem',
                }}
              >
                {/* Device Courses */}
                <div
                  style={{
                    background: '#ffffff',
                    border: '1.5px solid #e2e8f0',
                    borderRadius: '14px',
                    padding: '1rem 1.15rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.65rem' }}>
                    <Flame size={16} color="#ea580c" />
                    <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 800 }}>
                      جلسات وأجهزة التفتيت ({numberFmt.format(m.deviceSessionsAttendedCount)} جلسة)
                    </h4>
                  </div>

                  {report.devicePackagesBreakdown.length === 0 ? (
                    <div style={{ color: '#64748b', fontSize: '0.83rem' }}>
                      لا توجد مدفوعات أو جلسات أجهزة خلال هذا الشهر.
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', fontSize: '0.82rem' }}>
                      {report.devicePackagesBreakdown.map((pkg, idx) => (
                        <div
                          key={`${pkg.packageId}-${pkg.title}-${idx}`}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            padding: '0.5rem 0.65rem',
                            background: '#f8fafc',
                            borderRadius: '8px',
                          }}
                        >
                          <div>
                            <strong>{pkg.title}</strong>
                            <div style={{ color: '#64748b', fontSize: '0.75rem' }}>
                              كورسات جديدة: {numberFmt.format(pkg.coursesCount)} · جلسات منفذة:{' '}
                              {numberFmt.format(pkg.sessionsAttended)}
                            </div>
                          </div>
                          <strong style={{ color: '#047857' }}>
                            {formatPrice(pkg.collectedRevenue)}
                          </strong>
                        </div>
                      ))}
                    </div>
                  )}

                  {report.paymentMethodsBreakdown.length > 0 && (
                    <div style={{ marginTop: '0.75rem', paddingTop: '0.65rem', borderTop: '1px solid #e2e8f0' }}>
                      <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#475569', marginBottom: '0.4rem' }}>
                        طرق التحصيل (الأجهزة):
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                        {report.paymentMethodsBreakdown.map((pm) => (
                          <span
                            key={pm.method}
                            style={{
                              fontSize: '0.75rem',
                              background: '#f1f5f9',
                              padding: '0.25rem 0.55rem',
                              borderRadius: '999px',
                              fontWeight: 700,
                            }}
                          >
                            {PAYMENT_METHOD_LABELS[pm.method] || pm.method}: {formatPrice(pm.amount)} (
                            {numberFmt.format(pm.count)})
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Subscriptions & Expenses by Category */}
                <div
                  style={{
                    background: '#ffffff',
                    border: '1.5px solid #e2e8f0',
                    borderRadius: '14px',
                    padding: '1rem 1.15rem',
                  }}
                >
                  <h4 style={{ margin: '0 0 0.65rem 0', fontSize: '0.95rem', fontWeight: 800 }}>
                    الاشتراكات وتصنيف المصروفات
                  </h4>

                  {report.subscriptionsBreakdown.length > 0 ? (
                    <div style={{ marginBottom: '0.8rem', display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.82rem' }}>
                      {report.subscriptionsBreakdown.map((sub) => (
                        <div
                          key={sub.programId}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            background: '#ecfdf5',
                            padding: '0.45rem 0.65rem',
                            borderRadius: '8px',
                          }}
                        >
                          <span>
                            <strong>{sub.title}</strong> ({numberFmt.format(sub.count)} مشترك)
                          </span>
                          <strong style={{ color: '#047857' }}>{formatPrice(sub.revenue)}</strong>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div style={{ color: '#64748b', fontSize: '0.8rem', marginBottom: '0.7rem' }}>
                      لا توجد اشتراكات برامج جديدة في هذا الشهر.
                    </div>
                  )}

                  <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#475569', marginBottom: '0.4rem' }}>
                    توزيع المصروفات حسب الفئة:
                  </div>
                  {report.expensesByCategory.length === 0 ? (
                    <div style={{ color: '#64748b', fontSize: '0.8rem' }}>لا توجد مصروفات مسجلة.</div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.81rem' }}>
                      {report.expensesByCategory.map((cat) => (
                        <div
                          key={cat.category}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            padding: '0.4rem 0.6rem',
                            background: '#f8fafc',
                            borderRadius: '8px',
                          }}
                        >
                          <span>
                            {EXPENSE_CATEGORY_LABEL_MAP[cat.category as ExpenseCategory] || cat.category} (
                            {numberFmt.format(cat.count)})
                          </span>
                          <strong style={{ color: '#b45309' }}>{formatPrice(cat.amount)}</strong>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* 6. Monthly Budget Fixed Expenses Items */}
              {report.monthlyBudgetItems.length > 0 && (
                <div
                  style={{
                    background: '#ffffff',
                    border: '1.5px solid #e2e8f0',
                    borderRadius: '14px',
                    padding: '1rem 1.15rem',
                  }}
                >
                  <h4 style={{ margin: '0 0 0.65rem 0', fontSize: '0.95rem', fontWeight: 800 }}>
                    بنود الميزانية الشهرية (الإيجار، الفواتير، المصروفات الثابتة)
                  </h4>
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                      <thead>
                        <tr style={{ background: '#f8fafc', textAlign: 'right', color: '#475569' }}>
                          <th style={{ padding: '0.5rem', borderBottom: '1px solid #e2e8f0' }}>التاريخ</th>
                          <th style={{ padding: '0.5rem', borderBottom: '1px solid #e2e8f0' }}>البيان</th>
                          <th style={{ padding: '0.5rem', borderBottom: '1px solid #e2e8f0' }}>التصنيف</th>
                          <th style={{ padding: '0.5rem', borderBottom: '1px solid #e2e8f0' }}>المسجل</th>
                          <th style={{ padding: '0.5rem', borderBottom: '1px solid #e2e8f0' }}>المبلغ</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.monthlyBudgetItems.map((item) => (
                          <tr key={item.id}>
                            <td style={{ padding: '0.5rem', borderBottom: '1px solid #f1f5f9' }}>{item.date}</td>
                            <td style={{ padding: '0.5rem', borderBottom: '1px solid #f1f5f9', fontWeight: 700 }}>
                              {item.title}
                            </td>
                            <td style={{ padding: '0.5rem', borderBottom: '1px solid #f1f5f9' }}>
                              {EXPENSE_CATEGORY_LABEL_MAP[item.category] || item.category}
                            </td>
                            <td style={{ padding: '0.5rem', borderBottom: '1px solid #f1f5f9' }}>
                              {item.createdByName || '—'}
                            </td>
                            <td style={{ padding: '0.5rem', borderBottom: '1px solid #f1f5f9', fontWeight: 700, color: '#b45309' }}>
                              {formatPrice(item.amount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 6b. Patient Discounts & Free Visits During Month */}
              <ReportDiscountsSection
                title="حالات الخصم والمجانيات خلال الشهر"
                emptyText="لا توجد حالات خصم أو كشوفات مجانية مسجلة خلال هذا الشهر."
                discounts={report.discountsList || []}
                freeCount={m.freeVisitsCount ?? 0}
                discountedCount={m.discountedVisitsCount ?? 0}
                totalDiscountsAmount={m.totalDiscountsAmount ?? 0}
                showDateColumn
              />

              {/* 7. Daily Breakdown Table (السطور اليومية للشهر) */}
              <div
                style={{
                  background: '#ffffff',
                  border: '1.5px solid #e2e8f0',
                  borderRadius: '14px',
                  padding: '1rem 1.15rem',
                }}
              >
                <h4 style={{ margin: '0 0 0.7rem 0', fontSize: '0.96rem', fontWeight: 800 }}>
                  الجدول اليومي لحركة الشهر (السطور اليومية)
                </h4>
                {report.dailyBreakdown.length === 0 ? (
                  <div style={{ color: '#64748b', fontSize: '0.84rem' }}>
                    لا توجد حركة مسجلة في أيام هذا الشهر حتى الآن.
                  </div>
                ) : (
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                      <thead>
                        <tr style={{ background: '#f8fafc', textAlign: 'right', color: '#475569' }}>
                          <th style={{ padding: '0.5rem', borderBottom: '1px solid #e2e8f0', whiteSpace: 'nowrap' }}>اليوم</th>
                          <th style={{ padding: '0.5rem', borderBottom: '1px solid #e2e8f0', whiteSpace: 'nowrap' }}>الكشوفات</th>
                          <th style={{ padding: '0.5rem', borderBottom: '1px solid #e2e8f0', whiteSpace: 'nowrap' }}>دخل الكشوفات</th>
                          <th style={{ padding: '0.5rem', borderBottom: '1px solid #e2e8f0', whiteSpace: 'nowrap' }}>دخل الأجهزة</th>
                          <th style={{ padding: '0.5rem', borderBottom: '1px solid #e2e8f0', whiteSpace: 'nowrap' }}>اشتراكات</th>
                          <th style={{ padding: '0.5rem', borderBottom: '1px solid #e2e8f0', whiteSpace: 'nowrap' }}>InBody</th>
                          <th style={{ padding: '0.5rem', borderBottom: '1px solid #e2e8f0', whiteSpace: 'nowrap' }}>إجمالي الدخل</th>
                          <th style={{ padding: '0.5rem', borderBottom: '1px solid #e2e8f0', whiteSpace: 'nowrap' }}>المصروفات</th>
                          <th style={{ padding: '0.5rem', borderBottom: '1px solid #e2e8f0', whiteSpace: 'nowrap' }}>صافي اليوم</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.dailyBreakdown.map((d) => (
                          <tr key={d.date}>
                            <td style={{ padding: '0.48rem', borderBottom: '1px solid #f1f5f9', fontWeight: 700, whiteSpace: 'nowrap' }}>
                              {formatDayShort(d.date)}
                            </td>
                            <td style={{ padding: '0.48rem', borderBottom: '1px solid #f1f5f9', fontWeight: 700, whiteSpace: 'nowrap' }}>
                              {numberFmt.format(d.completedCount)}
                            </td>
                            <td style={{ padding: '0.48rem', borderBottom: '1px solid #f1f5f9', whiteSpace: 'nowrap' }}>
                              {formatPrice(d.appointmentsRevenue)}
                            </td>
                            <td style={{ padding: '0.48rem', borderBottom: '1px solid #f1f5f9', whiteSpace: 'nowrap' }}>
                              {formatPrice(d.deviceRevenue)}
                            </td>
                            <td style={{ padding: '0.48rem', borderBottom: '1px solid #f1f5f9', whiteSpace: 'nowrap' }}>
                              {formatPrice(d.subscriptionsRevenue)}
                            </td>
                            <td style={{ padding: '0.48rem', borderBottom: '1px solid #f1f5f9', whiteSpace: 'nowrap', color: '#0f766e' }}>
                              {formatPrice(d.inbodyRevenue ?? 0)}
                            </td>
                            <td style={{ padding: '0.48rem', borderBottom: '1px solid #f1f5f9', fontWeight: 700, whiteSpace: 'nowrap' }}>
                              {formatPrice(d.grossRevenue)}
                            </td>
                            <td style={{ padding: '0.48rem', borderBottom: '1px solid #f1f5f9', color: '#b45309', whiteSpace: 'nowrap' }}>
                              {formatPrice(d.drawerExpenses + d.budgetExpenses)}
                            </td>
                            <td
                              style={{
                                padding: '0.48rem',
                                borderBottom: '1px solid #f1f5f9',
                                fontWeight: 800,
                                whiteSpace: 'nowrap',
                                color: d.netRevenue >= 0 ? '#047857' : '#dc2626',
                              }}
                            >
                              {formatPrice(d.netRevenue)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr style={{ background: '#ecfdf5', fontWeight: 900, color: '#064e3b' }}>
                          <td style={{ padding: '0.6rem', whiteSpace: 'nowrap' }}>إجمالي الشهر</td>
                          <td style={{ padding: '0.6rem', whiteSpace: 'nowrap' }}>{numberFmt.format(m.completedTotal)} كشف</td>
                          <td style={{ padding: '0.6rem', whiteSpace: 'nowrap' }}>{formatPrice(m.clinicAppointmentsRevenue)}</td>
                          <td style={{ padding: '0.6rem', whiteSpace: 'nowrap' }}>{formatPrice(m.deviceSessionsCollectedRevenue)}</td>
                          <td style={{ padding: '0.6rem', whiteSpace: 'nowrap' }}>{formatPrice(m.subscriptionsCollectedRevenue)}</td>
                          <td style={{ padding: '0.6rem', whiteSpace: 'nowrap', color: '#0f766e' }}>{formatPrice(m.inbodyCollectedRevenue ?? 0)}</td>
                          <td style={{ padding: '0.6rem', whiteSpace: 'nowrap' }}>{formatPrice(m.grossRevenue)}</td>
                          <td style={{ padding: '0.6rem', color: '#b45309', whiteSpace: 'nowrap' }}>
                            {formatPrice(m.totalExpenses)}
                          </td>
                          <td style={{ padding: '0.6rem', whiteSpace: 'nowrap' }}>{formatPrice(m.netClinicIncome)}</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
              </div>

              {/* 8. Finalize & Notes */}
              <div
                style={{
                  background: '#ffffff',
                  border: '1.5px solid #e2e8f0',
                  borderRadius: '14px',
                  padding: '1rem 1.15rem',
                }}
              >
                <label
                  htmlFor="monthly-report-notes"
                  style={{ display: 'block', fontWeight: 800, fontSize: '0.88rem', marginBottom: '0.45rem' }}
                >
                  ملاحظات الدكتورة الختامية للشهر
                </label>
                <textarea
                  id="monthly-report-notes"
                  rows={2}
                  value={summaryNotes}
                  onChange={(e) => setSummaryNotes(e.target.value)}
                  placeholder="أضيفي أي ملاحظات محاسبية أو تشغيلية للشهر قبل الاعتماد..."
                  style={{
                    width: '100%',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    padding: '0.6rem 0.75rem',
                    fontFamily: 'inherit',
                    fontSize: '0.85rem',
                    resize: 'vertical',
                  }}
                />
                {actionError && (
                  <div style={{ color: '#dc2626', fontSize: '0.82rem', marginTop: '0.45rem' }}>
                    {actionError}
                  </div>
                )}
                <div
                  className="eod-no-print"
                  style={{
                    marginTop: '0.75rem',
                    display: 'flex',
                    justifyContent: 'flex-end',
                    gap: '0.6rem',
                  }}
                >
                  <button
                    type="button"
                    disabled={finalizing}
                    onClick={handleFinalize}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.45rem',
                      padding: '0.6rem 1.15rem',
                      borderRadius: '10px',
                      border: 'none',
                      background: '#059669',
                      color: '#ffffff',
                      fontWeight: 800,
                      fontSize: '0.86rem',
                      cursor: 'pointer',
                    }}
                  >
                    <Lock size={15} />
                    <span>
                      {finalizing
                        ? 'جارٍ الاعتماد...'
                        : report.status === 'final'
                          ? 'تحديث واعتماد الشهر'
                          : 'اعتماد وإغلاق التقرير الشهري'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
