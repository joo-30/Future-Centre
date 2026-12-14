import type { OnlineInterruptionReason } from '@future/shared';
import { AlertTriangle } from 'lucide-react';
import React, { useState } from 'react';
import { Modal } from '../../../components/ui';

interface OnlineInterruptionModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (reason: OnlineInterruptionReason, notes: string) => Promise<void>;
  patientName: string;
}

const REASONS: { id: OnlineInterruptionReason; label: string; icon: string }[] = [
  { id: 'connection_lost', label: 'انقطاع اتصال الإنترنت', icon: '📶' },
  { id: 'audio_video_issue', label: 'مشكلة في الصوت أو الكاميرا', icon: '🔇' },
  { id: 'doctor_interrupted', label: 'انقطاع من طرف الطبيبة (مكالمة/ظرف)', icon: '🩺' },
  { id: 'patient_interrupted', label: 'انقطاع أو طلب توقف من المريض', icon: '👤' },
  { id: 'other', label: 'سبب آخر', icon: '📝' },
];

export function OnlineInterruptionModal({
  open,
  onClose,
  onConfirm,
  patientName,
}: OnlineInterruptionModalProps) {
  const [reason, setReason] = useState<OnlineInterruptionReason>('connection_lost');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await onConfirm(reason, notes);
      onClose();
    } catch (err) {
      setError((err as Error).message || 'تعذر تسجيل الانقطاع');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="تسجيل انقطاع مؤقت في الاستشارة الأونلاين">
      <form
        onSubmit={handleSubmit}
        style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}
      >
        <div
          style={{
            background: '#fffbeb',
            border: '1.5px solid #fde68a',
            borderRadius: '10px',
            padding: '0.85rem 1rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.6rem',
            color: '#92400e',
            fontSize: '0.9rem',
          }}
        >
          <AlertTriangle size={18} style={{ flexShrink: 0 }} />
          <div>
            سيتم إيقاف عداد الكشف مؤقتاً للمريضة: <strong>{patientName}</strong>، ولن تُحسب مدة
            الانقطاع من وقت الكشف الفعلي.
          </div>
        </div>

        {error && (
          <div
            style={{
              padding: '0.65rem 0.9rem',
              background: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#b91c1c',
              borderRadius: '8px',
              fontSize: '0.85rem',
            }}
          >
            {error}
          </div>
        )}

        <div>
          <label
            style={{
              display: 'block',
              fontWeight: 800,
              fontSize: '0.88rem',
              marginBottom: '0.5rem',
              color: '#1e293b',
            }}
          >
            سبب انقطاع الاستشارة:
          </label>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: '0.5rem',
            }}
          >
            {REASONS.map((r) => {
              const active = reason === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setReason(r.id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    padding: '0.75rem 0.9rem',
                    borderRadius: '10px',
                    border: `1.5px solid ${active ? '#d97706' : '#e2e8f0'}`,
                    background: active ? '#fffbeb' : '#ffffff',
                    color: active ? '#92400e' : '#334155',
                    fontWeight: active ? 850 : 600,
                    cursor: 'pointer',
                    textAlign: 'right',
                  }}
                >
                  <span style={{ fontSize: '1.1rem' }}>{r.icon}</span>
                  <span style={{ fontSize: '0.85rem' }}>{r.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label
            style={{
              display: 'block',
              fontWeight: 800,
              fontSize: '0.88rem',
              marginBottom: '0.4rem',
              color: '#1e293b',
            }}
          >
            ملاحظات توضيحية (اختياري):
          </label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="مثال: فصل الراوتر عند المريضة وتم التواصل معها هاتفياً..."
            style={{
              width: '100%',
              padding: '0.65rem 0.85rem',
              borderRadius: '8px',
              border: '1.5px solid #cbd5e1',
              fontSize: '0.88rem',
            }}
          />
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: '0.6rem',
            marginTop: '0.5rem',
          }}
        >
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            style={{
              padding: '0.6rem 1.2rem',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              background: '#f8fafc',
              cursor: 'pointer',
              fontWeight: 700,
              fontSize: '0.88rem',
            }}
          >
            إلغاء
          </button>
          <button
            type="submit"
            disabled={busy}
            style={{
              padding: '0.6rem 1.4rem',
              borderRadius: '8px',
              border: 'none',
              background: '#d97706',
              color: '#ffffff',
              cursor: 'pointer',
              fontWeight: 800,
              fontSize: '0.88rem',
            }}
          >
            {busy ? 'جارٍ الحفظ...' : 'تأكيد إيقاف الاستشارة مؤقتاً'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
