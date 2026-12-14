import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  isDirectorRole,
  type ExpenseCategory,
  type ExpenseFundingSource,
  type ExpensePublic,
} from '@future/shared';
import {
  AlertTriangle,
  Building2,
  CalendarRange,
  Check,
  Coffee,
  HeartHandshake,
  Package,
  Pencil,
  Plus,
  Receipt,
  Truck,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../../components/Auth';
import { DatePicker } from '../../../components/forms/DatePicker';
import { formatPrice } from '../../../lib/api';
import { adminApi } from '../../../lib/portal-api';
import { AdminFilterDropdown } from './AdminFilterDropdown';
import { DailyZakatCard } from './DailyZakatCard';
import { StaffRecorderField, getInitialStaffName, saveStaffToHistory } from './StaffRecorderField';

export const EXPENSE_CATEGORIES: { id: ExpenseCategory; label: string; hint: string }[] = [
  { id: 'supplies', label: 'مستلزمات عيادة', hint: 'أدوات، مناديل، تعقيم...' },
  { id: 'hospitality', label: 'ضيافة', hint: 'قهوة، شاي، مياه...' },
  { id: 'maintenance', label: 'صيانة', hint: 'تكييف، سباكة، أجهزة...' },
  { id: 'transport', label: 'مواصلات', hint: 'مشاوير، توصيل، شحن...' },
  {
    id: 'rent_utilities',
    label: 'الإيجار والفواتير الشهرية',
    hint: 'إيجار العيادة، كهرباء، مياه، نت...',
  },
  { id: 'zakat', label: 'الزكاة', hint: 'استقطاع يومي لكل حالة مكتملة...' },
  { id: 'other', label: 'نثريات أخرى', hint: 'أوراق، فواتير بسيطة...' },
];

export const EXPENSE_CATEGORY_LABEL_MAP: Record<ExpenseCategory, string> = {
  supplies: 'مستلزمات عيادة',
  hospitality: 'ضيافة',
  maintenance: 'صيانة',
  transport: 'مواصلات',
  rent_utilities: 'الإيجار والفواتير الشهرية',
  zakat: 'الزكاة',
  other: 'نثريات أخرى',
};

function renderModalCatIcon(category: ExpenseCategory): ReactNode {
  switch (category) {
    case 'transport':
      return <Truck size={14} />;
    case 'hospitality':
      return <Coffee size={14} />;
    case 'supplies':
      return <Package size={14} />;
    case 'maintenance':
      return <Wrench size={14} />;
    case 'rent_utilities':
      return <Building2 size={14} />;
    case 'zakat':
      return <HeartHandshake size={14} />;
    default:
      return <Receipt size={14} />;
  }
}

export const FUNDING_SOURCE_LABEL_MAP: Record<ExpenseFundingSource, string> = {
  daily_drawer: 'درج اليوم',
  monthly_budget: 'الميزانية الشهرية',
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

const MONTHLY_QUICK_TITLES = [
  'إيجار العيادة',
  'فاتورة كهرباء',
  'فاتورة مياه',
  'اشتراك إنترنت',
  'نظافة وصيانة شهرية',
];

export function formatBillingMonthLabel(ym?: string): string {
  if (!ym || !/^\d{4}-(0[1-9]|1[0-2])$/.test(ym)) return '';
  const [y, m] = ym.split('-').map(Number);
  return `عن شهر ${m} (${ARABIC_MONTHS[m - 1]} ${y})`;
}

function shiftYearMonth(baseIsoDate: string, deltaMonths: number): string {
  const ym = (baseIsoDate || todayCairoIso()).slice(0, 7);
  const [y, m] = ym.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + deltaMonths, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

function todayCairoIso() {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export interface ExpensesDrawerModalProps {
  open: boolean;
  onClose: () => void;
  defaultDate?: string;
  startDate?: string;
  endDate?: string;
  periodLabel?: string;
  grossRevenue?: number;
  editingExpense?: ExpensePublic | null;
}

export function ExpensesDrawerModal({
  open,
  onClose,
  defaultDate,
  endDate,
  editingExpense = null,
}: ExpensesDrawerModalProps) {
  const { user } = useAuth();
  const isDirector = isDirectorRole(user?.role);
  const queryClient = useQueryClient();
  const todayIso = todayCairoIso();
  const initialDate = isDirector ? defaultDate || endDate || todayIso : todayIso;

  const [category, setCategory] = useState<ExpenseCategory>('supplies');
  const [fundingSource, setFundingSource] = useState<ExpenseFundingSource>('daily_drawer');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(initialDate);
  const [billingMonth, setBillingMonth] = useState(initialDate.slice(0, 7));
  const [staffName, setStaffName] = useState(() => getInitialStaffName(user?.name || ''));
  const [errorMsg, setErrorMsg] = useState('');

  const populateFormFromExpense = (item: ExpensePublic) => {
    setCategory(
      !isDirector && item.category === 'rent_utilities' ? 'other' : item.category,
    );
    setFundingSource(isDirector ? item.fundingSource || 'daily_drawer' : 'daily_drawer');
    setTitle(item.title);
    setAmount(String(item.amount));
    setDate(isDirector ? item.date : todayIso);
    setBillingMonth(item.billingMonth || item.date.slice(0, 7));
    setStaffName(item.createdByName || getInitialStaffName(user?.name || ''));
    setErrorMsg('');
  };

  useEffect(() => {
    if (open) {
      if (editingExpense) {
        populateFormFromExpense(editingExpense);
      } else {
        const nextDate = isDirector ? defaultDate || endDate || todayIso : todayIso;
        setCategory('supplies');
        setFundingSource('daily_drawer');
        setTitle('');
        setAmount('');
        setDate(nextDate);
        setBillingMonth(nextDate.slice(0, 7));
        setStaffName((prev) => prev.trim() || getInitialStaffName(user?.name || ''));
        setErrorMsg('');
      }
    }
  }, [open, editingExpense, defaultDate, endDate, user?.name, isDirector, todayIso]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const balanceQuery = useQuery({
    queryKey: ['admin', 'expenses', 'balance', date],
    queryFn: () => adminApi.expenseBalance(date),
    enabled: open && Boolean(date),
  });

  // Fetch recent rent/utilities to detect duplicate month payment
  const rentHistoryQuery = useQuery({
    queryKey: ['admin', 'expenses', 'rent-check', billingMonth],
    queryFn: () =>
      adminApi.expenses({
        startDate: shiftYearMonth(date, -4) + '-01',
        endDate: shiftYearMonth(date, 2) + '-28',
        category: 'rent_utilities',
        billingMonth,
      }),
    enabled: isDirector && open && category === 'rent_utilities' && Boolean(billingMonth),
  });

  const monthChoices = useMemo(() => {
    const base = date || todayCairoIso();
    return [-2, -1, 0, 1].map((offset) => {
      const ym = shiftYearMonth(base, offset);
      const [y, m] = ym.split('-').map(Number);
      return {
        ym,
        shortLabel: `شهر ${m} (${ARABIC_MONTHS[m - 1]})`,
        fullLabel: `شهر ${m} - ${ARABIC_MONTHS[m - 1]} ${y}`,
      };
    });
  }, [date]);

  const allYearMonthOptions = useMemo(() => {
    const baseYear = Number((date || todayCairoIso()).slice(0, 4)) || new Date().getFullYear();
    const years = [baseYear - 1, baseYear, baseYear + 1];
    return years.flatMap((y) =>
      ARABIC_MONTHS.map((name, idx) => {
        const m = idx + 1;
        const ym = `${y}-${String(m).padStart(2, '0')}`;
        return {
          value: ym,
          label: `شهر ${m} (${name} ${y})`,
          dotColor: '#1d4ed8',
        };
      }),
    );
  }, [date]);

  const invalidateFinancialQueries = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'expenses'] });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'analytics'] });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'daily-report'] });
  };

  const createMutation = useMutation({
    mutationFn: adminApi.createExpense,
    onSuccess: (_res, variables) => {
      if (variables.createdByName) {
        saveStaffToHistory(variables.createdByName);
      }
      setTitle('');
      setAmount('');
      setErrorMsg('');
      invalidateFinancialQueries();
      onClose();
    },
    onError: (err: Error) => {
      setErrorMsg(err.message || 'تعذر حفظ المصروف، يرجى المحاولة مرة أخرى.');
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      body,
    }: {
      id: string;
      body: Parameters<typeof adminApi.updateExpense>[1];
    }) => adminApi.updateExpense(id, body),
    onSuccess: (_res, variables) => {
      if (variables.body.createdByName) {
        saveStaffToHistory(variables.body.createdByName);
      }
      setErrorMsg('');
      invalidateFinancialQueries();
      onClose();
    },
    onError: (err: Error) => {
      setErrorMsg(err.message || 'تعذر تعديل المصروف، يرجى المحاولة مرة أخرى.');
    },
  });

  if (!open) return null;

  const rawAvailableDailyDrawer = balanceQuery.data?.availableDailyDrawer ?? 0;
  const previousSameDayDrawerAmount =
    editingExpense &&
    editingExpense.date === date &&
    (editingExpense.fundingSource || 'daily_drawer') === 'daily_drawer'
      ? editingExpense.amount
      : 0;
  const availableDailyDrawer = rawAvailableDailyDrawer + previousSameDayDrawerAmount;
  const dailyGross = balanceQuery.data?.dailyGrossRevenue ?? 0;
  const availableMonthBalance = balanceQuery.data?.availableMonthBalance ?? 0;
  const monthGross = balanceQuery.data?.monthGrossRevenue ?? 0;

  const numAmount = Number(amount) || 0;
  const isBusy = createMutation.isPending || updateMutation.isPending;
  const drawerInsufficient =
    fundingSource === 'daily_drawer' &&
    !balanceQuery.isPending &&
    (dailyGross <= 0 || numAmount > availableDailyDrawer);

  const existingForBillingMonth = rentHistoryQuery.data?.expenses || [];
  const activeHint =
    EXPENSE_CATEGORIES.find((c) => c.id === category)?.hint || 'وصف مختصر للمصروف...';

  const handleCategoryPick = (catId: ExpenseCategory) => {
    setCategory(catId);
    setErrorMsg('');
    if (catId === 'rent_utilities') {
      setFundingSource('monthly_budget');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const trimmedTitle = title.trim();
    const trimmedStaff = staffName.trim();

    if (!numAmount || Number.isNaN(numAmount) || numAmount <= 0) {
      setErrorMsg('يرجى إدخال مبلغ صحيح أكبر من صفر.');
      return;
    }
    if (!trimmedTitle) {
      setErrorMsg('يرجى كتابة سبب أو وصف المصروف.');
      return;
    }
    if (trimmedStaff.length < 2) {
      setErrorMsg('يرجى كتابة اسم السكرتيرة أو المسؤول عن تسجيل المصروف.');
      return;
    }
    const effectiveFunding: ExpenseFundingSource = isDirector ? fundingSource : 'daily_drawer';
    const effectiveDate = isDirector ? date || todayIso : todayIso;
    const effectiveCategory: ExpenseCategory =
      !isDirector && category === 'rent_utilities' ? 'other' : category;

    if (
      effectiveFunding === 'daily_drawer' &&
      !balanceQuery.isPending &&
      numAmount > availableDailyDrawer
    ) {
      setErrorMsg(
        dailyGross <= 0
          ? isDirector
            ? 'درج هذا اليوم فارغ (0 ج.م). لا يمكن الخصم بالسالب من إيراد اليوم — يمكنك اختيار «الميزانية الشهرية / الخزنة».'
            : 'درج اليوم فارغ (0 ج.م). لا يمكن الخصم من درج اليوم قبل تحصيل إيراد اليوم.'
          : isDirector
            ? `المتاح في درج هذا اليوم ${formatPrice(availableDailyDrawer)} ج.م فقط. قلّل المبلغ أو اختر «الميزانية الشهرية / الخزنة».`
            : `المتاح في درج اليوم ${formatPrice(availableDailyDrawer)} ج.م فقط. قلّل المبلغ بما يتناسب مع المتاح.`,
      );
      return;
    }

    const payload = {
      date: effectiveDate,
      title: trimmedTitle,
      category: effectiveCategory,
      fundingSource: effectiveFunding,
      billingMonth: isDirector && effectiveCategory === 'rent_utilities' ? billingMonth : undefined,
      createdByName: trimmedStaff,
      amount: numAmount,
    };

    if (editingExpense) {
      updateMutation.mutate({ id: editingExpense.id, body: payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  return (
    <div
      className="expenses-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="expenses-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="expenses-modal-card" dir="rtl">
        {/* Header */}
        <div className="expenses-modal-header">
          <div className="expenses-modal-title-wrap">
            <span className="expenses-modal-icon">
              {editingExpense ? <Pencil size={18} /> : <Receipt size={18} />}
            </span>
            <div>
              <h2 id="expenses-modal-title">
                {editingExpense ? `تعديل المصروف: ${editingExpense.title}` : 'تسجيل مصروف جديد'}
              </h2>
              <p>
                {editingExpense
                  ? 'عدّل التصنيف أو المبلغ أو تاريخ الدفع أو اسم السكرتيرة واحفظ التغيير'
                  : 'اختر التصنيف ومصدر الخصم وسجّل تفاصيل المصروف مباشرة'}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="expenses-modal-close"
            onClick={onClose}
            aria-label="إغلاق نافذة المصروفات"
          >
            <X size={18} />
          </button>
        </div>

        <div className="expenses-modal-scroll-body">
          {!editingExpense && (
            <div style={{ padding: '14px 20px 0' }}>
              <DailyZakatCard
                date={date || todayCairoIso()}
                compact
                onSettled={() => {
                  invalidateFinancialQueries();
                }}
              />
            </div>
          )}

          {/* Quick-Add / Focused Edit Form */}
          <form className="expenses-quick-form" onSubmit={handleSubmit}>
            {/* Category Chips with Icons */}
            <div className="exp-step-head">
              <span className="exp-step-num">1</span>
              <span className="exp-section-mini-label">التصنيف</span>
            </div>
            <div className="exp-category-chips" role="radiogroup" aria-label="تصنيف المصروف">
              {EXPENSE_CATEGORIES.filter((cat) => isDirector || cat.id !== 'rent_utilities').map(
                (cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    className={`exp-chip ${category === cat.id ? 'is-active' : ''}`}
                    onClick={() => handleCategoryPick(cat.id)}
                  >
                    {renderModalCatIcon(cat.id)}
                    <span>{cat.label}</span>
                  </button>
                ),
              )}
            </div>

            {/* Monthly Billing Selector for Rent & Utilities (Director only) */}
            {isDirector && category === 'rent_utilities' && (
              <div className="exp-billing-month-box">
                <div className="exp-billing-month-head">
                  <span
                    className="exp-section-mini-label"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                  >
                    <CalendarRange size={13} />
                    يخص شهر إيه؟ (مهم للإيجار والفواتير الشهرية)
                  </span>
                  <AdminFilterDropdown
                    value={billingMonth}
                    onChange={(val) => {
                      if (val) setBillingMonth(val);
                    }}
                    allowClear={false}
                    headerLabel="اختاري الشهر والسنة"
                    icon={<CalendarRange size={14} />}
                    options={allYearMonthOptions}
                    portal
                  />
                </div>

                <div className="exp-month-chips">
                  {monthChoices.map((mc) => (
                    <button
                      key={mc.ym}
                      type="button"
                      className={`exp-month-chip ${billingMonth === mc.ym ? 'is-active' : ''}`}
                      onClick={() => setBillingMonth(mc.ym)}
                    >
                      {mc.shortLabel}
                    </button>
                  ))}
                </div>

                <div className="exp-quick-titles-row">
                  <span>تعبئة سريعة:</span>
                  {MONTHLY_QUICK_TITLES.map((presetTitle) => (
                    <button
                      key={presetTitle}
                      type="button"
                      className={`exp-quick-title-btn ${title === presetTitle ? 'is-active' : ''}`}
                      onClick={() => setTitle(presetTitle)}
                    >
                      {presetTitle}
                    </button>
                  ))}
                </div>

                {existingForBillingMonth.length > 0 && (
                  <div className="exp-duplicate-month-hint">
                    مسجل سابقًا لـ {formatBillingMonthLabel(billingMonth)}:{' '}
                    {existingForBillingMonth
                      .slice(0, 2)
                      .map((item) => `${item.title} (${formatPrice(item.amount)} ج.م)`)
                      .join(' • ')}
                  </div>
                )}
              </div>
            )}

            {/* Funding Source Control */}
            <div className="exp-step-head">
              <span className="exp-step-num">2</span>
              <span className="exp-section-mini-label">مصدر الخصم (الرقابة على الدرج)</span>
            </div>
            <div className="exp-source-grid">
              <button
                type="button"
                className={`exp-source-card ${fundingSource === 'daily_drawer' ? 'is-active' : ''}`}
                onClick={() => {
                  setFundingSource('daily_drawer');
                  setErrorMsg('');
                }}
              >
                <div className="exp-source-top">
                  <Wallet size={15} />
                  <strong>درج اليوم (إيراد اليوم)</strong>
                </div>
                <span className="exp-source-balance">
                  المتاح بتاريخ {date}:{' '}
                  <b>
                    {balanceQuery.isPending ? '...' : `${formatPrice(availableDailyDrawer)} ج.م`}
                  </b>
                </span>
              </button>

              {isDirector && (
                <button
                  type="button"
                  className={`exp-source-card ${fundingSource === 'monthly_budget' ? 'is-active' : ''}`}
                  onClick={() => {
                    setFundingSource('monthly_budget');
                    setErrorMsg('');
                  }}
                >
                  <div className="exp-source-top">
                    <Building2 size={15} />
                    <strong>الميزانية الشهرية / الخزنة</strong>
                  </div>
                  <span className="exp-source-balance">
                    حصيلة الشهر:{' '}
                    <b>{balanceQuery.isPending ? '...' : `${formatPrice(monthGross)} ج.م`}</b>{' '}
                    (المتبقي {formatPrice(availableMonthBalance)} ج.م)
                  </span>
                </button>
              )}
            </div>

            {drawerInsufficient && (
              <div className="exp-drawer-warning-box">
                <AlertTriangle size={15} />
                <div style={{ flex: 1 }}>
                  <strong>
                    {dailyGross <= 0
                      ? 'درج هذا اليوم لا يحتوي على إيراد بعد (0 ج.م)'
                      : `المبلغ يتجاوز المتاح في درج اليوم (${formatPrice(availableDailyDrawer)} ج.م)`}
                  </strong>
                  <span>
                    {isDirector
                      ? 'لا يمكن خصم مبلغ بالسالب من إيراد اليوم. لإتمام التسجيل من الخزنة/الشهر اضغطي:'
                      : 'لا يمكن خصم مبلغ بالسالب من درج اليوم. قلّل المبلغ بما يتناسب مع المتاح في الدرج.'}
                  </span>
                </div>
                {isDirector && (
                  <button
                    type="button"
                    className="exp-switch-source-btn"
                    onClick={() => setFundingSource('monthly_budget')}
                  >
                    تحويل للميزانية الشهرية
                  </button>
                )}
              </div>
            )}

            <div className="exp-step-head">
              <span className="exp-step-num">3</span>
              <span className="exp-section-mini-label">التفاصيل والمبلغ والتاريخ</span>
            </div>
            <div className="exp-form-row">
              <label className="exp-field exp-field-amount">
                <span>المبلغ (ج.م)</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min="1"
                  step="any"
                  placeholder="مثلاً: 50"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  required
                />
              </label>

              <label className="exp-field exp-field-title">
                <span>السبب / البيان</span>
                <input
                  type="text"
                  maxLength={120}
                  placeholder={activeHint}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </label>

              <div className="exp-field exp-field-date">
                <span>تاريخ الدفع</span>
                {isDirector ? (
                  <div className="exp-custom-datepicker-host">
                    <DatePicker
                      value={date}
                      onChange={(val) => setDate(val || todayCairoIso())}
                      required
                      portal
                    />
                  </div>
                ) : (
                  <input type="text" value={`${todayIso} (اليوم فقط)`} readOnly disabled />
                )}
              </div>
            </div>

            {/* Staff Attribution / Scribe Name with Curated Manager */}
            <StaffRecorderField value={staffName} onChange={setStaffName} />

            {errorMsg && <div className="exp-form-error">{errorMsg}</div>}

            <div className="exp-form-actions">
              <button
                type="submit"
                className="exp-submit-btn"
                disabled={isBusy || drawerInsufficient}
              >
                {editingExpense ? <Check size={16} /> : <Plus size={16} />}
                <span>
                  {updateMutation.isPending
                    ? 'جاري حفظ التعديلات...'
                    : createMutation.isPending
                      ? 'جاري التسجيل...'
                      : editingExpense
                        ? 'حفظ التعديلات'
                        : fundingSource === 'daily_drawer'
                          ? 'تسجيل وخصم من درج اليوم'
                          : category === 'rent_utilities'
                            ? `تسجيل (${formatBillingMonthLabel(billingMonth)})`
                            : 'تسجيل ضمن الميزانية الشهرية'}
                </span>
              </button>
              {editingExpense && (
                <button type="button" className="exp-cancel-edit-btn" onClick={onClose}>
                  إلغاء التعديل
                </button>
              )}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
