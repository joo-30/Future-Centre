import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  isDirectorRole,
  type ExpenseCategory,
  type ExpenseFundingSource,
  type ExpensePublic,
} from '@future/shared';
import {
  Building2,
  Coffee,
  Download,
  FileSpreadsheet,
  HeartHandshake,
  Package,
  Pencil,
  Plus,
  Printer,
  Receipt,
  Search,
  Tag,
  Trash2,
  Truck,
  UserCheck,
  Wallet,
  Wrench,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useMemo, useState } from 'react';
import { DatePicker } from '../../../components/forms/DatePicker';
import { useAuth } from '../../../components/Auth';
import { ErrorState, Loading } from '../../../components/ui';
import { formatPrice } from '../../../lib/api';
import { adminApi } from '../../../lib/portal-api';
import { AdminFilterDropdown } from '../components/AdminFilterDropdown';
import { DailyZakatCard } from '../components/DailyZakatCard';
import {
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_LABEL_MAP,
  ExpensesDrawerModal,
  FUNDING_SOURCE_LABEL_MAP,
  formatBillingMonthLabel,
} from '../components/ExpensesDrawerModal';
import { MonthlyReportModal } from '../reports/MonthlyReportModal';
import { InBodyCollectionModal } from '../components/InBodyCollectionModal';

type PresetRange = 'today' | '7d' | 'this_month' | '1m' | '2m' | '3m' | 'custom';

const CATEGORY_COLORS: Record<ExpenseCategory, string> = {
  hospitality: '#064e3b',
  transport: '#0ea5e9',
  supplies: '#10b981',
  maintenance: '#f59e0b',
  rent_utilities: '#2563eb',
  zakat: '#0f766e',
  other: '#64748b',
};

export function getExpenseCategoryIcon(category: ExpenseCategory, size = 17): ReactNode {
  switch (category) {
    case 'transport':
      return <Truck size={size} />;
    case 'hospitality':
      return <Coffee size={size} />;
    case 'supplies':
      return <Package size={size} />;
    case 'maintenance':
      return <Wrench size={size} />;
    case 'rent_utilities':
      return <Building2 size={size} />;
    case 'zakat':
      return <HeartHandshake size={size} />;
    default:
      return <Receipt size={size} />;
  }
}

const ARABIC_WEEKDAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const ARABIC_MONTH_NAMES = [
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

function formatArabicDayGroupHeading(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!m) return isoDate;
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  const weekday = ARABIC_WEEKDAYS[dt.getUTCDay()] || '';
  const monthName = ARABIC_MONTH_NAMES[dt.getUTCMonth()] || m[2];
  return `${weekday} • ${dt.getUTCDate()} ${monthName} ${dt.getUTCFullYear()}`;
}

function formatArabicCountWord(count: number): string {
  if (count === 1) return 'بند واحد';
  if (count === 2) return 'بندان';
  if (count <= 10) return `${count} بنود`;
  return `${count} بند`;
}

function cairoTodayIso(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function shiftDays(iso: string, deltaDays: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function shiftMonths(iso: string, deltaMonths: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + deltaMonths, d));
  return dt.toISOString().slice(0, 10);
}

function computePresetBounds(preset: PresetRange, customStart: string, customEnd: string) {
  const today = cairoTodayIso();
  switch (preset) {
    case 'today':
      return { startDate: today, endDate: today, label: 'اليوم' };
    case '7d':
      return { startDate: shiftDays(today, -6), endDate: today, label: 'آخر 7 أيام' };
    case 'this_month':
      return { startDate: today.slice(0, 8) + '01', endDate: today, label: 'هذا الشهر' };
    case '1m':
      return { startDate: shiftMonths(today, -1), endDate: today, label: 'آخر شهر' };
    case '2m':
      return { startDate: shiftMonths(today, -2), endDate: today, label: 'آخر شهرين' };
    case '3m':
      return { startDate: shiftMonths(today, -3), endDate: today, label: 'آخر 3 شهور' };
    case 'custom': {
      const s = customStart || today.slice(0, 8) + '01';
      const e = customEnd || today;
      return s <= e
        ? { startDate: s, endDate: e, label: `من ${s} إلى ${e}` }
        : { startDate: e, endDate: s, label: `من ${e} إلى ${s}` };
    }
  }
}

const PRESETS: { id: PresetRange; label: string }[] = [
  { id: 'today', label: 'اليوم' },
  { id: '7d', label: 'آخر 7 أيام' },
  { id: 'this_month', label: 'هذا الشهر' },
  { id: '1m', label: 'آخر شهر' },
  { id: '2m', label: 'آخر شهرين' },
  { id: '3m', label: 'آخر 3 شهور' },
  { id: 'custom', label: 'فترة مخصصة' },
];

export function AdminExpenses() {
  const { user } = useAuth();
  const isDirector = isDirectorRole(user?.role);
  const queryClient = useQueryClient();
  const today = cairoTodayIso();

  const [preset, setPreset] = useState<PresetRange>(isDirector ? '1m' : 'today');
  const [customStart, setCustomStart] = useState(today.slice(0, 8) + '01');
  const [customEnd, setCustomEnd] = useState(today);
  const [categoryFilter, setCategoryFilter] = useState<ExpenseCategory | ''>('');
  const [sourceFilter, setSourceFilter] = useState<ExpenseFundingSource | ''>('');
  const [staffFilter, setStaffFilter] = useState('');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [inbodyCollectionOpen, setInbodyCollectionOpen] = useState(false);
  const [monthlyReportOpen, setMonthlyReportOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<ExpensePublic | null>(null);

  const effectivePreset: PresetRange = isDirector ? preset : 'today';
  const effectiveCategory = !isDirector && categoryFilter === 'rent_utilities' ? '' : categoryFilter;
  const effectiveSource: ExpenseFundingSource | '' = isDirector ? sourceFilter : 'daily_drawer';

  const bounds = useMemo(
    () => computePresetBounds(effectivePreset, customStart, customEnd),
    [effectivePreset, customStart, customEnd],
  );

  const expensesQuery = useQuery({
    queryKey: [
      'admin',
      'expenses',
      'ledger',
      bounds.startDate,
      bounds.endDate,
      effectiveCategory,
      effectiveSource,
      staffFilter,
      search.trim(),
    ],
    queryFn: () =>
      adminApi.expenses({
        startDate: bounds.startDate,
        endDate: bounds.endDate,
        category: effectiveCategory,
        fundingSource: effectiveSource,
        createdByName: staffFilter || undefined,
        search: search.trim() || undefined,
      }),
  });

  const deleteMutation = useMutation({
    mutationFn: adminApi.deleteExpense,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'expenses'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'analytics'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'daily-report'] });
    },
  });

  const expenses = expensesQuery.data?.expenses || [];
  const summary = expensesQuery.data?.summary;

  const staffOptions = useMemo(() => {
    const names = new Set<string>();
    for (const item of expenses) {
      if (item.createdByName?.trim()) names.add(item.createdByName.trim());
    }
    if (staffFilter) names.add(staffFilter);
    return [...names].map((n) => ({
      value: n,
      label: n,
      subtitle: 'عرض المصروفات المسجلة بواسطته',
      dotColor: '#064e3b',
    }));
  }, [expenses, staffFilter]);

  // Group transactions cleanly by date for Concept B Daily Timeline Statement
  const { groupedByDay, drawerItemsCount, budgetItemsCount } = useMemo(() => {
    const dayMap = new Map<string, { date: string; total: number; items: ExpensePublic[] }>();
    let drawerCnt = 0;
    let budgetCnt = 0;

    for (const item of expenses) {
      if (item.fundingSource === 'monthly_budget') budgetCnt += 1;
      else drawerCnt += 1;

      const existingGroup = dayMap.get(item.date);
      if (existingGroup) {
        existingGroup.items.push(item);
        existingGroup.total += item.amount;
      } else {
        dayMap.set(item.date, { date: item.date, total: item.amount, items: [item] });
      }
    }

    return {
      groupedByDay: [...dayMap.values()],
      drawerItemsCount: drawerCnt,
      budgetItemsCount: budgetCnt,
    };
  }, [expenses]);

  const handleExportCsv = () => {
    const header = [
      'التاريخ',
      'البيان / السبب',
      'الشهر المستحق',
      'التصنيف',
      'مصدر الخصم',
      'المبلغ (ج.م)',
      'بواسطة',
    ];
    const rows = expenses.map((item) => [
      item.date,
      `"${(item.title || '').replace(/"/g, '""')}"`,
      item.billingMonth ? `"${formatBillingMonthLabel(item.billingMonth)}"` : '—',
      EXPENSE_CATEGORY_LABEL_MAP[item.category] || 'أخرى',
      FUNDING_SOURCE_LABEL_MAP[item.fundingSource || 'daily_drawer'],
      String(item.amount),
      `"${(item.createdByName || '').replace(/"/g, '""')}"`,
    ]);
    if (summary) {
      rows.push([]);
      rows.push(['إجمالي الإيراد للفترة', '', '', '', '', String(summary.periodGrossRevenue), '']);
      rows.push(['إجمالي المصروفات', '', '', '', '', String(summary.totalAmount), '']);
      rows.push(['من درج اليوم', '', '', '', '', String(summary.drawerAmount), '']);
      if (isDirector) {
        rows.push(['من الميزانية الشهرية', '', '', '', '', String(summary.budgetAmount), '']);
      }
      rows.push(['صافي الدخل', '', '', '', '', String(summary.periodNetRevenue), '']);
    }
    const csv = '\uFEFF' + [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `clinic-expenses-${bounds.startDate}-to-${bounds.endDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="expenses-ledger-page" dir="rtl" aria-labelledby="expenses-ledger-title">
      {/* Print-Only Header */}
      <div className="expenses-print-header">
        <div>
          <strong>مركز المستقبل للتغذية العلاجية والتخسيس — د. رنا ياسر الشوري</strong>
          <p>مستند كشف المصروفات وصافي الإيرادات</p>
        </div>
        <div>
          <span>الفترة: {bounds.label}</span>
          <span>
            من {bounds.startDate} إلى {bounds.endDate}
          </span>
        </div>
      </div>

      {/* Page Header */}
      <header className="expenses-ledger-header no-print">
        <div>
          <span className="expenses-ledger-kicker">
            <FileSpreadsheet size={14} />
            سجل المستندات والمصروفات المالية
          </span>
          <h1 id="expenses-ledger-title">سجل المصروفات والخزنة</h1>
          <p>
            {isDirector
              ? 'مراجعة كاملة لجميع نثريات الدرج، الإيجار والفواتير الشهرية، وصافي دخل العيادة عبر فترات متعددة'
              : 'تسجيل ومراجعة مصروفات درج اليوم فقط (يوم بيوم) — الميزانية والتقارير الشهرية مخصصة للدكتورة'}
          </p>
        </div>

        <div className="expenses-ledger-top-actions">
          <button
            type="button"
            className="exp-ledger-btn is-outline"
            onClick={() => setInbodyCollectionOpen(true)}
          >
            <Tag size={15} />
            <span>تحصيل InBody</span>
          </button>
          {isDirector && (
            <button
              type="button"
              className="exp-ledger-btn is-outline"
              onClick={() => setMonthlyReportOpen(true)}
            >
              <FileSpreadsheet size={15} />
              <span>التقرير الشهري</span>
            </button>
          )}
          <button
            type="button"
            className="exp-ledger-btn is-outline"
            onClick={handleExportCsv}
            disabled={expenses.length === 0}
          >
            <Download size={15} />
            <span>تصدير Excel</span>
          </button>
          <button
            type="button"
            className="exp-ledger-btn is-outline"
            onClick={() => window.print()}
          >
            <Printer size={15} />
            <span>طباعة كشف</span>
          </button>
          <button
            type="button"
            className="exp-ledger-btn is-primary"
            onClick={() => {
              setEditingExpense(null);
              setModalOpen(true);
            }}
          >
            <Plus size={16} />
            <span>تسجيل مصروف جديد</span>
          </button>
        </div>
      </header>

      {/* Timeframe Presets & Filters */}
      <div className="expenses-ledger-filters-card no-print">
        {isDirector ? (
          <>
            <div className="expenses-preset-pills" role="radiogroup" aria-label="الفترة الزمنية">
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`exp-preset-pill ${preset === p.id ? 'is-active' : ''}`}
                  onClick={() => setPreset(p.id)}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {preset === 'custom' && (
              <div className="expenses-custom-range-row">
                <div className="exp-custom-range-field">
                  <span>من تاريخ:</span>
                  <DatePicker value={customStart} onChange={setCustomStart} portal />
                </div>
                <div className="exp-custom-range-field">
                  <span>إلى تاريخ:</span>
                  <DatePicker value={customEnd} onChange={setCustomEnd} portal />
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="expenses-preset-pills" aria-label="نطاق العرض اليومي">
            <span className="exp-preset-pill is-active">مصروفات اليوم فقط ({today})</span>
          </div>
        )}

        <div className="expenses-filter-controls-row">
          <div className="exp-search-box ">
            <Search size={15} />
            <input
              type="search"
              placeholder="ابحثي بالبيان أو اسم الموظف (مثلاً: قهوة، مستلزمات، سارة...)"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <AdminFilterDropdown
            value={effectiveCategory}
            onChange={(val) => setCategoryFilter(val as ExpenseCategory | '')}
            allLabel="كل التصنيفات"
            headerLabel="تصفية حسب التصنيف"
            icon={<Tag size={15} />}
            fullWidth
            options={EXPENSE_CATEGORIES.filter(
              (cat) => isDirector || cat.id !== 'rent_utilities',
            ).map((cat) => ({
              value: cat.id,
              label: cat.label,
              subtitle: cat.hint,
              dotColor: CATEGORY_COLORS[cat.id] || '#047857',
            }))}
          />

          <button
            type="button"
            className="exp-ledger-btn is-outline"
            onClick={() => setInbodyCollectionOpen(true)}
          >
            <Tag size={15} />
            <span>تحصيل InBody</span>
          </button>
          {isDirector && (
            <AdminFilterDropdown
              value={sourceFilter}
              onChange={(val) => setSourceFilter(val as ExpenseFundingSource | '')}
              allLabel="كل مصادر الخصم"
              headerLabel="تصفية حسب مصدر الخصم"
              icon={<Wallet size={15} />}
              fullWidth
              options={[
                {
                  value: 'daily_drawer',
                  label: 'درج اليوم (إيراد اليوم)',
                  subtitle: 'مخصوم مباشرة من الكشوفات اليومية',
                  dotColor: '#047857',
                },
                {
                  value: 'monthly_budget',
                  label: 'الميزانية الشهرية / الخزنة',
                  subtitle: 'الإيجار والفواتير والمصروفات العامة',
                  dotColor: '#1d4ed8',
                },
              ]}
            />
          )}

          <AdminFilterDropdown
            value={staffFilter}
            onChange={setStaffFilter}
            allLabel="كل المسجِّلين"
            headerLabel="تصفية حسب اسم المسجِّل"
            icon={<UserCheck size={15} />}
            fullWidth
            options={staffOptions}
          />
        </div>
      </div>

      {expensesQuery.isPending ? (
        <Loading label="جاري تحميل سجل المصروفات والإيرادات..." />
      ) : expensesQuery.isError ? (
        <ErrorState
          message={expensesQuery.error?.message || 'تعذر تحميل سجل المصروفات.'}
          onRetry={() => void expensesQuery.refetch()}
        />
      ) : (
        <>
          {/* Daily Zakat Auto-Calculated Settlement Banner */}
          <DailyZakatCard date={bounds.startDate === bounds.endDate ? bounds.startDate : today} />

          {/* Concept B: Stripe-Style Open Metrics Band + Integrated Category Ratio Strip */}
          {(() => {
            const isSingleDayView = bounds.startDate === bounds.endDate;
            const deductedAmount = isSingleDayView
              ? summary?.drawerAmount || 0
              : summary?.totalAmount || 0;
            return (
              <div className="exp-open-band">
                <div className="exp-open-numbers-row">
                  <div className="exp-hero-num-block">
                    <small>
                      {isSingleDayView
                        ? `صافي درج العيادة (${bounds.label})`
                        : `صافي دخل العيادة (${bounds.label})`}
                    </small>
                    <strong>{formatPrice(summary?.periodNetRevenue || 0)} ج.م</strong>
                    <span className={(summary?.uncoveredDeficit || 0) > 0 ? 'is-warn' : ''}>
                      {(summary?.uncoveredDeficit || 0) > 0
                        ? `فارق مغطى من الخزنة: ${formatPrice(summary?.uncoveredDeficit || 0)} ج.م`
                        : isSingleDayView
                          ? `بعد خصم ${formatPrice(deductedAmount)} ج.م من درج اليوم${isDirector && (summary?.budgetAmount || 0) > 0 ? ` (${formatPrice(summary?.budgetAmount || 0)} ج.م ميزانية شهرية لا تُخصم من الدرج)` : ''}`
                          : `بعد خصم ${formatPrice(deductedAmount)} ج.م مصروفات (درج + ميزانية شهرية)`}
                    </span>
                  </div>

                  <div className="exp-sub-num-block">
                    <small>إجمالي الإيراد المحصّل</small>
                    <strong>{formatPrice(summary?.periodGrossRevenue || 0)} ج.م</strong>
                    <span>
                      {isSingleDayView
                        ? `بتاريخ ${bounds.startDate}`
                        : `من ${bounds.startDate} إلى ${bounds.endDate}`}
                    </span>
                  </div>

                  <div className="exp-sub-num-block">
                    <small>مصروفات درج اليوم</small>
                    <strong className="is-rose">
                      {formatPrice(summary?.drawerAmount || 0)} ج.م
                    </strong>
                    <span>{formatArabicCountWord(drawerItemsCount)} من الإيراد اليومي</span>
                  </div>

                  <button
            type="button"
            className="exp-ledger-btn is-outline"
            onClick={() => setInbodyCollectionOpen(true)}
          >
            <Tag size={15} />
            <span>تحصيل InBody</span>
          </button>
          {isDirector && (
                    <div className="exp-sub-num-block">
                      <small>الميزانية الشهرية / الإيجار</small>
                      <strong className="is-blue">
                        {formatPrice(summary?.budgetAmount || 0)} ج.م
                      </strong>
                      <span>{formatArabicCountWord(budgetItemsCount)} من الخزنة العامة</span>
                    </div>
                  )}
                </div>

                {summary && summary.byCategory.length > 0 && summary.totalAmount > 0 && (
                  <div className="exp-ratio-bar-wrap">
                    <span className="exp-ratio-title">توزيع الصرف:</span>
                    <div className="exp-ratio-track" aria-label="توزيع المصروفات حسب البند">
                      {summary.byCategory.map((catStat) => {
                        const pct = (catStat.amount / summary.totalAmount) * 100;
                        return (
                          <div
                            key={catStat.category}
                            className="exp-ratio-slice"
                            style={{
                              width: `${Math.max(pct, 2)}%`,
                              backgroundColor: CATEGORY_COLORS[catStat.category] || '#64748b',
                            }}
                            title={`${EXPENSE_CATEGORY_LABEL_MAP[catStat.category]}: ${formatPrice(catStat.amount)} ج.م`}
                          />
                        );
                      })}
                    </div>
                    <div className="exp-ratio-legend">
                      {summary.byCategory.map((catStat) => {
                        const pct = Math.round((catStat.amount / summary.totalAmount) * 100);
                        return (
                          <span key={catStat.category} className="exp-ratio-legend-item">
                            <i
                              className="exp-ratio-dot"
                              style={{
                                backgroundColor: CATEGORY_COLORS[catStat.category] || '#64748b',
                              }}
                            />
                            {EXPENSE_CATEGORY_LABEL_MAP[catStat.category]} {pct}% (
                            {formatPrice(catStat.amount)} ج.م)
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Concept B: Grouped Daily Statement Feed */}
          {groupedByDay.length === 0 ? (
            <div className="expenses-empty-box">
              لا توجد مصروفات مطابقة للفترة أو الفلاتر المختارة.
            </div>
          ) : (
            <div className="exp-day-groups-stack">
              {groupedByDay.map((dayGroup) => (
                <section key={dayGroup.date} className="exp-day-group">
                  <header className="exp-day-group-head">
                    <span className="exp-day-group-title">
                      {formatArabicDayGroupHeading(dayGroup.date)} (
                      {formatArabicCountWord(dayGroup.items.length)})
                    </span>
                    <span className="exp-day-group-total">
                      إجمالي اليوم: - {formatPrice(dayGroup.total)} ج.م
                    </span>
                  </header>

                  <div className="exp-day-tx-list">
                    {dayGroup.items.map((item) => (
                      <div key={item.id} className="exp-day-tx-row">
                        <div className="exp-day-tx-right">
                          <div className={`exp-tx-icon-box cat-${item.category}`}>
                            {getExpenseCategoryIcon(item.category, 17)}
                          </div>
                          <div className="exp-day-tx-info">
                            <div className="exp-day-tx-title-line">
                              <strong>{item.title}</strong>
                              {item.billingMonth && (
                                <span className="expense-month-badge">
                                  {formatBillingMonthLabel(item.billingMonth)}
                                </span>
                              )}
                            </div>
                            <span className="exp-day-tx-meta">
                              {EXPENSE_CATEGORY_LABEL_MAP[item.category] || 'أخرى'} • سُجّل بواسطة:{' '}
                              <b>{item.createdByName || 'إدارة العيادة'}</b>
                            </span>
                          </div>
                        </div>

                        <div className="exp-day-tx-left">
                          <span
                            className={`expense-source-pill ${
                              item.fundingSource === 'monthly_budget' ? 'is-budget' : 'is-drawer'
                            }`}
                          >
                            {FUNDING_SOURCE_LABEL_MAP[item.fundingSource || 'daily_drawer']}
                          </span>
                          <strong className="exp-day-tx-amount">
                            - {formatPrice(item.amount)} ج.م
                          </strong>
                          <button
            type="button"
            className="exp-ledger-btn is-outline"
            onClick={() => setInbodyCollectionOpen(true)}
          >
            <Tag size={15} />
            <span>تحصيل InBody</span>
          </button>
          {isDirector && (
                            <div className="expense-row-actions no-print">
                              <button
                                type="button"
                                className="expense-row-edit"
                                title="تعديل المصروف"
                                onClick={() => {
                                  setEditingExpense(item);
                                  setModalOpen(true);
                                }}
                              >
                                <Pencil size={15} />
                              </button>
                              <button
                                type="button"
                                className="expense-row-delete"
                                title="حذف المصروف"
                                disabled={deleteMutation.isPending}
                                onClick={() => {
                                  if (
                                    !window.confirm(
                                      `هل أنت متأكد من حذف مصروف "${item.title}" (${formatPrice(item.amount)} ج.م)؟`,
                                    )
                                  ) {
                                    return;
                                  }
                                  deleteMutation.mutate(item.id);
                                }}
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}
        </>
      )}

      <ExpensesDrawerModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingExpense(null);
        }}
        editingExpense={editingExpense}
        defaultDate={today}
        startDate={bounds.startDate}
        endDate={bounds.endDate}
        periodLabel={bounds.label}
      />
      {isDirector && (
        <MonthlyReportModal
          open={monthlyReportOpen}
          onClose={() => setMonthlyReportOpen(false)}
          initialMonth={bounds.endDate.slice(0, 7)}
        />
      )}
      <InBodyCollectionModal
        open={inbodyCollectionOpen}
        onClose={() => setInbodyCollectionOpen(false)}
        initialDate={today}
      />
    </section>
  );
}
