import { isDirectorRole, type DeviceCourse } from '@future/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  Calendar,
  CheckCircle2,
  Clock,
  Flame,
  LayoutGrid,
  List,
  Plus,
  Search,
  Settings,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../../components/Auth';
import { Loading } from '../../../components/ui';
import { formatPrice } from '../../../lib/api';
import { adminApi } from '../../../lib/portal-api';
import '../../../styles/portal/device-sessions.css';
import { AdminFilterDropdown } from '../components/AdminFilterDropdown';
import { AttendSessionModal } from './AttendSessionModal';
import { CourseHistoryModal } from './CourseHistoryModal';
import { CourseCardsGrid, CourseLedgerTable } from './DeviceCourseViews';
import { DeviceCourseModal } from './DeviceCourseModal';
import { DevicePaymentModal } from './DevicePaymentModal';
import { ManagePackagesModal } from './ManagePackagesModal';

type TimeRange = 'today' | 'week' | 'month' | 'all';
type PaymentFilter = 'all' | 'has_debt' | 'paid_in_full';
type StatusFilter = 'all' | 'active' | 'completed' | 'paused' | 'cancelled';
type ViewMode = 'cards' | 'table';

const VIEW_STORAGE_KEY = 'fc_device_sessions_view';

const METHOD_LABELS: Record<string, string> = {
  cash: 'كاش',
  instapay: 'إنستاباي',
  vodafone_cash: 'فودافون كاش',
  card: 'بطاقة',
  other: 'أخرى',
};

const TIME_RANGE_OPTIONS: { value: TimeRange; label: string }[] = [
  { value: 'today', label: 'الفترة: اليوم' },
  { value: 'week', label: 'الفترة: هذا الأسبوع' },
  { value: 'month', label: 'الفترة: هذا الشهر' },
  { value: 'all', label: 'الفترة: كل الفترات' },
];

function formatDevicesBadge(count: number): string {
  if (count === 0) return '0';
  if (count === 1) return 'جهاز واحد';
  if (count === 2) return 'جهازان';
  if (count <= 10) return `${count} أجهزة`;
  return `${count} جهاز`;
}

export function AdminDeviceSessions() {
  const { user } = useAuth();
  const isDirector = isDirectorRole(user?.role);
  const queryClient = useQueryClient();

  const [timeRange, setTimeRange] = useState<TimeRange>(isDirector ? 'month' : 'today');
  const [searchTerm, setSearchTerm] = useState('');
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [packageFilter, setPackageFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    try {
      const saved = window.localStorage.getItem(VIEW_STORAGE_KEY);
      return saved === 'table' ? 'table' : 'cards';
    } catch {
      return 'cards';
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(VIEW_STORAGE_KEY, viewMode);
    } catch {
      // ignore storage errors
    }
  }, [viewMode]);

  // Modals state
  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<DeviceCourse | null>(null);
  const [renewTargetCourse, setRenewTargetCourse] = useState<DeviceCourse | null>(null);

  const [attendModalOpen, setAttendModalOpen] = useState(false);
  const [attendTargetCourse, setAttendTargetCourse] = useState<DeviceCourse | null>(null);

  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [paymentTargetCourse, setPaymentTargetCourse] = useState<DeviceCourse | null>(null);

  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [historyTargetCourse, setHistoryTargetCourse] = useState<DeviceCourse | null>(null);

  const [packagesModalOpen, setPackagesModalOpen] = useState(false);

  const packagesQuery = useQuery({
    queryKey: ['admin', 'device-packages'],
    queryFn: adminApi.devicePackages,
  });

  const coursesQuery = useQuery({
    queryKey: ['admin', 'device-courses'],
    queryFn: () => adminApi.deviceCourses(),
    refetchInterval: 15000,
  });

  const effectiveTimeRange: TimeRange = isDirector ? timeRange : 'today';

  const analyticsQuery = useQuery({
    queryKey: ['admin', 'device-analytics', effectiveTimeRange],
    queryFn: () => adminApi.deviceSessionsAnalytics(effectiveTimeRange),
    refetchInterval: 15000,
  });

  const packages = packagesQuery.data?.packages || [];
  const courses = coursesQuery.data?.courses || [];
  const analytics = analyticsQuery.data;

  const refreshAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'device-courses'] });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'device-packages'] });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'device-analytics'] });
  };

  // Filtered courses
  const filteredCourses = useMemo(() => {
    return courses.filter((c) => {
      if (searchTerm.trim()) {
        const s = searchTerm.trim().toLowerCase();
        const normalizedDigits = s.replace(/^ملف\s*#?/, '').replace(/^#/, '');
        const matchName = c.patientName.toLowerCase().includes(s);
        const matchPhone = c.patientPhone.includes(s);
        const matchFile =
          typeof c.patientFileNumber === 'number' &&
          (String(c.patientFileNumber) === normalizedDigits ||
            `ملف #${c.patientFileNumber}`.includes(s));
        const matchRef =
          c.reference.toLowerCase().includes(s) ||
          `#${c.reference}`.toLowerCase().includes(s) ||
          `كورس #${c.reference}`.toLowerCase().includes(s);
        if (!matchName && !matchPhone && !matchFile && !matchRef) return false;
      }
      if (paymentFilter === 'has_debt' && c.remainingAmount <= 0) return false;
      if (paymentFilter === 'paid_in_full' && c.remainingAmount > 0) return false;
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (packageFilter !== 'all' && c.packageId !== packageFilter) return false;
      return true;
    });
  }, [courses, searchTerm, paymentFilter, statusFilter, packageFilter]);

  // Unified filter tab counts matching exact filter behavior
  const { debtorsCount, paidInFullCount, activeCoursesCount } = useMemo(() => {
    let debt = 0;
    let paid = 0;
    let active = 0;
    for (const c of courses) {
      if (c.remainingAmount > 0) debt += 1;
      else paid += 1;
      if (c.status === 'active') active += 1;
    }
    return { debtorsCount: debt, paidInFullCount: paid, activeCoursesCount: active };
  }, [courses]);

  const activeHistoryCourse = useMemo(() => {
    if (!historyTargetCourse) return null;
    return courses.find((c) => c.id === historyTargetCourse.id) || historyTargetCourse;
  }, [courses, historyTargetCourse]);

  async function handleDeleteCourse(course: DeviceCourse) {
    if (
      !window.confirm(`هل أنت متأكد من حذف كورس "${course.patientName}" (${course.packageTitle})؟`)
    ) {
      return;
    }
    try {
      await adminApi.deleteDeviceCourse(course.id);
      refreshAll();
    } catch (e) {
      alert((e as Error).message || 'تعذر الحذف.');
    }
  }

  const openNewCourse = () => {
    setEditingCourse(null);
    setRenewTargetCourse(null);
    setCourseModalOpen(true);
  };

  const handleRenewCourse = (course: DeviceCourse) => {
    setEditingCourse(null);
    setRenewTargetCourse(course);
    setCourseModalOpen(true);
  };

  const openEditCourse = (c: DeviceCourse) => {
    setEditingCourse(c);
    setCourseModalOpen(true);
  };

  const openAttend = (c: DeviceCourse) => {
    setAttendTargetCourse(c);
    setAttendModalOpen(true);
  };

  const openPayment = (c: DeviceCourse) => {
    setPaymentTargetCourse(c);
    setPaymentModalOpen(true);
  };

  const openHistory = (c: DeviceCourse) => {
    setHistoryTargetCourse(c);
    setHistoryModalOpen(true);
  };

  const periodRevenueLabel =
    timeRange === 'today'
      ? 'اليوم'
      : timeRange === 'week'
        ? 'هذا الأسبوع'
        : timeRange === 'month'
          ? 'هذا الشهر'
          : 'الإجمالي';

  return (
    <div className="ds-page-container">
      {/* Compact Header */}
      <header className="ds-v2-header">
        <div className="ds-v2-header-info">
          <h1 className="ds-v2-title">
            <Flame size={22} color="#064e3b" /> جلسات وأجهزة التفتيت ونحت القوام
          </h1>
          <p className="ds-v2-subtitle">
            متابعة الكورسات، خطوات الجلسات، والمقبوضات حسب طريقة الدفع بشكل مستقل عن درج العيادة
          </p>
        </div>
        <div className="ds-v2-header-actions">
          <button
            type="button"
            onClick={() => setPackagesModalOpen(true)}
            className="ds-btn-outline"
          >
            <Settings size={15} /> إدارة الأجهزة ({packages.length})
          </button>
          <button type="button" onClick={openNewCourse} className="ds-btn-main">
            <Plus size={16} /> كورس جديد
          </button>
        </div>
      </header>

      {/* Unified Single Clinical KPI Metrics Strip */}
      <section className="ds-metrics-strip" aria-label="ملخص إيرادات وجلسات التفتيت">
        {isDirector && (
          <div className="ds-metric-cell">
            <span className="ds-metric-lbl">إيراد التفتيت المحصّل ({periodRevenueLabel})</span>
            <strong className="ds-metric-num is-emerald">
              {formatPrice(analytics?.totalCollectedRevenue || 0)}
            </strong>
            <span className="ds-metric-foot">
              {analytics?.byMethod && analytics.byMethod.length > 0
                ? analytics.byMethod
                    .map((m) => `${METHOD_LABELS[m.method] || m.method} ${formatPrice(m.amount)}`)
                    .join(' • ')
                : 'مفصول بالكامل عن درج العيادة اليومي'}
            </span>
          </div>
        )}

        <div className="ds-metric-cell">
          <span className="ds-metric-lbl">متحصلات اليوم</span>
          <strong className="ds-metric-num">
            {formatPrice(analytics?.todayCollectedRevenue || 0)}
          </strong>
          <span className="ds-metric-foot">
            من {analytics?.todaySessionsCount || 0} جلسات منفذة اليوم
          </span>
        </div>

        <div className="ds-metric-cell">
          <span className="ds-metric-lbl">مستحقات معلقة</span>
          <strong className="ds-metric-num is-amber">
            {formatPrice(analytics?.totalOutstandingDebt || 0)}
          </strong>
          <span className="ds-metric-foot">متبقية على {debtorsCount} عميل</span>
        </div>

        <div className="ds-metric-cell">
          <span className="ds-metric-lbl">الكورسات</span>
          <strong className="ds-metric-num">{analytics?.activeCoursesCount || 0} نشط</strong>
          <span className="ds-metric-foot">
            + {analytics?.completedCoursesCount || 0} مكتمل الجلسات
          </span>
        </div>
      </section>

      {/* Refined Full-Width Architectural Filter Strip + View Switcher */}
      <div className="ds-filter-bar">
        <div
          className="ds-filter-tabs"
          role="tablist"
          aria-label="تصفية الكورسات حسب الحالة والسداد"
        >
          <button
            type="button"
            role="tab"
            aria-selected={paymentFilter === 'all' && statusFilter === 'all'}
            className={`ds-filter-tab ${paymentFilter === 'all' && statusFilter === 'all' ? 'is-selected' : ''}`}
            onClick={() => {
              setPaymentFilter('all');
              setStatusFilter('all');
            }}
          >
            <LayoutGrid size={15} className="ds-ft-icon" />
            <span className="ds-ft-label">الكل</span>
            <span className="ds-ft-count">{courses.length}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={paymentFilter === 'has_debt'}
            className={`ds-filter-tab is-debt ${paymentFilter === 'has_debt' ? 'is-selected' : ''}`}
            onClick={() => {
              setPaymentFilter('has_debt');
              setStatusFilter('all');
            }}
          >
            <Clock size={15} className="ds-ft-icon" />
            <span className="ds-ft-label">متبقي عليهم فلوس</span>
            <span className="ds-ft-count">{debtorsCount}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={paymentFilter === 'paid_in_full'}
            className={`ds-filter-tab is-paid ${paymentFilter === 'paid_in_full' ? 'is-selected' : ''}`}
            onClick={() => {
              setPaymentFilter('paid_in_full');
              setStatusFilter('all');
            }}
          >
            <CheckCircle2 size={15} className="ds-ft-icon" />
            <span className="ds-ft-label">مسدد بالكامل</span>
            <span className="ds-ft-count">{paidInFullCount}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={statusFilter === 'active' && paymentFilter === 'all'}
            className={`ds-filter-tab is-running ${statusFilter === 'active' && paymentFilter === 'all' ? 'is-selected' : ''}`}
            onClick={() => {
              setStatusFilter('active');
              setPaymentFilter('all');
            }}
          >
            <Activity size={15} className="ds-ft-icon" />
            <span className="ds-ft-label">كورسات جارية</span>
            <span className="ds-ft-count">{activeCoursesCount}</span>
          </button>
        </div>

        <div className="ds-view-divider" />

        <div className="ds-view-toggle" role="group" aria-label="طريقة العرض">
          <button
            type="button"
            className={`ds-view-btn ${viewMode === 'cards' ? 'is-active' : ''}`}
            onClick={() => setViewMode('cards')}
          >
            <LayoutGrid size={14} />
            <span>كروت</span>
          </button>
          <button
            type="button"
            className={`ds-view-btn ${viewMode === 'table' ? 'is-active' : ''}`}
            onClick={() => setViewMode('table')}
          >
            <List size={14} />
            <span>جدول</span>
          </button>
        </div>
      </div>

      {/* Streamlined Search + Period + Visible Device Boxes */}
      <div className="ds-controls-block">
        <div className="ds-search-row">
          <div className="ds-v2-search-box">
            <Search className="ds-v2-search-icon" size={16} />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="ابحث باسم العميل، رقم الملف، رقم الهاتف، أو رقم الكورس..."
            />
            {searchTerm && (
              <button
                type="button"
                className="ds-v2-search-clear"
                onClick={() => setSearchTerm('')}
                aria-label="مسح البحث"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {isDirector && (
            <div className="ds-dropdown-group">
              <AdminFilterDropdown
                value={timeRange}
                onChange={(v) => setTimeRange((v as TimeRange) || 'month')}
                options={TIME_RANGE_OPTIONS}
                headerLabel="فترة الإيرادات"
                icon={<Calendar size={14} />}
                allowClear={false}
                portal
              />
            </div>
          )}
        </div>

        {/* Visible Device Filter Boxes (Device count cleanly separated from subscriber counts) */}
        <div className="ds-device-chips-wrap" role="group" aria-label="تصفية حسب الجهاز">
          <button
            type="button"
            className={`ds-device-box ${packageFilter === 'all' ? 'is-active' : ''}`}
            onClick={() => setPackageFilter('all')}
          >
            <span>كل الأجهزة</span>
            <span className="ds-device-box-badge">{formatDevicesBadge(packages.length)}</span>
          </button>

          {packages.map((pkg) => {
            const count = courses.filter((c) => c.packageId === pkg.id).length;
            return (
              <button
                key={pkg.id}
                type="button"
                className={`ds-device-box ${packageFilter === pkg.id ? 'is-active' : ''}`}
                onClick={() => setPackageFilter(pkg.id)}
              >
                <span className="ds-device-box-name">{pkg.name}</span>
                <span className="ds-device-box-count">{count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Courses List (Cards or Smart Table) */}
      {coursesQuery.isLoading ? (
        <Loading />
      ) : filteredCourses.length === 0 ? (
        <div className="ds-empty-state">
          <Flame size={38} color="#cbd5e1" style={{ margin: '0 auto 0.65rem' }} />
          <h3>لا توجد اشتراكات أو كورسات مطابقة</h3>
          <p>
            {searchTerm ||
            paymentFilter !== 'all' ||
            statusFilter !== 'all' ||
            packageFilter !== 'all'
              ? 'جرّبي تغيير كلمات البحث أو الفلاتر المختارة.'
              : 'ابدئي بفتح كورس جهاز جديد لمريض لتسجيل الجلسات وتحصيل الأقساط.'}
          </p>
          <button type="button" onClick={openNewCourse} className="ds-btn-main">
            <Plus size={16} /> فتح كورس جديد
          </button>
        </div>
      ) : viewMode === 'table' ? (
        <CourseLedgerTable
          courses={filteredCourses}
          onAttend={openAttend}
          onPay={openPayment}
          onRenew={handleRenewCourse}
          onHistory={openHistory}
          onEdit={openEditCourse}
          onDelete={handleDeleteCourse}
        />
      ) : (
        <CourseCardsGrid
          courses={filteredCourses}
          onAttend={openAttend}
          onPay={openPayment}
          onRenew={handleRenewCourse}
          onHistory={openHistory}
          onEdit={openEditCourse}
          onDelete={handleDeleteCourse}
        />
      )}

      {/* Modals */}
      <DeviceCourseModal
        open={courseModalOpen}
        onClose={() => {
          setCourseModalOpen(false);
          setEditingCourse(null);
          setRenewTargetCourse(null);
        }}
        onSaved={refreshAll}
        initialCourse={editingCourse}
        renewFromCourse={renewTargetCourse}
        packages={packages}
      />

      <AttendSessionModal
        open={attendModalOpen}
        onClose={() => setAttendModalOpen(false)}
        onSaved={refreshAll}
        course={attendTargetCourse}
      />

      <DevicePaymentModal
        open={paymentModalOpen}
        onClose={() => setPaymentModalOpen(false)}
        onSaved={refreshAll}
        course={paymentTargetCourse}
      />

      <CourseHistoryModal
        open={historyModalOpen}
        onClose={() => setHistoryModalOpen(false)}
        course={activeHistoryCourse}
        onRenewCourse={handleRenewCourse}
        onChanged={refreshAll}
      />

      <ManagePackagesModal
        open={packagesModalOpen}
        onClose={() => setPackagesModalOpen(false)}
        onSaved={refreshAll}
        packages={packages}
      />
    </div>
  );
}
