import { isDirectorRole } from '@future/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, Coins, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../../../components/Auth';
import { DatePicker } from '../../../components/forms/DatePicker';
import { formatPrice, today } from '../../../lib/api';
import { adminApi } from '../../../lib/portal-api';

interface InBodyCollectionModalProps {
  open: boolean;
  onClose: () => void;
  initialDate?: string;
}

const QUICK_PRICES = [70, 80, 100];

export function InBodyCollectionModal({
  open,
  onClose,
  initialDate,
}: InBodyCollectionModalProps) {
  const { user } = useAuth();
  const isDirector = isDirectorRole(user?.role);
  const queryClient = useQueryClient();

  const [date, setDate] = useState(initialDate || today());
  const [amount, setAmount] = useState('');
  const [patientName, setPatientName] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setDate(isDirector && initialDate ? initialDate : today());
      setError('');
    }
  }, [open, initialDate, isDirector]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const listQuery = useQuery({
    queryKey: ['admin', 'inbody-collections', date],
    queryFn: () => adminApi.inbodyCollectionsList(date),
    enabled: open && Boolean(date),
  });

  const invalidateAll = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin', 'inbody-collections'] }),
      queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] }),
      queryClient.invalidateQueries({ queryKey: ['admin', 'daily-report'] }),
      queryClient.invalidateQueries({ queryKey: ['admin', 'monthly-report'] }),
      queryClient.invalidateQueries({ queryKey: ['admin', 'expenses'] }),
      queryClient.invalidateQueries({ queryKey: ['admin', 'analytics'] }),
    ]);

  const createMutation = useMutation({
    mutationFn: (payload: { date: string; amount: number; patientName?: string; notes?: string }) =>
      adminApi.createInbodyCollection(payload),
    onSuccess: async () => {
      setAmount('');
      setPatientName('');
      setNotes('');
      setError('');
      await invalidateAll();
    },
    onError: (err: Error) => {
      setError(err.message || 'تعذر تسجيل تحصيل InBody.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => adminApi.deleteInbodyCollection(id),
    onSuccess: async () => {
      await invalidateAll();
    },
    onError: (err: Error) => {
      setError(err.message || 'تعذر حذف السجل.');
    },
  });

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('يرجى إدخال سعر InBody بشكل صحيح (أكبر من صفر).');
      return;
    }
    createMutation.mutate({
      date,
      amount: numericAmount,
      patientName: patientName.trim() || undefined,
      notes: notes.trim() || undefined,
    });
  };

  const items = listQuery.data?.items || [];
  const totalAmount = listQuery.data?.totalAmount || 0;

  return createPortal(
    <div
      className="expenses-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="inbody-collection-title"
      style={{ zIndex: 1400 }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="expenses-modal-card" dir="rtl" style={{ maxWidth: '560px' }}>
        {/* Header matching clinic design system */}
        <div className="expenses-modal-header">
          <div className="expenses-modal-title-wrap">
            <span className="expenses-modal-icon">
              <Activity size={18} />
            </span>
            <div>
              <h2 id="inbody-collection-title">تحصيل InBody (منفصل عن السجل)</h2>
              <p>يُضاف مباشرة لدرج اليوم والتقرير اليومي والشهري دون الارتباط بسجل القياسات</p>
            </div>
          </div>
          <button
            type="button"
            className="expenses-modal-close"
            onClick={onClose}
            aria-label="إغلاق نافذة تحصيل InBody"
          >
            <X size={18} />
          </button>
        </div>

        <div className="expenses-modal-scroll-body">
          <form className="expenses-quick-form" onSubmit={handleSubmit}>
            {isDirector && (
              <div className="exp-field">
                <label className="exp-section-mini-label">التاريخ</label>
                <DatePicker value={date} onChange={setDate} />
              </div>
            )}

            <div className="exp-step-head">
              <span className="exp-step-num">1</span>
              <span className="exp-section-mini-label">سعر فحص InBody (ج.م)</span>
            </div>

            <div className="exp-category-chips" style={{ marginBottom: '0.5rem' }}>
              {QUICK_PRICES.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={`exp-chip ${amount === String(preset) ? 'is-active' : ''}`}
                  onClick={() => setAmount(String(preset))}
                >
                  <Coins size={14} />
                  <span>{preset} ج.م</span>
                </button>
              ))}
            </div>

            <div className="exp-field">
              <input
                type="number"
                min={1}
                max={100000}
                step="any"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="اكتب السعر المحصّل (مثال: 70 أو 80)..."
                autoFocus
                style={{
                  fontSize: '1.05rem',
                  fontWeight: 800,
                }}
              />
            </div>

            <div className="exp-step-head" style={{ marginTop: '0.25rem' }}>
              <span className="exp-step-num">2</span>
              <span className="exp-section-mini-label">بيانات إضافية (اختياري)</span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
              <div className="exp-field">
                <input
                  type="text"
                  value={patientName}
                  onChange={(e) => setPatientName(e.target.value)}
                  placeholder="اسم الحالة (اختياري)"
                  maxLength={100}
                />
              </div>
              <div className="exp-field">
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="ملاحظات (اختياري)"
                  maxLength={250}
                />
              </div>
            </div>

            {error && (
              <div
                style={{
                  color: '#be123c',
                  background: '#fff1f2',
                  border: '1px solid #fecdd3',
                  borderRadius: '10px',
                  padding: '0.6rem 0.85rem',
                  fontSize: '0.86rem',
                  fontWeight: 700,
                }}
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              className="exp-submit-btn"
              disabled={createMutation.isPending}
              style={{
                width: '100%',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.45rem',
              }}
            >
              <Plus size={18} />
              <span>{createMutation.isPending ? 'جاري التسجيل...' : 'تسجيل تحصيل InBody'}</span>
            </button>
          </form>

          {/* Today's InBody Collections List */}
          <div style={{ padding: '0 20px 20px' }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingTop: '0.85rem',
                borderTop: '1px solid #e2e8f0',
                marginBottom: '0.6rem',
              }}
            >
              <span
                style={{
                  fontSize: '0.9rem',
                  fontWeight: 800,
                  color: '#1e293b',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                }}
              >
                <Coins size={16} color="#059669" />
                تحصيلات InBody ({items.length})
              </span>
              <strong style={{ color: '#059669', fontSize: '0.96rem', fontWeight: 900 }}>
                الإجمالي: {formatPrice(totalAmount)}
              </strong>
            </div>

            {listQuery.isLoading ? (
              <div style={{ fontSize: '0.86rem', color: '#475569', padding: '0.5rem 0' }}>
                جاري التحميل...
              </div>
            ) : items.length === 0 ? (
              <div
                style={{
                  fontSize: '0.86rem',
                  color: '#475569',
                  background: '#f8fafc',
                  border: '1px dashed #cbd5e1',
                  borderRadius: '10px',
                  padding: '0.85rem',
                  textAlign: 'center',
                  fontWeight: 600,
                }}
              >
                لا توجد تحصيلات InBody مسجلة لهذا اليوم بعد.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {items.map((item) => (
                  <div
                    key={item.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.6rem',
                      padding: '0.65rem 0.85rem',
                      borderRadius: '11px',
                      background: '#f0fdf4',
                      border: '1px solid #bbf7d0',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 800, fontSize: '0.92rem', color: '#0f172a' }}>
                        {item.patientName || 'حالة InBody'} —{' '}
                        <span style={{ color: '#059669' }}>{formatPrice(item.amount)}</span>
                      </div>
                      {(item.notes || item.recordedByName) && (
                        <div style={{ fontSize: '0.78rem', color: '#475569', marginTop: '2px' }}>
                          {[item.notes, item.recordedByName ? `بواسطة ${item.recordedByName}` : '']
                            .filter(Boolean)
                            .join(' • ')}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm('هل أنت متأكد من حذف هذا التحصيل؟')) {
                          deleteMutation.mutate(item.id);
                        }
                      }}
                      disabled={deleteMutation.isPending}
                      title="حذف"
                      style={{
                        background: '#ffffff',
                        border: '1px solid #fecdd3',
                        color: '#be123c',
                        borderRadius: '8px',
                        width: '32px',
                        height: '32px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                      }}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
