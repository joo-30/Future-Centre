import type { DailyZakatStatus } from '@future/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, HeartHandshake} from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../../../components/Auth';
import { formatPrice } from '../../../lib/api';
import { adminApi } from '../../../lib/portal-api';

interface DailyZakatCardProps {
  date: string;
  initialStatus?: DailyZakatStatus;
  compact?: boolean;
  onSettled?: () => void;
}

function formatCasesText(count: number): string {
  if (count === 1) return 'حالة واحدة';
  if (count === 2) return 'حالتان';
  if (count >= 3 && count <= 10) return `${count} حالات`;
  return `${count} حالة`;
}

export function DailyZakatCard({
  date,
  initialStatus,
  compact = false,
  onSettled,
}: DailyZakatCardProps) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [errorMsg, setErrorMsg] = useState('');

  const zakatQuery = useQuery<DailyZakatStatus>({
    queryKey: ['admin', 'expenses', 'zakat', date],
    queryFn: () => adminApi.zakatStatus(date),
    initialData: initialStatus,
    enabled: Boolean(date),
  });

  const settleMutation = useMutation({
    mutationFn: () =>
      adminApi.settleZakat({
        date,
        createdByName: user?.name || 'إدارة العيادة',
      }),
    onSuccess: () => {
      setErrorMsg('');
      void queryClient.invalidateQueries({ queryKey: ['admin', 'expenses'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'analytics'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'daily-report'] });
      onSettled?.();
    },
    onError: (err: Error) => {
      setErrorMsg(err.message || 'تعذر خصم بند الزكاة حالياً.');
    },
  });

  const data = zakatQuery.data;
  if (!data || !data.enabled || data.ratePerCase <= 0) {
    return null;
  }

  return (
    <div className={`zakat-daily-card ${compact ? 'is-compact' : ''} ${data.isSettled ? 'is-settled' : ''}`}>
      <div className="zakat-daily-main">
        <div className="zakat-daily-icon-wrap">
          <HeartHandshake size={compact ? 18 : 20} />
        </div>
        <div className="zakat-daily-copy">
          <div className="zakat-daily-title-row">
            <strong>بند الزكاة اليومي ({date})</strong>
            <span className="zakat-rate-pill">{formatPrice(data.ratePerCase)} ج.م / حالة مكتملة</span>
          </div>
          <p className="zakat-daily-math">
            {data.completedCases === 0 ? (
              'لا توجد حالات مكتملة مسجلة في هذا اليوم حتى الآن.'
            ) : (
              <>
                {formatCasesText(data.completedCases)} × {formatPrice(data.ratePerCase)} ج.م ={' '}
                <b>{formatPrice(data.expectedAmount)} ج.م</b>
                {data.recordedAmount > 0 && data.remainingAmount > 0 && (
                  <span className="zakat-partial-note">
                    {' '}
                    (تم خصم {formatPrice(data.recordedAmount)} ج.م سابقاً • متبقي{' '}
                    {formatPrice(data.remainingAmount)} ج.م)
                  </span>
                )}
              </>
            )}
          </p>
        </div>
      </div>

      <div className="zakat-daily-actions">
        {data.completedCases === 0 ? (
          <span className="zakat-status-muted">بانتظار إتمام الكشوفات</span>
        ) : data.isSettled ? (
          <span className="zakat-status-done">
            <CheckCircle2 size={15} />
            <span>تم خصم {formatPrice(data.recordedAmount)} ج.م من الدرج</span>
          </span>
        ) : (
          <button
            type="button"
            className="zakat-settle-btn"
            disabled={settleMutation.isPending}
            onClick={() => settleMutation.mutate()}
          >
            <span>
              {settleMutation.isPending
                ? 'جارٍ الخصم...'
                : data.recordedAmount > 0
                  ? `استكمال الخصم (${formatPrice(data.remainingAmount)} ج.م)`
                  : `اعتماد وخصم (${formatPrice(data.remainingAmount)} ج.م)`}
            </span>
          </button>
        )}
      </div>

      {errorMsg && <div className="zakat-daily-error">{errorMsg}</div>}
    </div>
  );
}
