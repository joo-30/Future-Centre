import type { DeviceCourse } from '@future/shared';
import { Banknote, Calendar, Check, CreditCard, DollarSign, Smartphone, Zap } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useAuth } from '../../../components/Auth';
import { DatePicker } from '../../../components/forms/DatePicker';
import { Modal } from '../../../components/ui';
import { formatPrice, today } from '../../../lib/api';
import { adminApi } from '../../../lib/portal-api';
import {
  StaffRecorderField,
  getInitialStaffName,
  saveStaffToHistory,
} from '../components/StaffRecorderField';

interface AttendSessionModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  course: DeviceCourse | null;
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

export function AttendSessionModal({ open, onClose, onSaved, course }: AttendSessionModalProps) {
  const { user } = useAuth();
  const [date, setDate] = useState(today());
  const [targetArea, setTargetArea] = useState('');
  const [paidAmountStr, setPaidAmountStr] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<
    'cash' | 'vodafone_cash' | 'card' | 'instapay' | 'other'
  >('cash');
  const [notes, setNotes] = useState('');
  const [recordedByName, setRecordedByName] = useState(() => getInitialStaffName(user?.name || ''));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open && course) {
      setDate(today());
      setTargetArea('');
      setPaidAmountStr('');
      setPaymentMethod('cash');
      setNotes('');
      setError('');
      setRecordedByName((prev) => prev.trim() || getInitialStaffName(user?.name || ''));
    }
  }, [open, course?.id, user?.name]);

  if (!course) return null;

  const nextSessionNumber = course.completedSessions + 1;
  const sessionsExhausted = course.completedSessions >= course.totalSessions;
  const parsedAmount = Number(paidAmountStr) || 0;
  const newPaidTotal = course.paidAmount + parsedAmount;
  const newRemaining = Math.max(0, course.finalPrice - newPaidTotal);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!course) return;

    if (sessionsExhausted) {
      setError(
        `تم استهلاك جميع جلسات هذا الكورس (${course.totalSessions} من ${course.totalSessions}). يمكنك تجديد الكورس.`,
      );
      return;
    }

    if (parsedAmount > course.remainingAmount) {
      setError(
        `المبلغ المسدد (${formatPrice(parsedAmount)}) أكبر من إجمالي المتبقي على الاشتراك (${formatPrice(course.remainingAmount)}).`,
      );
      return;
    }

    if (recordedByName.trim().length < 2) {
      setError('يرجى كتابة اسم السكرتيرة أو المسؤول عن تسجيل الجلسة.');
      return;
    }

    setBusy(true);
    setError('');

    try {
      await adminApi.attendDeviceSession(course.id, {
        date,
        targetArea: targetArea.trim(),
        notes: notes.trim(),
        paidAmount: parsedAmount,
        paymentMethod,
        recordedByName: recordedByName.trim(),
      });
      saveStaffToHistory(recordedByName.trim());
      onSaved();
      onClose();
    } catch (err) {
      setError((err as Error).message || 'تعذر تسجيل حضور الجلسة.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`تسجيل حضور الجلسة (${Math.min(nextSessionNumber, course.totalSessions)} من ${course.totalSessions}) للمريض: ${course.patientName}`}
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

        {sessionsExhausted && (
          <div
            style={{
              padding: '0.75rem 1rem',
              background: '#fffbeb',
              border: '1px solid #fde68a',
              color: '#92400e',
              borderRadius: '10px',
              fontSize: '0.86rem',
              fontWeight: 750,
            }}
          >
            تنبيه: استُهلكت جميع جلسات هذا الكورس ({course.totalSessions} من {course.totalSessions}
            ). استخدمي زر «تجديد كورس» لبدء باقة جديدة أو «سداد قسط» لو فيه متبقي مالي.
          </div>
        )}

        {/* Current status banner */}
        <div
          style={{
            background: '#f8fafc',
            border: '1.5px solid #e2e8f0',
            borderRadius: '12px',
            padding: '0.9rem 1.15rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.5rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontWeight: 850, color: '#0f172a', fontSize: '1rem' }}>
              {course.packageTitle}
            </span>
            <span
              style={{
                fontSize: '0.78rem',
                fontWeight: 750,
                background: '#064e3b',
                color: '#ffffff',
                padding: '3px 9px',
                borderRadius: '6px',
              }}
            >
              الجلسة رقم {Math.min(nextSessionNumber, course.totalSessions)}
            </span>
          </div>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '1.25rem',
              fontSize: '0.84rem',
              color: '#475569',
              borderTop: '1px solid #f1f5f9',
              paddingTop: '0.45rem',
            }}
          >
            <span>
              إجمالي الاتفاق:{' '}
              <strong style={{ color: '#0f172a' }}>{formatPrice(course.finalPrice)}</strong>
            </span>
            <span>
              المدفوع سابقاً:{' '}
              <strong style={{ color: '#059669' }}>{formatPrice(course.paidAmount)}</strong>
            </span>
            <span style={{ color: course.remainingAmount > 0 ? '#b45309' : '#059669' }}>
              المتبقي حالياً: <strong>{formatPrice(course.remainingAmount)}</strong>
            </span>
          </div>
        </div>

        {/* Custom DatePicker Component with portal */}
        <div className="ds-field">
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Calendar size={16} color="#059669" /> تاريخ الجلسة
          </label>
          <DatePicker value={date} onChange={(val) => setDate(val || today())} portal />
        </div>

        {/* Manual Target Area (Optional) */}
        <div className="ds-field">
          <label>المنطقة المستهدفة في جلسة اليوم (اختياري)</label>
          <input
            type="text"
            value={targetArea}
            onChange={(e) => setTargetArea(e.target.value)}
            placeholder="اكتبي المنطقة المستهدفة يدوياً، مثال: البطن والخواصر (اختياري)..."
          />
        </div>

        {/* Financial Installment / Payment */}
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
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              fontWeight: 800,
              fontSize: '0.92rem',
              color: '#0f172a',
            }}
          >
            <DollarSign size={17} color="#059669" /> سداد دفعة مالية مع جلسة اليوم
          </div>

          <div className="ds-field">
            <label>المبلغ المسدد الآن (ج.م)</label>
            <input
              type="text"
              inputMode="numeric"
              value={paidAmountStr}
              onChange={(e) => setPaidAmountStr(e.target.value.replace(/[^0-9]/g, ''))}
              placeholder="اكتبي المبلغ، مثلاً: 1000 (أو اختاري بالأسفل)"
              style={{ fontSize: '1.05rem', fontWeight: 800 }}
            />
            <div className="ds-chips-row">
              {course.remainingAmount >= 500 && (
                <button
                  type="button"
                  className={`ds-chip-btn ${paidAmountStr === '500' ? 'active' : ''}`}
                  onClick={() => setPaidAmountStr('500')}
                >
                  500 ج.م
                </button>
              )}
              {course.remainingAmount >= 1000 && (
                <button
                  type="button"
                  className={`ds-chip-btn ${paidAmountStr === '1000' ? 'active' : ''}`}
                  onClick={() => setPaidAmountStr('1000')}
                >
                  1,000 ج.م
                </button>
              )}
              {course.remainingAmount > 0 && (
                <button
                  type="button"
                  className={`ds-chip-btn ${paidAmountStr === String(course.remainingAmount) ? 'active' : ''}`}
                  onClick={() => setPaidAmountStr(String(course.remainingAmount))}
                >
                  سداد كامل المتبقي ({formatPrice(course.remainingAmount)})
                </button>
              )}
              <button
                type="button"
                className={`ds-chip-btn ${paidAmountStr === '0' ? 'active' : ''}`}
                onClick={() => setPaidAmountStr('0')}
              >
                حضور فقط بدون سداد (0)
              </button>
            </div>
          </div>

          {parsedAmount > 0 && (
            <div className="ds-field">
              <label>طريقة الدفع</label>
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

          <div className="ds-calculation-card">
            <div className="ds-calc-item">
              <span>المتبقي حالياً قبل الجلسة:</span>
              <span>{formatPrice(course.remainingAmount)}</span>
            </div>
            {parsedAmount > 0 && (
              <div className="ds-calc-item" style={{ color: '#059669' }}>
                <span>الدفعة المسددة اليوم:</span>
                <span>- {formatPrice(parsedAmount)}</span>
              </div>
            )}
            <div className="ds-calc-item highlight">
              <span>المتبقي بعد جلسة اليوم:</span>
              <span style={{ color: newRemaining > 0 ? '#b45309' : '#059669' }}>
                {newRemaining > 0 ? formatPrice(newRemaining) : 'صفر (تم اكتمال السداد بالكامل 🎉)'}
              </span>
            </div>
          </div>
        </div>

        {/* Staff Attribution */}
        <StaffRecorderField value={recordedByName} onChange={setRecordedByName} />

        {/* Doctor / Session Notes */}
        <div className="ds-field">
          <label>ملاحظات الجلسة (قياسات بالسنتيمتر، رد الفعل، ملاحظات دكتورة رنا...)</label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="مثال: قياس محيط البطن نزل 2 سم، تم استخدام تردد 40k..."
          />
        </div>

        <div className="ds-modal-actions-sticky">
          <button type="button" onClick={onClose} className="ds-btn-outline" disabled={busy}>
            إلغاء
          </button>
          <button type="submit" className="ds-btn-main" disabled={busy || sessionsExhausted}>
            {busy
              ? 'جاري التأكيد...'
              : `تأكيد حضور الجلسة ${parsedAmount > 0 ? `وسداد ${formatPrice(parsedAmount)}` : ''}`}
          </button>
        </div>
      </form>
    </Modal>
  );
}
