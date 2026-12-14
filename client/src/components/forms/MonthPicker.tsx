import { Calendar as CalendarIcon, ChevronDown, ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { today as getTodayStr } from '../../lib/api';

const ARABIC_MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

function shiftMonth(monthStr: string, delta: number): string {
  const [y, m] = monthStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1 + delta, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function formatArabicMonthYear(monthStr: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthStr);
  if (!match) return monthStr;
  const year = match[1];
  const idx = Number(match[2]) - 1;
  return `${ARABIC_MONTHS[idx] || match[2]} ${year}`;
}

interface MonthPickerProps {
  value: string; // YYYY-MM
  onChange: (val: string) => void;
}

export function MonthPicker({ value, onChange }: MonthPickerProps) {
  const currentMonth = getTodayStr().slice(0, 7);
  const activeValue = /^\d{4}-\d{2}$/.test(value) ? value : currentMonth;
  const [selYear, selMonth] = activeValue.split('-').map(Number);

  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(selYear);
  const [coords, setCoords] = useState<{ top: number; left: number; width: number }>({
    top: 80,
    left: 20,
    width: 288,
  });

  const triggerRef = useRef<HTMLDivElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setViewYear(selYear);
    }
  }, [open, selYear]);

  const updateCoords = () => {
    if (!triggerRef.current || typeof window === 'undefined') return;
    const rect = triggerRef.current.getBoundingClientRect();
    const width = Math.min(296, window.innerWidth - 24);
    const estHeight = 290;
    const spaceBelow = window.innerHeight - rect.bottom;
    const top =
      spaceBelow >= estHeight || spaceBelow >= rect.top
        ? Math.min(rect.bottom + 8, window.innerHeight - estHeight - 12)
        : Math.max(12, rect.top - estHeight - 8);
    const preferredLeft = rect.right - width;
    const left = Math.max(12, Math.min(preferredLeft, window.innerWidth - width - 12));
    setCoords({ top, left, width });
  };

  useLayoutEffect(() => {
    if (open) updateCoords();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (triggerRef.current?.contains(t) || popupRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', updateCoords);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', updateCoords);
    };
  }, [open]);

  const selectMonth = (monthIndex1Based: number) => {
    const formatted = `${viewYear}-${String(monthIndex1Based).padStart(2, '0')}`;
    onChange(formatted);
    setOpen(false);
  };

  return (
    <>
      <div
        ref={triggerRef}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.25rem',
          background: '#f1f5f9',
          padding: '0.25rem',
          borderRadius: '11px',
          border: '1px solid #e2e8f0',
          direction: 'rtl',
        }}
      >
        <button
          type="button"
          onClick={() => onChange(shiftMonth(activeValue, -1))}
          style={{
            border: 'none',
            background: '#ffffff',
            borderRadius: '8px',
            width: '30px',
            height: '30px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            color: '#334155',
            boxShadow: '0 1px 2px rgba(15, 23, 42, 0.06)',
          }}
          title="الشهر السابق"
          aria-label="الشهر السابق"
        >
          <ChevronRight size={16} />
        </button>

        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-label="اختيار الشهر والسنة"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            padding: '0.32rem 0.75rem',
            border: 'none',
            borderRadius: '8px',
            background: open ? '#ecfdf5' : '#ffffff',
            color: open ? '#065f46' : '#0f172a',
            fontWeight: 800,
            fontSize: '0.86rem',
            cursor: 'pointer',
            minWidth: '142px',
            justifyContent: 'center',
            boxShadow: '0 1px 2px rgba(15, 23, 42, 0.06)',
          }}
        >
          <CalendarIcon size={15} color="#059669" />
          <span>{formatArabicMonthYear(activeValue)}</span>
          <ChevronDown
            size={14}
            color="#64748b"
            style={{
              transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
              transition: 'transform 0.15s ease',
            }}
          />
        </button>

        <button
          type="button"
          onClick={() => onChange(shiftMonth(activeValue, 1))}
          style={{
            border: 'none',
            background: '#ffffff',
            borderRadius: '8px',
            width: '30px',
            height: '30px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            color: '#334155',
            boxShadow: '0 1px 2px rgba(15, 23, 42, 0.06)',
          }}
          title="الشهر التالي"
          aria-label="الشهر التالي"
        >
          <ChevronLeft size={16} />
        </button>
      </div>

      {open &&
        createPortal(
          <div
            ref={popupRef}
            className="eod-no-print"
            style={{
              position: 'fixed',
              top: `${coords.top}px`,
              left: `${coords.left}px`,
              width: `${coords.width}px`,
              background: '#ffffff',
              border: '1.5px solid #e2e8f0',
              borderRadius: '16px',
              boxShadow: '0 20px 40px -12px rgba(15, 23, 42, 0.25)',
              padding: '0.85rem',
              zIndex: 10050,
              direction: 'rtl',
            }}
          >
            {/* Year Header */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: '0.75rem',
                paddingBottom: '0.6rem',
                borderBottom: '1px solid #f1f5f9',
              }}
            >
              <button
                type="button"
                onClick={() => setViewYear((y) => y - 1)}
                style={{
                  border: '1px solid #e2e8f0',
                  background: '#f8fafc',
                  borderRadius: '8px',
                  width: '32px',
                  height: '32px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  color: '#334155',
                }}
                aria-label="السنة السابقة"
              >
                <ChevronRight size={16} />
              </button>

              <span style={{ fontWeight: 900, fontSize: '1rem', color: '#0f172a' }}>{viewYear}</span>

              <button
                type="button"
                onClick={() => setViewYear((y) => y + 1)}
                style={{
                  border: '1px solid #e2e8f0',
                  background: '#f8fafc',
                  borderRadius: '8px',
                  width: '32px',
                  height: '32px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  color: '#334155',
                }}
                aria-label="السنة التالية"
              >
                <ChevronLeft size={16} />
              </button>
            </div>

            {/* 12 Arabic Months Grid */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: '0.45rem',
              }}
            >
              {ARABIC_MONTHS.map((name, idx) => {
                const mNum = idx + 1;
                const isoMonth = `${viewYear}-${String(mNum).padStart(2, '0')}`;
                const isSelected = viewYear === selYear && mNum === selMonth;
                const isCurrent = isoMonth === currentMonth;

                return (
                  <button
                    key={isoMonth}
                    type="button"
                    onClick={() => selectMonth(mNum)}
                    style={{
                      padding: '0.52rem 0.35rem',
                      borderRadius: '10px',
                      border: isSelected
                        ? '1.5px solid #059669'
                        : isCurrent
                          ? '1.5px solid #10b981'
                          : '1px solid #f1f5f9',
                      background: isSelected
                        ? 'linear-gradient(135deg, #064e3b, #059669)'
                        : isCurrent
                          ? '#ecfdf5'
                          : '#f8fafc',
                      color: isSelected ? '#ffffff' : isCurrent ? '#065f46' : '#1e293b',
                      fontWeight: isSelected || isCurrent ? 800 : 600,
                      fontSize: '0.83rem',
                      cursor: 'pointer',
                      textAlign: 'center',
                      transition: 'all 0.12s ease',
                    }}
                  >
                    {name}
                  </button>
                );
              })}
            </div>

            {/* Footer Shortcuts */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '0.5rem',
                marginTop: '0.75rem',
                paddingTop: '0.6rem',
                borderTop: '1px solid #f1f5f9',
              }}
            >
              <button
                type="button"
                onClick={() => {
                  onChange(currentMonth);
                  setOpen(false);
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.3rem',
                  border: 'none',
                  background: '#ecfdf5',
                  color: '#047857',
                  borderRadius: '8px',
                  padding: '0.38rem 0.7rem',
                  fontWeight: 750,
                  fontSize: '0.78rem',
                  cursor: 'pointer',
                }}
              >
                <RotateCcw size={13} />
                <span>الشهر الحالي</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onChange(shiftMonth(currentMonth, -1));
                  setOpen(false);
                }}
                style={{
                  border: 'none',
                  background: '#f1f5f9',
                  color: '#334155',
                  borderRadius: '8px',
                  padding: '0.38rem 0.7rem',
                  fontWeight: 700,
                  fontSize: '0.78rem',
                  cursor: 'pointer',
                }}
              >
                الشهر الماضي
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
