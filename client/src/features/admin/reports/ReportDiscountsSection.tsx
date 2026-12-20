import type { ReportDiscountItem } from '@future/shared';
import { Percent } from 'lucide-react';
import { formatPrice } from '../../../lib/api';

interface ReportDiscountsSectionProps {
  title: string;
  emptyText: string;
  discounts: ReportDiscountItem[];
  freeCount: number;
  discountedCount: number;
  totalDiscountsAmount: number;
  showDateColumn?: boolean;
}

/**
 * Displays discounted and complimentary (0 EGP) cases in Daily & Monthly clinic reports.
 */
export function ReportDiscountsSection({
  title,
  emptyText,
  discounts,
  freeCount,
  discountedCount,
  totalDiscountsAmount,
  showDateColumn = false,
}: ReportDiscountsSectionProps) {
  return (
    <div
      className="eod-table-container"
      style={{
        background: '#ffffff',
        border: '1.5px solid #e2e8f0',
        borderRadius: '14px',
        padding: '1.05rem 1.15rem',
        overflowX: 'auto',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.6rem',
          marginBottom: '0.75rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <Percent size={17} color="#059669" />
          <h3 style={{ fontSize: '0.96rem', fontWeight: 900, color: '#0f172a', margin: 0 }}>
            {title} ({discounts.length})
          </h3>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
          <span
            style={{
              padding: '0.2rem 0.6rem',
              borderRadius: '999px',
              background: '#ecfdf5',
              border: '1px solid #a7f3d0',
              color: '#065f46',
              fontSize: '0.75rem',
              fontWeight: 800,
            }}
          >
            بالمجان: {freeCount}
          </span>
          <span
            style={{
              padding: '0.2rem 0.6rem',
              borderRadius: '999px',
              background: '#fffbeb',
              border: '1px solid #fde68a',
              color: '#92400e',
              fontSize: '0.75rem',
              fontWeight: 800,
            }}
          >
            بخصم: {discountedCount}
          </span>
          <span
            style={{
              padding: '0.2rem 0.6rem',
              borderRadius: '999px',
              background: '#f8fafc',
              border: '1px solid #cbd5e1',
              color: '#0f172a',
              fontSize: '0.75rem',
              fontWeight: 850,
            }}
          >
            إجمالي الخصومات: {formatPrice(totalDiscountsAmount)}
          </span>
        </div>
      </div>

      {discounts.length === 0 ? (
        <div
          style={{
            padding: '0.75rem 0.9rem',
            background: '#f8fafc',
            borderRadius: '8px',
            color: '#64748b',
            fontSize: '0.83rem',
            fontWeight: 600,
          }}
        >
          {emptyText}
        </div>
      ) : (
        <table
          style={{
            width: '100%',
            borderCollapse: 'collapse',
            fontSize: '0.83rem',
            textAlign: 'right',
          }}
        >
          <thead>
            <tr style={{ borderBottom: '2px solid #e2e8f0', color: '#64748b', background: '#f8fafc' }}>
              {showDateColumn && (
                <th style={{ padding: '0.55rem 0.5rem', whiteSpace: 'nowrap' }}>التاريخ</th>
              )}
              <th style={{ padding: '0.55rem 0.5rem', minWidth: '130px' }}>المريض</th>
              <th style={{ padding: '0.55rem 0.5rem' }}>الخدمة / الباقة</th>
              <th style={{ padding: '0.55rem 0.5rem', whiteSpace: 'nowrap' }}>السعر الرسمي</th>
              <th style={{ padding: '0.55rem 0.5rem', whiteSpace: 'nowrap' }}>المدفوع</th>
              <th style={{ padding: '0.55rem 0.5rem', whiteSpace: 'nowrap' }}>قيمة الخصم</th>
              <th style={{ padding: '0.55rem 0.5rem', whiteSpace: 'nowrap' }}>المسجّل</th>
            </tr>
          </thead>
          <tbody>
            {discounts.map((d, idx) => {
              const isFree = d.kind === 'free';
              return (
                <tr
                  key={`${d.reference || d.patientName}-${d.date}-${idx}`}
                  style={{ borderBottom: '1px solid #f1f5f9' }}
                >
                  {showDateColumn && (
                    <td style={{ padding: '0.55rem 0.5rem', whiteSpace: 'nowrap', color: '#475569' }}>
                      {d.date}
                    </td>
                  )}
                  <td style={{ padding: '0.55rem 0.5rem', fontWeight: 800, color: '#0f172a' }}>
                    {d.patientName}
                  </td>
                  <td style={{ padding: '0.55rem 0.5rem', color: '#334155' }}>
                    {d.serviceTitle}
                  </td>
                  <td style={{ padding: '0.55rem 0.5rem', color: '#64748b', whiteSpace: 'nowrap' }}>
                    {formatPrice(d.originalPrice)}
                  </td>
                  <td style={{ padding: '0.55rem 0.5rem', fontWeight: 800, color: '#0f172a', whiteSpace: 'nowrap' }}>
                    {d.paidPrice === 0 ? '0 ج.م' : formatPrice(d.paidPrice)}
                  </td>
                  <td style={{ padding: '0.55rem 0.5rem', whiteSpace: 'nowrap' }}>
                    <span
                      style={{
                        display: 'inline-block',
                        padding: '0.16rem 0.55rem',
                        borderRadius: '999px',
                        fontSize: '0.74rem',
                        fontWeight: 800,
                        background: isFree ? '#ecfdf5' : '#fffbeb',
                        color: isFree ? '#15803d' : '#b45309',
                        border: `1px solid ${isFree ? '#86efac' : '#fde68a'}`,
                      }}
                    >
                      {isFree
                        ? `بالمجان (-${formatPrice(d.discountAmount)})`
                        : `خصم ${formatPrice(d.discountAmount)}`}
                    </span>
                  </td>
                  <td style={{ padding: '0.55rem 0.5rem', color: '#475569', whiteSpace: 'nowrap' }}>
                    {d.recordedByName || 'إدارة العيادة'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}
