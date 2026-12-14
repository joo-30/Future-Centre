import { CalendarCheck2, CheckCircle2, Flame, TrendingUp, Users } from 'lucide-react';
import type { DayCapacityStat } from '../../../lib/portal-api';

export const RANGE_OPTIONS = [
  { label: 'آخر يوم (اليوم)', days: 1 },
  { label: 'آخر أسبوع', days: 7 },
  { label: 'آخر 10 أيام', days: 10 },
  { label: '14 يوماً', days: 14 },
  { label: 'شهر (30 يوماً)', days: 30 },
  { label: 'آخر 100 يوم', days: 100 },
];

interface CapacityAnalyticsChartsProps {
  upcomingDays: DayCapacityStat[];
  activeDate?: string;
  onSelectDate?: (date: string) => void;
  maxPatientsDefault?: number;
  onEditDate?: (date: string) => void;
  forecastDays?: number;
  onRangeChange?: (days: number) => void;
}

export function CapacityAnalyticsCharts({ upcomingDays }: CapacityAnalyticsChartsProps) {
  const openDays = upcomingDays.filter((d) => d.isOpen);
  const totalBooked = openDays.reduce((acc, d) => acc + d.bookedCount, 0);
  const totalLimit = openDays.reduce((acc, d) => acc + d.limit, 0);
  const totalRemaining = openDays.reduce((acc, d) => acc + d.remaining, 0);
  const avgOccupancy = totalLimit > 0 ? Math.round((totalBooked / totalLimit) * 100) : 0;
  const fullDays = openDays.filter((d) => d.isFull).length;
  const busyDays = openDays.filter((d) => d.percent >= 70 && !d.isFull).length;
  const lightDays = openDays.filter((d) => d.percent < 70).length;

  return (
    <div className="capacity-analytics-container">
      {/* Section Header */}
      <div className="cac-header">
        <div className="cac-title-group">
          <h3 className="cac-title">الرؤية التحليلية وتوزيع حركة إقبال العيادة</h3>
          <p className="cac-subtitle">
            ملخص سريع لتوزيع الحالات المحجوزة والمقاعد المتاحة وسقف السعة اليومية لضمان جودة الكشف
          </p>
        </div>

        {/* Global Occupancy Ring Badge */}
        <div className="cac-global-badge">
          <div className="cac-ring-wrap">
            <svg viewBox="0 0 36 36" className="cac-circular-chart">
              <path
                className="cac-circle-bg"
                d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
              />
              <path
                className="cac-circle"
                strokeDasharray={`${avgOccupancy}, 100`}
                d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
              />
            </svg>
            <span className="cac-ring-number">{avgOccupancy}%</span>
          </div>
          <div className="cac-ring-meta">
            <strong>معدل الإشغال العام</strong>
            <small>
              {totalBooked} مريض من {totalLimit} مقعد متاح
            </small>
          </div>
        </div>
      </div>

      {/* 4 KPI Metric Cards */}
      <div className="cac-kpi-grid">
        <div className="cac-kpi-card">
          <div className="kpi-top">
            <span className="kpi-lbl">إجمالي الحجوزات المؤكدة</span>
            <span className="kpi-icon bg-forest-light text-forest">
              <Users size={16} />
            </span>
          </div>
          <strong className="kpi-val text-forest">
            {totalBooked} <small>مريض مؤكد</small>
          </strong>
          <span className="kpi-subtext">في {openDays.length} يوم عمل مسجل</span>
        </div>

        <div className="cac-kpi-card">
          <div className="kpi-top">
            <span className="kpi-lbl">المقاعد الشاغرة المتاحة</span>
            <span className="kpi-icon bg-emerald-light text-emerald">
              <CheckCircle2 size={16} />
            </span>
          </div>
          <strong className="kpi-val text-emerald">
            {totalRemaining} <small>مقعد شاغر</small>
          </strong>
          <span className="kpi-subtext">سعة كافية لاستقبال مرضى جدد</span>
        </div>

        <div className="cac-kpi-card">
          <div className="kpi-top">
            <span className="kpi-lbl">أيام الذروة المكتملة</span>
            <span className="kpi-icon bg-amber-light text-amber">
              <Flame size={16} />
            </span>
          </div>
          <strong className="kpi-val text-gold">
            {fullDays} <small>أيام مكتملة</small>
          </strong>
          <span className="kpi-subtext">{busyDays} أيام قاربت على الاكتمال</span>
        </div>

        <div className="cac-kpi-card">
          <div className="kpi-top">
            <span className="kpi-lbl">متوسط الكشوفات اليومية</span>
            <span className="kpi-icon bg-blue-light text-blue">
              <TrendingUp size={16} />
            </span>
          </div>
          <strong className="kpi-val text-forest">
            {openDays.length > 0 ? (totalBooked / openDays.length).toFixed(1) : 0}{' '}
            <small>حالة/يوم</small>
          </strong>
          <span className="kpi-subtext">معدل صحي ومريح للعيادة</span>
        </div>
      </div>

      {/* Bottom Insights Bar */}
      <div className="cac-insights-row">
        <div className="insight-chip">
          <span className="ic-dot is-light" />
          <span>
            أيام هادئة ومتاحة بالكامل: <strong>{lightDays} يوم</strong>
          </span>
        </div>
        <div className="insight-chip">
          <span className="ic-dot is-busy" />
          <span>
            أيام إقبال نشط (&gt; 70%): <strong>{busyDays} يوم</strong>
          </span>
        </div>
        <div className="insight-chip">
          <span className="ic-dot is-full" />
          <span>
            أيام بلغت الذروة (مكتملة): <strong>{fullDays} يوم</strong>
          </span>
        </div>
        <div className="insight-chip" style={{ marginLeft: 'auto' }}>
          <CalendarCheck2 size={13} className="text-forest" />
          <span>المدى المعروض: {upcomingDays.length} يوم</span>
        </div>
      </div>
    </div>
  );
}
