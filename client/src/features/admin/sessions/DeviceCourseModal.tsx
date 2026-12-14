import type { DeviceCourse, DevicePackage } from '@future/shared';
import { useQuery } from '@tanstack/react-query';
import { Banknote, Calendar, Check, CreditCard, Smartphone, User, Zap } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useAuth } from '../../../components/Auth';
import { DatePicker } from '../../../components/forms/DatePicker';
import { PatientSearchSelect } from '../../../components/forms/PatientSearchSelect';
import { Modal } from '../../../components/ui';
import { formatPrice, today } from '../../../lib/api';
import { adminApi } from '../../../lib/portal-api';
import {
  StaffRecorderField,
  getInitialStaffName,
  saveStaffToHistory,
} from '../components/StaffRecorderField';

interface DeviceCourseModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  initialCourse?: DeviceCourse | null;
  renewFromCourse?: DeviceCourse | null;
  packages: DevicePackage[];
}

const PAYMENT_METHODS: {
  id: 'cash' | 'vodafone_cash' | 'instapay' | 'card';
  label: string;
  icon: React.ReactNode;
}[] = [
  { id: 'cash', label: 'كاش بالعيادة', icon: <Banknote size={16} /> },
  { id: 'instapay', label: 'إنستاباي (InstaPay)', icon: <Zap size={16} color="#059669" /> },
  { id: 'vodafone_cash', label: 'فودافون كاش', icon: <Smartphone size={16} color="#b91c1c" /> },
  { id: 'card', label: 'فيزا / بطاقة', icon: <CreditCard size={16} color="#2563eb" /> },
];

export function DeviceCourseModal({
  open,
  onClose,
  onSaved,
  initialCourse,
  renewFromCourse,
  packages,
}: DeviceCourseModalProps) {
  const { user } = useAuth();
  const isEditing = Boolean(initialCourse);

  const visiblePackages = packages.filter(
    (p) => p.active !== false || p.id === initialCourse?.packageId,
  );

  const patientsQuery = useQuery({
    queryKey: ['admin', 'patients'],
    queryFn: () => adminApi.patients(),
  });

  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [patientAge, setPatientAge] = useState('');

  const [selectedPackageId, setSelectedPackageId] = useState('');
  const [basePriceStr, setBasePriceStr] = useState<string>('5500');
  const [discountStr, setDiscountStr] = useState<string>('');
  const [totalSessions, setTotalSessions] = useState<number>(5);
  const [initialPaymentStr, setInitialPaymentStr] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<
    'cash' | 'vodafone_cash' | 'card' | 'instapay' | 'other'
  >('cash');
  const [startDate, setStartDate] = useState(today());
  const [notes, setNotes] = useState('');
  const [status, setStatus] = useState<DeviceCourse['status']>('active');
  const [recordedByName, setRecordedByName] = useState(() => getInitialStaffName(user?.name || ''));

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (initialCourse) {
      setSelectedPatientId(initialCourse.patientId || '');
      setPatientName(initialCourse.patientName);
      setPatientPhone(initialCourse.patientPhone);
      setPatientAge(initialCourse.patientAge ? String(initialCourse.patientAge) : '');
      setSelectedPackageId(initialCourse.packageId);
      setBasePriceStr(String(initialCourse.basePrice));
      setDiscountStr(initialCourse.discount > 0 ? String(initialCourse.discount) : '');
      setTotalSessions(initialCourse.totalSessions);
      setStartDate(initialCourse.startDate);
      setNotes(initialCourse.notes || '');
      setStatus(initialCourse.status);
      setInitialPaymentStr('');
    } else if (renewFromCourse) {
      setSelectedPatientId(renewFromCourse.patientId || '');
      setPatientName(renewFromCourse.patientName);
      setPatientPhone(renewFromCourse.patientPhone);
      setPatientAge(renewFromCourse.patientAge ? String(renewFromCourse.patientAge) : '');
      const matchPkg = packages.find((p) => p.id === renewFromCourse.packageId) || packages[0];
      if (matchPkg) {
        setSelectedPackageId(matchPkg.id);
        setBasePriceStr(matchPkg.defaultPrice > 0 ? String(matchPkg.defaultPrice) : '');
        setTotalSessions(matchPkg.defaultSessions > 0 ? matchPkg.defaultSessions : 1);
      }
      setDiscountStr('');
      setInitialPaymentStr('');
      setStartDate(today());
      setNotes(`تجديد اشتراك دورة جديدة بناءً على كورس (${renewFromCourse.reference})`);
      setStatus('active');
    } else {
      const firstPkg = visiblePackages[0] || packages[0];
      if (firstPkg) {
        setSelectedPackageId(firstPkg.id);
        setBasePriceStr(firstPkg.defaultPrice > 0 ? String(firstPkg.defaultPrice) : '');
        setTotalSessions(firstPkg.defaultSessions > 0 ? firstPkg.defaultSessions : 1);
      } else {
        setSelectedPackageId('');
        setBasePriceStr('');
        setTotalSessions(1);
      }
      setSelectedPatientId('');
      setPatientName('');
      setPatientPhone('');
      setPatientAge('');
      setDiscountStr('');
      setInitialPaymentStr('');
      setStartDate(today());
      setNotes('');
      setStatus('active');
    }
    setRecordedByName((prev) => prev.trim() || getInitialStaffName(user?.name || ''));
    setError('');
  }, [initialCourse, renewFromCourse, open, packages, user?.name]);

  const handlePackageClick = (pkg: DevicePackage) => {
    setSelectedPackageId(pkg.id);
    setBasePriceStr(pkg.defaultPrice > 0 ? String(pkg.defaultPrice) : '');
    setTotalSessions(pkg.defaultSessions > 0 ? pkg.defaultSessions : 1);
  };

  const handlePatientSelect = (pId: string) => {
    setSelectedPatientId(pId);
    if (!pId) return;
    const p = patientsQuery.data?.patients.find((item) => item.id === pId);
    if (p) {
      setPatientName(p.name);
      setPatientPhone(p.phone);
      setPatientAge(p.age ? String(p.age) : '');
    }
  };

  const basePriceNum = Number(basePriceStr) || 0;
  const discountNum = Number(discountStr) || 0;
  const initialPaymentNum = Number(initialPaymentStr) || 0;

  const finalPrice = Math.max(0, basePriceNum - discountNum);
  const remainingEstimate = Math.max(
    0,
    finalPrice - (isEditing ? initialCourse?.paidAmount || 0 : initialPaymentNum),
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!patientName.trim()) {
      setError('يرجى اختيار مريضة أو كتابة اسم المريض.');
      return;
    }
    if (!patientPhone.trim()) {
      setError('يرجى إدخال رقم الهاتف.');
      return;
    }
    if (!selectedPackageId) {
      setError('يرجى اختيار جهاز أو باقة تفتيت.');
      return;
    }

    setBusy(true);
    setError('');

    try {
      if (isEditing && initialCourse) {
        await adminApi.updateDeviceCourse(initialCourse.id, {
          patientName: patientName.trim(),
          patientPhone: patientPhone.trim(),
          patientAge: patientAge.trim() ? Number(patientAge) : undefined,
          basePrice: basePriceNum,
          discount: discountNum,
          finalPrice,
          totalSessions: Number(totalSessions),
          startDate,
          notes: notes.trim(),
          status,
        });
      } else {
        const pkg = packages.find((p) => p.id === selectedPackageId);
        await adminApi.createDeviceCourse({
          patientId: selectedPatientId || null,
          patientName: patientName.trim(),
          patientPhone: patientPhone.trim(),
          patientAge: patientAge.trim() ? Number(patientAge) : undefined,
          packageId: selectedPackageId,
          packageTitle: pkg?.name || selectedPackageId,
          deviceType: pkg?.deviceType || '',
          basePrice: basePriceNum,
          discount: discountNum,
          finalPrice,
          totalSessions: Number(totalSessions),
          startDate,
          notes: notes.trim(),
          initialPayment: initialPaymentNum,
          paymentMethod,
          recordedByName: recordedByName.trim() || undefined,
        });
        if (recordedByName.trim()) saveStaffToHistory(recordedByName.trim());
      }
      onSaved();
      onClose();
    } catch (err) {
      setError((err as Error).message || 'تعذر حفظ الكورس.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        isEditing
          ? 'تعديل بيانات كورس وسعر الجهاز'
          : renewFromCourse
            ? `تجديد كورس واشتراك شهر جديد: ${renewFromCourse.patientName}`
            : 'فتح كورس واشتراك جهاز تفتيت جديد'
      }
    >
      <form onSubmit={handleSubmit} className="ds-modal-form">
        {error && (
          <div
            style={{
              padding: '0.75rem 1rem',
              background: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#b91c1c',
              borderRadius: '10px',
              fontSize: '0.88rem',
              fontWeight: 700,
            }}
          >
            {error}
          </div>
        )}

        {/* Search as you type Patient Selector */}
        {!isEditing && (
          <div className="ds-field">
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <User size={16} color="#059669" /> اختيار مريضة مسجلة بالمركز (أو كتابة بيانات جديدة
              بالأسفل)
            </label>
            <PatientSearchSelect
              patients={patientsQuery.data?.patients || []}
              selectedId={selectedPatientId}
              onSelect={handlePatientSelect}
              placeholder="ابحثي باسم المريضة، رقم الهاتف، أو رقم الملف..."
            />
          </div>
        )}

        {/* Name, Phone, and Age Inputs */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: '0.75rem',
          }}
        >
          <div className="ds-field">
            <label>اسم المريض بالكامل *</label>
            <input
              type="text"
              required
              value={patientName}
              onChange={(e) => setPatientName(e.target.value)}
            />
          </div>
          <div className="ds-field">
            <label>رقم الهاتف / الواتساب *</label>
            <input
              type="tel"
              required
              value={patientPhone}
              onChange={(e) => setPatientPhone(e.target.value)}
              placeholder="01xxxxxxxxx"
              style={{ direction: 'ltr', textAlign: 'right' }}
            />
          </div>
          <div className="ds-field">
            <label>السن / العمر (اختياري)</label>
            <input
              type="number"
              min="1"
              max="120"
              value={patientAge}
              onChange={(e) => setPatientAge(e.target.value)}
              placeholder="مثال: 30 سنة"
            />
          </div>
        </div>

        {/* Interactive Device Packages Cards Grid */}
        <div className="ds-field">
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            اختيار جهاز / باقة التفتيت المطلوبة *
          </label>
          <div className="ds-packages-cards-grid">
            {visiblePackages.map((pkg) => {
              const isSelected = selectedPackageId === pkg.id;
              return (
                <button
                  key={pkg.id}
                  type="button"
                  className={`ds-pkg-choice-card ${isSelected ? 'active' : ''}`}
                  onClick={() => handlePackageClick(pkg)}
                  disabled={isEditing}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <span className="ds-pkg-choice-name">{pkg.name}</span>
                    {isSelected && <Check size={16} color="#059669" />}
                  </div>
                  <div className="ds-pkg-choice-price">
                    {pkg.defaultPrice > 0 ? formatPrice(pkg.defaultPrice) : 'سعر يُحدد يدوياً'}
                  </div>
                  <div className="ds-pkg-choice-sessions">
                    {[
                      pkg.defaultSessions > 0 ? `${pkg.defaultSessions} جلسات` : null,
                      pkg.deviceType || null,
                    ]
                      .filter(Boolean)
                      .join(' • ') || 'إعدادات يدوية عند فتح الكورس'}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Sessions Count & Start Date (+ Status when editing) */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: '0.75rem',
          }}
        >
          <div className="ds-field">
            <label>إجمالي عدد الجلسات بالباقة</label>
            <input
              type="number"
              min="1"
              max="50"
              required
              value={totalSessions}
              onChange={(e) => setTotalSessions(Number(e.target.value))}
            />
          </div>
          <div className="ds-field">
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Calendar size={16} color="#059669" /> تاريخ بدء الكورس
            </label>
            <DatePicker value={startDate} onChange={(val) => setStartDate(val || today())} portal />
          </div>
          {isEditing && (
            <div className="ds-field">
              <label>حالة الكورس</label>
              <div className="ds-chips-row" style={{ marginTop: 0 }}>
                {(
                  [
                    { id: 'active', label: 'نشط' },
                    { id: 'paused', label: 'موقوف مؤقتًا' },
                    { id: 'cancelled', label: 'ملغي' },
                    { id: 'completed', label: 'مكتمل' },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    className={`ds-chip-btn ${status === st.id ? 'active' : ''}`}
                    onClick={() => setStatus(st.id)}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Dynamic Pricing & Discounts */}
        <div
          style={{
            background: '#ffffff',
            border: '1.5px solid #e2e8f0',
            borderRadius: '12px',
            padding: '1rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.75rem',
          }}
        >
          <div style={{ fontWeight: 850, fontSize: '0.92rem', color: '#0f172a' }}>
            التحكم المالي الكامل: السعر المتفق عليه والخصم
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: '0.75rem',
            }}
          >
            <div className="ds-field">
              <label>السعر الأساسي للكورس (ج.م) (اختياري)</label>
              <input
                type="text"
                inputMode="numeric"
                value={basePriceStr}
                onChange={(e) => setBasePriceStr(e.target.value.replace(/[^0-9]/g, ''))}
                placeholder="مثال: 5500 (اختياري)"
                style={{ fontWeight: 800, fontSize: '1rem' }}
              />
            </div>
            <div className="ds-field">
              <label>قيمة الخصم إن وجد (ج.م)</label>
              <input
                type="text"
                inputMode="numeric"
                value={discountStr}
                onChange={(e) => setDiscountStr(e.target.value.replace(/[^0-9]/g, ''))}
                placeholder="مثال: 500 (اختياري)"
                style={{ fontWeight: 800, fontSize: '1rem' }}
              />
            </div>
          </div>

          {/* Pricing Summary Card */}
          <div className="ds-calculation-card">
            <div className="ds-calc-item">
              <span>السعر الأساسي للباكدج:</span>
              <span>{formatPrice(basePriceNum)}</span>
            </div>
            {discountNum > 0 && (
              <div className="ds-calc-item" style={{ color: '#b91c1c' }}>
                <span>الخصم الممنوح:</span>
                <span>- {formatPrice(discountNum)}</span>
              </div>
            )}
            <div className="ds-calc-item highlight">
              <span>السعر الصافي المطلوب:</span>
              <span style={{ color: '#059669' }}>{formatPrice(finalPrice)}</span>
            </div>
          </div>
        </div>

        {/* Initial Payment at Enrollment (New Course Only) */}
        {!isEditing && (
          <div
            style={{
              background: '#f8fafc',
              border: '1.5px solid #e2e8f0',
              borderRadius: '12px',
              padding: '1rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.75rem',
            }}
          >
            <div style={{ fontWeight: 850, fontSize: '0.92rem', color: '#0f172a' }}>
              دفعة مقدمة الآن عند فتح الكورس (اختياري)
            </div>

            <div className="ds-field">
              <label>المبلغ المسدد حالياً (ج.م)</label>
              <input
                type="text"
                inputMode="numeric"
                value={initialPaymentStr}
                onChange={(e) => setInitialPaymentStr(e.target.value.replace(/[^0-9]/g, ''))}
                placeholder="اكتبي المبلغ أو اتركيه فارغاً لبدء الدفع مع الجلسات"
                style={{ fontWeight: 800 }}
              />
            </div>

            {initialPaymentNum > 0 && (
              <div className="ds-field">
                <label>طريقة دفع الدفعة المقدمة</label>
                <div className="ds-pay-methods-grid">
                  {PAYMENT_METHODS.map((method) => (
                    <button
                      key={method.id}
                      type="button"
                      className={`ds-pay-method-card ${paymentMethod === method.id ? 'active' : ''}`}
                      onClick={() => setPaymentMethod(method.id)}
                    >
                      {method.icon}
                      <span>{method.label}</span>
                      {paymentMethod === method.id && (
                        <Check size={14} style={{ marginRight: 'auto', color: '#059669' }} />
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div
              style={{
                fontSize: '0.84rem',
                fontWeight: 750,
                color: remainingEstimate > 0 ? '#b45309' : '#059669',
              }}
            >
              {remainingEstimate > 0
                ? `المتبقي بعد الدفعة: ${formatPrice(remainingEstimate)} (سيتم تحصيله بالأقساط مع الجلسات)`
                : 'تم تسديد قيمة الكورس بالكامل!'}
            </div>
          </div>
        )}

        {!isEditing && (
          <StaffRecorderField
            value={recordedByName}
            onChange={setRecordedByName}
            label="سُجّل بواسطة (السكرتيرة / المسؤول عن فتح الكورس):"
            required={false}
          />
        )}

        {/* Notes */}
        <div className="ds-field">
          <label>ملاحظات إضافية (المناطق، اتفاقات خاصة...)</label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="مثال: تم الاتفاق على دفع 1000 ج.م مع كل جلسة..."
          />
        </div>

        {/* Submit Actions */}
        <div className="ds-modal-actions-sticky">
          <button type="button" onClick={onClose} className="ds-btn-outline" disabled={busy}>
            إلغاء
          </button>
          <button type="submit" className="ds-btn-main" disabled={busy}>
            {busy
              ? 'جاري الحفظ...'
              : isEditing
                ? 'حفظ التعديلات'
                : renewFromCourse
                  ? 'تأكيد تجديد الكورس'
                  : 'تأكيد فتح الكورس'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
