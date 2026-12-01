import type { DevicePackage } from '@future/shared';
import {
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import React, { useState } from 'react';
import { Modal } from '../../../components/ui';
import { formatPrice } from '../../../lib/api';
import { adminApi } from '../../../lib/portal-api';

interface ManagePackagesModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  packages: DevicePackage[];
}

export function ManagePackagesModal({
  open,
  onClose,
  onSaved,
  packages,
}: ManagePackagesModalProps) {
  const [editingPkg, setEditingPkg] = useState<Partial<DevicePackage> | null>(null);
  const [isNew, setIsNew] = useState(false);

  const [name, setName] = useState('');
  const [deviceType, setDeviceType] = useState('');
  const [defaultPriceStr, setDefaultPriceStr] = useState<string>('');
  const [defaultSessionsStr, setDefaultSessionsStr] = useState<string>('');
  const [description, setDescription] = useState('');
  const [active, setActive] = useState(true);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const openNew = () => {
    setIsNew(true);
    setEditingPkg({});
    setName('');
    setDeviceType('');
    setDefaultPriceStr('');
    setDefaultSessionsStr('');
    setDescription('');
    setActive(true);
    setError('');
  };

  const openEdit = (pkg: DevicePackage) => {
    setIsNew(false);
    setEditingPkg(pkg);
    setName(pkg.name);
    setDeviceType(pkg.deviceType || '');
    setDefaultPriceStr(pkg.defaultPrice > 0 ? String(pkg.defaultPrice) : '');
    setDefaultSessionsStr(pkg.defaultSessions > 0 ? String(pkg.defaultSessions) : '');
    setDescription(pkg.description || '');
    setActive(pkg.active !== false);
    setError('');
  };

  const cancelForm = () => {
    setEditingPkg(null);
    setIsNew(false);
    setError('');
  };

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError('اسم الجهاز أو البرنامج مطلوب.');
      return;
    }

    const priceNum = defaultPriceStr.trim() ? Number(defaultPriceStr) : 0;
    if (defaultPriceStr.trim() && (isNaN(priceNum) || priceNum < 0)) {
      setError('يرجى إدخال سعر افتراضي صحيح للباكدج.');
      return;
    }

    const sessionsNum = defaultSessionsStr.trim() ? Number(defaultSessionsStr) : 0;
    if (defaultSessionsStr.trim() && (isNaN(sessionsNum) || sessionsNum < 0 || !Number.isInteger(sessionsNum))) {
      setError('يرجى تحديد عدد جلسات صحيح.');
      return;
    }

    setBusy(true);
    setError('');

    try {
      if (isNew) {
        await adminApi.saveDevicePackage({
          name: name.trim(),
          deviceType: deviceType.trim(),
          defaultPrice: priceNum,
          defaultSessions: sessionsNum,
          description: description.trim(),
          active,
        });
      } else if (editingPkg?.id) {
        await adminApi.updateDevicePackage(editingPkg.id, {
          name: name.trim(),
          deviceType: deviceType.trim(),
          defaultPrice: priceNum,
          defaultSessions: sessionsNum,
          description: description.trim(),
          active,
        });
      }
      setEditingPkg(null);
      setIsNew(false);
      onSaved();
    } catch (err) {
      setError((err as Error).message || 'تعذر حفظ الباقة.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(pkgId: string, pkgName: string) {
    if (!window.confirm(`هل أنت متأكد من حذف جهاز "${pkgName}" من قائمة الباقات؟`)) return;
    setBusy(true);
    try {
      await adminApi.deleteDevicePackage(pkgId);
      onSaved();
    } catch (err) {
      alert((err as Error).message || 'تعذر الحذف.');
    } finally {
      setBusy(false);
    }
  }

  const priceNum = Number(defaultPriceStr) || 0;
  const sessionsNum = Number(defaultSessionsStr) || 1;
  const ratePerSession = sessionsNum > 0 ? Math.round(priceNum / sessionsNum) : 0;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="إدارة برامج وأجهزة التفتيت والأسعار الافتراضية"
    >
      <div className="ds-pkg-admin-wrap">
        {/* Banner with Context and Add Action */}
        {!editingPkg && (
          <div className="ds-pkg-admin-banner">
            <div className="ds-pkg-admin-banner-text">
              <span className="ds-pkg-admin-banner-title">
                برامج وأجهزة المركز المعتمدة ({packages.length} أجهزة)
              </span>
              <span className="ds-pkg-admin-banner-sub">
                تعديل الأسعار الافتراضية أو إضافة أجهزة وتقنيات جديدة لعيادة التغذية والقوام.
              </span>
            </div>
            <button
              type="button"
              onClick={openNew}
              className="ds-btn-main"
              style={{ padding: '0.55rem 1.1rem', fontSize: '0.86rem' }}
            >
              <Plus size={16} /> إضافة جهاز جديد
            </button>
          </div>
        )}

        {/* Add / Edit Form View */}
        {editingPkg ? (
          <form onSubmit={handleSave} className="ds-pkg-form-view">
            <div className="ds-pkg-form-header">
              <h3>
                {isNew ? (
                  <>
                    <Plus size={18} color="#059669" />
                    <span>إضافة جهاز أو باقة جديدة للعيادة</span>
                  </>
                ) : (
                  <>
                    <Pencil size={18} color="#059669" />
                    <span>تعديل بيانات: {editingPkg.name}</span>
                  </>
                )}
              </h3>
              <button
                type="button"
                onClick={cancelForm}
                className="ds-btn-icon-tiny"
                title="إلغاء والعودة"
              >
                <X size={16} />
              </button>
            </div>

            {error && (
              <div
                style={{
                  background: '#fef2f2',
                  border: '1px solid #fecaca',
                  color: '#b91c1c',
                  padding: '0.65rem 0.85rem',
                  borderRadius: '8px',
                  fontSize: '0.86rem',
                  fontWeight: 700,
                }}
              >
                {error}
              </div>
            )}

            {/* Field 1: Device Name */}
            <div className="ds-field">
              <label>اسم الجهاز / البرنامج *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="مثال: الجهاز الألماني، كرايو تجميد الدهون، كافيتيشن مزدوج..."
              />
            </div>

            {/* Field 2: Technology Type (Optional) */}
            <div className="ds-field">
              <label>نوع التقنية / التخصص (اختياري)</label>
              <input
                type="text"
                value={deviceType}
                onChange={(e) => setDeviceType(e.target.value)}
                placeholder="اكتبي نوع التقنية يدوياً (اختياري)..."
              />
            </div>

            {/* Field 3 & 4: Price and Sessions (Optional) */}
            <div className="ds-form-row">
              <div className="ds-field" style={{ flex: 1 }}>
                <label>السعر الافتراضي للباكدج (ج.م) (اختياري)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={defaultPriceStr}
                  onChange={(e) => setDefaultPriceStr(e.target.value.replace(/[^0-9]/g, ''))}
                  placeholder="مثال: 5500 (اختياري)"
                />
              </div>

              <div className="ds-field" style={{ flex: 1 }}>
                <label>عدد الجلسات الافتراضي (اختياري)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={defaultSessionsStr}
                  onChange={(e) => setDefaultSessionsStr(e.target.value.replace(/[^0-9]/g, ''))}
                  placeholder="مثال: 5 (اختياري)"
                />
              </div>
            </div>

            {/* Live calculated rate banner */}
            {priceNum > 0 && sessionsNum > 0 && (
              <div className="ds-pkg-live-rate">
                <span>متوسط سعر الجلسة الفردية داخل الباقة:</span>
                <strong style={{ color: '#065f46', fontSize: '0.98rem' }}>
                  {formatPrice(ratePerSession)} / جلسة
                </strong>
              </div>
            )}

            {/* Field 5: Description */}
            <div className="ds-field">
              <label>وصف مميزات البرنامج والجهاز (اختياري)</label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="اكتبي وصفاً مختصراً لنتائج الجهاز ومميزاته لمساعدة الاستقبال..."
                style={{ resize: 'vertical', minHeight: '65px' }}
              />
            </div>

            {/* Field 6: Active Status Toggle */}
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.55rem',
                fontSize: '0.88rem',
                fontWeight: 700,
                color: '#1e293b',
                cursor: 'pointer',
                userSelect: 'none',
              }}
            >
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                style={{ width: '18px', height: '18px', accentColor: '#059669', cursor: 'pointer' }}
              />
              <span>تفعيل هذا الجهاز وجعله متاحاً للاشتراك بالعيادة</span>
            </label>

            {/* Form Sticky Actions */}
            <div className="ds-pkg-form-sticky-footer">
              <button
                type="button"
                onClick={cancelForm}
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
                {busy ? 'جارٍ الحفظ...' : isNew ? 'حفظ وإضافة الجهاز' : 'حفظ التعديلات'}
              </button>
            </div>
          </form>
        ) : (
          /* Packages List (Luxury Cards) */
          <div className="ds-pkg-admin-grid">
            {packages.map((pkg) => {
              const unitPrice =
                pkg.defaultSessions > 0
                  ? Math.round(pkg.defaultPrice / pkg.defaultSessions)
                  : pkg.defaultPrice;

              return (
                <div key={pkg.id} className="ds-pkg-admin-card">
                  <div className="ds-pkg-admin-card-header">
                    <div className="ds-pkg-admin-title-wrap">
                      <h4 className="ds-pkg-admin-title">{pkg.name}</h4>
                      {pkg.deviceType && (
                        <span className="ds-pkg-admin-type-chip">{pkg.deviceType}</span>
                      )}
                    </div>
                    <span
                      className={`ds-pkg-admin-status-badge ${pkg.active !== false ? 'active' : ''}`}
                    >
                      {pkg.active !== false ? '✓ متاح بالعيادة' : 'معطل مؤقتاً'}
                    </span>
                  </div>

                  <div className="ds-pkg-admin-metrics">
                    {pkg.defaultPrice > 0 && (
                      <div className="ds-pkg-admin-metric-item ds-metric-price">
                        <span>السعر الافتراضي:</span>
                        <strong>{formatPrice(pkg.defaultPrice)}</strong>
                      </div>
                    )}
                    {pkg.defaultPrice > 0 && pkg.defaultSessions > 0 && <span>•</span>}
                    {pkg.defaultSessions > 0 && (
                      <div className="ds-pkg-admin-metric-item">
                        <span>عدد الجلسات:</span>
                        <strong>{pkg.defaultSessions} جلسات</strong>
                      </div>
                    )}
                    {pkg.defaultPrice > 0 && pkg.defaultSessions > 0 && (
                      <>
                        <span>•</span>
                        <div className="ds-pkg-admin-metric-item per-session">
                          <span>معدل الجلسة:</span>
                          <strong>{formatPrice(unitPrice)}</strong>
                        </div>
                      </>
                    )}
                    {pkg.defaultPrice <= 0 && pkg.defaultSessions <= 0 && (
                      <div className="ds-pkg-admin-metric-item">
                        <span>السعر والجلسات:</span>
                        <strong>يُحدد يدوياً عند فتح الكورس</strong>
                      </div>
                    )}
                  </div>

                  {pkg.description && (
                    <div className="ds-pkg-admin-desc">
                      {pkg.description}
                    </div>
                  )}

                  <div className="ds-pkg-admin-actions">
                    <button
                      type="button"
                      onClick={() => openEdit(pkg)}
                      className="ds-btn-pkg-edit"
                      title="تعديل السعر أو الجلسات"
                    >
                      <Pencil size={14} color="#059669" />
                      <span>تعديل السعر والبيانات</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(pkg.id, pkg.name)}
                      className="ds-btn-pkg-delete"
                      title="حذف هذا الجهاز"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Modal>
  );
}
