import { useState } from 'react';
import { X, Pause, PhoneCall, AlertTriangle, Coffee, HelpCircle } from 'lucide-react';
import type { DoctorPauseReason } from '@future/shared';

interface DoctorPauseModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (reason: DoctorPauseReason, notes: string) => Promise<void>;
  isBusy: boolean;
}

export function DoctorPauseModal({ open, onClose, onConfirm, isBusy }: DoctorPauseModalProps) {
  const [reason, setReason] = useState<DoctorPauseReason>('break');
  const [notes, setNotes] = useState('');

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onConfirm(reason, notes.trim());
  };

  const reasonsList: {
    id: DoctorPauseReason;
    label: string;
    icon: React.ReactNode;
    desc: string;
  }[] = [
    {
      id: 'break',
      label: 'استراحة قصيرة',
      icon: <Coffee size={18} className="text-emerald-700" />,
      desc: 'استراحة لبضع دقائق بين الكشوفات لتناول مشروب أو استعادة النشاط',
    },
    {
      id: 'phone_call',
      label: 'مكالمة هاتفية',
      icon: <PhoneCall size={18} className="text-amber-600" />,
      desc: 'مكالمة عاجلة بخصوص حالة طبية أو مريض',
    },
    {
      id: 'emergency',
      label: 'ظرف طارئ',
      icon: <AlertTriangle size={18} className="text-rose-600" />,
      desc: 'ظرف طارئ مفاجئ يتطلب إيقاف استقبال الحالات مؤقتاً',
    },
    {
      id: 'other',
      label: 'سبب آخر',
      icon: <HelpCircle size={18} className="text-slate-600" />,
      desc: 'مناقشة إدارية، تنسيق ملفات، أو أمر آخر',
    },
  ];

  return (
    <div
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fadeIn"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden transform transition-all">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-slate-100 bg-slate-50/50">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-amber-100 text-amber-800">
              <Pause size={18} />
            </span>
            <div>
              <h3 className="font-bold text-slate-800 text-base">تسجيل توقف مؤقت للدكتورة</h3>
              <p className="text-xs text-slate-500">
                سيتوقف احتساب وقت الاستعداد ويُحسب التوقف في تحليل التأخير
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              سبب التوقف المؤقت:
            </label>
            <div className="grid grid-cols-1 gap-2">
              {reasonsList.map((item) => {
                const isSelected = reason === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setReason(item.id)}
                    className={`flex items-start gap-3 p-3 rounded-xl border text-right transition-all ${
                      isSelected
                        ? 'border-amber-400 bg-amber-50/70 shadow-sm ring-1 ring-amber-400'
                        : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <span className="mt-0.5">{item.icon}</span>
                    <div className="flex-1">
                      <div className="font-semibold text-xs text-slate-900">{item.label}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{item.desc}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              ملاحظات أو تفاصيل إضافية (اختياري):
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="مثال: مكالمة مع مستشفى بخصوص تحليل مريض..."
              maxLength={200}
              className="w-full text-xs px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
            />
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={isBusy}
              className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-100 transition-colors"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={isBusy}
              className="px-5 py-2 rounded-xl text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white shadow-sm transition-all"
            >
              {isBusy ? 'جارِ التسجيل...' : 'تأكيد التوقف المؤقت'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
