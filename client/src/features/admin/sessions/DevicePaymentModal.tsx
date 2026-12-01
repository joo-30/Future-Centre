import type { DeviceCourse } from '@future/shared';
import { Banknote, Calendar, Check, CreditCard, Smartphone, Zap } from 'lucide-react';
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

interface DevicePaymentModalProps {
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

export function DevicePaymentModal({
  open,
  onClose,
  onSaved,
  course,
}: DevicePaymentModalProps) {
  const { user } = useAuth();
  const [amountStr, setAmountStr] = useState<string>('');
  const [date, setDate] = useState(today());
  const [method, setMethod] = useState<'cash' | 'vodafone_cash' | 'card' | 'instapay' | 'other'>('cash');
  const [notes, setNotes] = useState('');
  const [recordedByName, setRecordedByName] = useState(() => getInitialStaffName(user?.name || ''));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open && course) {
      setAmountStr('');
      setDate(today());
      setMethod('cash');
      setNotes('');
      setError('');
      setRecordedByName((prev) => prev.trim() || getInitialStaffName(user?.name || ''));
    }
  }, [open, course?.id, user?.name]);

  if (!course) return null;

  const parsedAmount = Number(amountStr) || 0;
  const newPaid = course.paidAmount + parsedAmount;
  const newRemaining = Math.max(0, course.finalPrice - newPaid);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!course || parsedAmount <= 0) {
      setError('يرجى إدخال مبلغ صحيح أكبر من الصفر.');
      return;
    }

    if (parsedAmount > course.remainingAmount) {
      setError(
        `المبلغ المراد تحصيله (${formatPrice(parsedAmount)}) أكبر من إجمالي المتبقي على الاشتراك (${formatPrice(course.remainingAmount)}).`,
      );
      return;
    }

    if (recordedByName.trim().length < 2) {
      setError('يرجى كتابة اسم السكرتيرة أو المسؤول عن تحصيل الدفعة.');
      return;
    }

    setBusy(true);
    setError('');

    try {
      await adminApi.recordDevicePayment(course.id, {
        amount: parsedAmount,
        date,
        method,
        notes: notes.trim() || 'سداد قسط / دفعة حساب',
        recordedByName: recordedByName.trim(),
      });
      saveStaffToHistory(recordedByName.trim());
      onSaved();
      onClose();
    } catch (err) {
      setError((err as Error).message || 'تعذر تسجيل الدفعة.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`تحصيل دفعة مالية للمريض: ${course.patientName}`}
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

        <div
          style={{
            background: '#f8fafc',
            border: '1.5px solid #e2e8f0',
            borderRadius: '12px',
            padding: '1rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div>
            <div style={{ fontWeight: 850, color: '#0f172a', fontSize: '0.98rem' }}>{course.packageTitle}</div>
            <div style={{ fontSize: '0.82rem', color: '#64748b', marginTop: '0.2rem' }}>
              المدفوع سابقاً: {formatPrice(course.paidAmount)} من إجمالي {formatPrice(course.finalPrice)}
            </div>
          </div>
          <div style={{ textAlign: 'left' }}>
            <div style={{ fontSize: '0.74rem', color: '#64748b' }}>المتبقي المطلوب</div>
            <div style={{ fontSize: '1.25rem', fontWeight: 850, color: '#b45309' }}>
              {formatPrice(course.remainingAmount)}
            </div>
          </div>
        </div>

        <div className="ds-field">
          <label>المبلغ المراد تحصيله الآن (ج.م) *</label>
          <input
            type="text"
            inputMode="numeric"
            required
            value={amountStr}
            onChange={(e) => setAmountStr(e.target.value.replace(/[^0-9]/g, ''))}
            placeholder="اكتبي المبلغ المحصل، مثلاً: 1000"
            style={{ fontWeight: 800, fontSize: '1.05rem' }}
          />
          <div className="ds-chips-row">
            {course.remainingAmount >= 500 && (
              <button
                type="button"
                className={`ds-chip-btn ${amountStr === '500' ? 'active' : ''}`}
                onClick={() => setAmountStr('500')}
              >
                500 ج.م
              </button>
            )}
            {course.remainingAmount >= 1000 && (
              <button
                type="button"
                className={`ds-chip-btn ${amountStr === '1000' ? 'active' : ''}`}
                onClick={() => setAmountStr('1000')}
              >
                1,000 ج.م
              </button>
            )}
            <button
              type="button"
              className={`ds-chip-btn ${amountStr === String(course.remainingAmount) ? 'active' : ''}`}
              onClick={() => setAmountStr(String(course.remainingAmount))}
            >
              كامل المتبقي ({formatPrice(course.remainingAmount)})
            </button>
          </div>
        </div>

        <div className="ds-field">
          <label>طريقة الدفع</label>
          <div className="ds-pay-methods-grid">
            {PAYMENT_METHODS.map((m) => (
              <button
                key={m.id}
                type="button"
                className={`ds-pay-method-card ${method === m.id ? 'active' : ''}`}
                onClick={() => setMethod(m.id)}
              >
                {m.icon}
                <span>{m.label}</span>
                {method === m.id && (
                  <Check size={14} style={{ marginRight: 'auto', color: '#059669' }} />
                )}
              </button>
            ))}
          </div>
        </div>

        <div className="ds-field">
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Calendar size={16} color="#059669" /> تاريخ التحصيل
          </label>
          <DatePicker value={date} onChange={(val) => setDate(val || today())} portal />
        </div>

        <StaffRecorderField value={recordedByName} onChange={setRecordedByName} />

        <div className="ds-field">
          <label>بيان أو ملاحظات التحصيل</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="مثال: سداد قسط عبر إنستاباي، كاش بالاستقبال..."
          />
        </div>

        <div className="ds-calculation-card">
          <div className="ds-calc-item">
            <span>المتبقي حالياً:</span>
            <span>{formatPrice(course.remainingAmount)}</span>
          </div>
          {parsedAmount > 0 && (
            <div className="ds-calc-item" style={{ color: '#059669' }}>
              <span>المبلغ المسدد الآن:</span>
              <span>- {formatPrice(parsedAmount)}</span>
            </div>
          )}
          <div className="ds-calc-item highlight">
            <span>المتبقي بعد السداد:</span>
            <span style={{ color: newRemaining > 0 ? '#b45309' : '#059669' }}>
              {newRemaining > 0 ? formatPrice(newRemaining) : 'صفر (تم اكتمال السداد بالكامل 🎉)'}
            </span>
          </div>
        </div>

        <div className="ds-modal-actions-sticky">
          <button
            type="button"
            onClick={onClose}
            className="ds-btn-outline"
            disabled={busy}
          >
            إلغاء
          </button>
          <button
            type="submit"
            className="ds-btn-main"
            disabled={busy}
          >
            {busy ? 'جاري التسجيل...' : `تأكيد استلام ${parsedAmount > 0 ? formatPrice(parsedAmount) : ''}`}
          </button>
        </div>
      </form>
    </Modal>
  );
}
