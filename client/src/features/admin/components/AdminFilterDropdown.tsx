import { Check, ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export interface AdminDropdownOption {
  value: string;
  label: string;
  subtitle?: string;
  metaPill?: string;
  dotColor?: string;
}

interface AdminFilterDropdownProps {
  value: string;
  onChange: (value: string) => void;
  options: AdminDropdownOption[];
  allLabel?: string;
  headerLabel: string;
  icon?: ReactNode;
  allowClear?: boolean;
  fullWidth?: boolean;
  alignEnd?: boolean;
  portal?: boolean;
}

export function AdminFilterDropdown({
  value,
  onChange,
  options,
  allLabel,
  headerLabel,
  icon,
  allowClear = true,
  fullWidth = false,
  alignEnd = false,
  portal = false,
}: AdminFilterDropdownProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; width: number }>({
    top: 80,
    left: 16,
    width: 280,
  });
  const rootRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const updateCoords = () => {
    if (!portal || !rootRef.current) return;
    const rect = rootRef.current.getBoundingClientRect();
    const width = Math.min(Math.max(rect.width, 260), window.innerWidth - 24);
    const spaceBelow = window.innerHeight - rect.bottom;
    const estHeight = Math.min(340, options.length * 46 + 64);
    const top =
      spaceBelow >= estHeight || spaceBelow >= rect.top
        ? Math.min(rect.bottom + 6, window.innerHeight - estHeight - 12)
        : Math.max(12, rect.top - estHeight - 6);
    const preferredLeft = rect.right - width;
    const left = Math.max(
      12,
      Math.min(preferredLeft < 12 ? rect.left : preferredLeft, window.innerWidth - width - 12),
    );
    setCoords({ top, left, width });
  };

  useEffect(() => {
    if (!open) return;
    updateCoords();
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        rootRef.current &&
        !rootRef.current.contains(target) &&
        (!popoverRef.current || !popoverRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', updateCoords);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', updateCoords);
    };
  }, [open]);

  const activeOption = options.find((opt) => opt.value === value);
  const triggerText = activeOption?.label || allLabel || headerLabel;

  const menuPopover = open ? (
    <div
      ref={popoverRef}
      className="dropdown-menu-popover"
      role="menu"
      dir="rtl"
      style={
        portal
          ? {
              position: 'fixed',
              top: `${coords.top}px`,
              left: `${coords.left}px`,
              right: 'auto',
              width: `${coords.width}px`,
              zIndex: 100000,
            }
          : undefined
      }
    >
      <div className="dropdown-popover-header">
        <span>{headerLabel}</span>
        {allowClear && value && (
          <button
            type="button"
            className="popover-clear-btn"
            onClick={() => {
              onChange('');
              setOpen(false);
            }}
          >
            عرض الكل
          </button>
        )}
      </div>

      <div className="dropdown-options-list">
        {allLabel && (
          <button
            type="button"
            className={`dropdown-option-item ${!value ? 'is-selected' : ''}`}
            onClick={() => {
              onChange('');
              setOpen(false);
            }}
          >
            <span className="option-title-text">{allLabel}</span>
            {!value && <Check size={14} className="option-check-icon" />}
          </button>
        )}

        {options.map((opt) => {
          const isSelected = value === opt.value;
          return (
            <button
              type="button"
              key={opt.value}
              className={`dropdown-option-item ${isSelected ? 'is-selected' : ''}`}
              onClick={() => {
                onChange(opt.value);
                setOpen(false);
              }}
            >
              <div
                className="option-details-wrap"
                style={{ flexDirection: 'row', alignItems: 'center', gap: '8px' }}
              >
                {opt.dotColor && (
                  <span
                    className="dropdown-status-dot"
                    style={{ backgroundColor: opt.dotColor }}
                  />
                )}
                <div className="option-details-wrap">
                  <span className="option-title-text">{opt.label}</span>
                  {(opt.subtitle || opt.metaPill) && (
                    <div className="option-meta-tags">
                      {opt.subtitle && <span className="option-meta-pill">{opt.subtitle}</span>}
                      {opt.metaPill && <span className="option-price-pill">{opt.metaPill}</span>}
                    </div>
                  )}
                </div>
              </div>
              {isSelected && <Check size={14} className="option-check-icon" />}
            </button>
          );
        })}
      </div>
    </div>
  ) : null;

  return (
    <div
      className={`admin-custom-dropdown ${alignEnd ? 'align-end' : ''} ${fullWidth ? 'is-full-width' : ''}`}
      ref={rootRef}
    >
      <button
        type="button"
        className={`admin-dropdown-trigger ${open ? 'is-open' : ''} ${value ? 'has-value' : ''}`}
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        title={triggerText}
      >
        {activeOption?.dotColor ? (
          <span
            className="dropdown-status-dot"
            style={{ backgroundColor: activeOption.dotColor }}
          />
        ) : (
          icon && <span className="dropdown-trigger-icon">{icon}</span>
        )}
        <span className="dropdown-trigger-label">{triggerText}</span>
        <ChevronDown size={14} className={`dropdown-chevron ${open ? 'is-rotated' : ''}`} />
      </button>

      {menuPopover &&
        (portal && typeof document !== 'undefined'
          ? createPortal(menuPopover, document.body)
          : menuPopover)}
    </div>
  );
}
