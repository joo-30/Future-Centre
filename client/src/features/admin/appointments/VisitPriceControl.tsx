import { formatPrice } from '../../../lib/api';

interface VisitPriceControlProps {
  value: string;
  onChange: (next: string) => void;
  catalogPrice?: number | null;
  label?: string;
  helper?: string;
  disabled?: boolean;
}

/**
 * Reusable price field with one-tap clinic shortcuts (Standard / 50% Discount / Free 0 EGP)
 * so receptionists can easily record discounts or complimentary consultations and follow-ups.
 */
export function VisitPriceControl({
  value,
  onChange,
  catalogPrice,
  label = 'رسوم الكشف / الخصم (ج.م)',
  helper = 'اتركي السعر الرسمي أو اضغطي خصم / بالمجان أو اكتبي المبلغ المتفق عليه.',
  disabled = false,
}: VisitPriceControlProps) {
  const trimmed = value.trim();
  const parsed = trimmed !== '' && !isNaN(Number(trimmed)) ? Number(trimmed) : null;
  const hasCatalog = typeof catalogPrice === 'number' && catalogPrice > 0;
  const halfPrice = hasCatalog && catalogPrice >= 2 ? Math.round(catalogPrice / 2) : null;
  const isFree = parsed === 0;
  const discountDiff =
    hasCatalog && parsed !== null && parsed > 0 && parsed < catalogPrice
      ? catalogPrice - parsed
      : 0;

  return (
    <div
      style={{
        padding: '12px 14px',
        borderRadius: '12px',
        background: isFree ? '#f0fdf4' : discountDiff > 0 ? '#fffbeb' : '#f8fafc',
        border: `1.5px solid ${isFree ? '#86efac' : discountDiff > 0 ? '#fde68a' : '#dbe6d5'}`,
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        width: '100%',
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          flexWrap: 'wrap',
        }}
      >
        <span style={{ fontWeight: 800, fontSize: '13.5px', color: '#143722' }}>{label}</span>
        {isFree ? (
          <span
            style={{
              padding: '2px 9px',
              borderRadius: '999px',
              background: '#dcfce7',
              color: '#15803d',
              border: '1px solid #86efac',
              fontSize: '11.5px',
              fontWeight: 800,
            }}
          >
            كشف / متابعة بالمجان (0 ج.م)
          </span>
        ) : discountDiff > 0 ? (
          <span
            style={{
              padding: '2px 9px',
              borderRadius: '999px',
              background: '#fef3c7',
              color: '#92400e',
              border: '1px solid #fcd34d',
              fontSize: '11.5px',
              fontWeight: 800,
            }}
          >
            خصم {formatPrice(discountDiff)} ج.م
          </span>
        ) : null}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
        <input
          type="number"
          min={0}
          max={100000}
          disabled={disabled}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={hasCatalog ? String(catalogPrice) : '0'}
          style={{
            padding: '9px 12px',
            borderRadius: '9px',
            border: '1.5px solid #cbd5e1',
            background: '#ffffff',
            fontSize: '15px',
            fontWeight: 700,
            color: '#0f172a',
            width: '140px',
            maxWidth: '100%',
            boxSizing: 'border-box',
          }}
        />
        <span style={{ fontSize: '13px', fontWeight: 700, color: '#475569' }}>جنيه مصري</span>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
        {hasCatalog && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChange(String(catalogPrice))}
            style={{
              minHeight: '36px',
              padding: '5px 11px',
              borderRadius: '999px',
              fontSize: '12px',
              fontWeight: 700,
              cursor: disabled ? 'not-allowed' : 'pointer',
              border: parsed === catalogPrice ? '1.5px solid #14442a' : '1px solid #cbd5e1',
              background: parsed === catalogPrice ? '#14442a' : '#ffffff',
              color: parsed === catalogPrice ? '#ffffff' : '#1e293b',
            }}
          >
            السعر الرسمي ({formatPrice(catalogPrice)} ج.م)
          </button>
        )}
        {halfPrice !== null && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChange(String(halfPrice))}
            style={{
              minHeight: '36px',
              padding: '5px 11px',
              borderRadius: '999px',
              fontSize: '12px',
              fontWeight: 700,
              cursor: disabled ? 'not-allowed' : 'pointer',
              border: parsed === halfPrice ? '1.5px solid #b45309' : '1px solid #fcd34d',
              background: parsed === halfPrice ? '#b45309' : '#fffbeb',
              color: parsed === halfPrice ? '#ffffff' : '#92400e',
            }}
          >
            خصم 50% ({formatPrice(halfPrice)} ج.م)
          </button>
        )}
        <button
          type="button"
          disabled={disabled}
          onClick={() => onChange('0')}
          style={{
            minHeight: '36px',
            padding: '5px 11px',
            borderRadius: '999px',
            fontSize: '12px',
            fontWeight: 800,
            cursor: disabled ? 'not-allowed' : 'pointer',
            border: isFree ? '1.5px solid #15803d' : '1px solid #86efac',
            background: isFree ? '#15803d' : '#f0fdf4',
            color: isFree ? '#ffffff' : '#166534',
          }}
        >
          بالمجان (0 ج.م)
        </button>
      </div>

      {helper && (
        <small style={{ fontSize: '11.5px', color: '#55725d', lineHeight: 1.5 }}>{helper}</small>
      )}
    </div>
  );
}
