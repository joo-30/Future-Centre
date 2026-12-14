import { phoneSchema, type Service } from '@future/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Award,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Layers,
  Loader2,
  Phone,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useCatalog } from '../hooks/useCatalog';
import { api, formatPrice, whatsappUrl } from '../lib/api';
import { useAuth } from './Auth';
import { WhatsAppIcon } from './icons/WhatsAppIcon';
import { Modal } from './ui';

const schema = z.object({
  name: z.string().trim().min(3, 'اكتبي اسمك بالكامل (ثلاثي أو ثنائي).'),
  phone: phoneSchema,
  consent: z.boolean().refine(Boolean, 'يرجى الموافقة على التواصل لتأكيد حجز البرنامج.'),
});

export function ProgramInterest({
  program,
  onClose,
}: {
  program: Service | null;
  onClose: () => void;
}) {
  const { data } = useCatalog();
  const { user } = useAuth();
  const client = useQueryClient();
  const [result, setResult] = useState<{ reference: string; message: string } | null>(null);
  const [error, setError] = useState('');
  const [copiedRef, setCopiedRef] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', phone: '', consent: true },
  });

  const nameVal = watch('name');
  const phoneVal = watch('phone');
  const consentVal = watch('consent');

  useEffect(() => {
    if (user && program) {
      if (user.name) setValue('name', user.name);
      if (user.phone) setValue('phone', user.phone);
    }
  }, [user?.id, program?.id, setValue]);

  const close = () => {
    onClose();
    setResult(null);
    setError('');
    setCopiedRef(false);
    reset();
  };

  const handleCopyRef = async (refCode: string) => {
    try {
      await navigator.clipboard.writeText(refCode);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 2500);
    } catch {
      // fallback
    }
  };

  const clinicPhone = data?.clinic.whatsapp || data?.clinic.phones?.[0] || '';

  return (
    <Modal
      open={!!program}
      onClose={close}
      title={
        result ? 'تم إرسال طلبكِ بنجاح' : program?.title ? `طلب ${program.title}` : 'طلب برنامج'
      }
      className={`program-interest-dialog ${result ? 'is-success' : 'is-split'}`}
    >
      <div className="interest-modal-wrap">
        {result ? (
          /* ==========================================================================
             Success State — Deluxe Booking Confirmation
             ========================================================================== */
          <div className="interest-success-pro">
            <div className="interest-success-icon-wrap">
              <CheckCircle2 size={42} strokeWidth={2.2} />
            </div>

            <div className="interest-success-headings">
              <h3 className="interest-success-title">وصلنا طلبكِ بنجاح!</h3>
              <p className="interest-success-desc">
                سعداء بانضمامكِ لمركز المستقبل للتغذية العلاجية د. رنا الشوري. تم تسجيل بياناتكِ
                وسنتواصل معكِ لتحديد موعد البدء.
              </p>
            </div>

            <div className="interest-ref-box">
              <span className="interest-ref-label">رقم المرجع لتتبع الطلب:</span>
              <span className="interest-ref-code">{result.reference}</span>
              <button
                type="button"
                className="interest-copy-btn"
                onClick={() => void handleCopyRef(result.reference)}
                title="نسخ رقم المرجع"
              >
                {copiedRef ? (
                  <>
                    <Check size={13} color="#059669" />
                    <span>تم النسخ ✓</span>
                  </>
                ) : (
                  <>
                    <Copy size={13} />
                    <span>نسخ</span>
                  </>
                )}
              </button>
            </div>

            {clinicPhone && (
              <a
                href={whatsappUrl(
                  clinicPhone,
                  `أهلاً د. رنا، قمت بتقديم طلب برنامج "${program?.title || 'التغذية'}" برقم مرجع ${result.reference}. أود تأكيد تفاصيل الموعد والبدء.`,
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="interest-whatsapp-cta"
              >
                <WhatsAppIcon size={18} />
                <span>تابعي الطلب عبر واتساب</span>
              </a>
            )}

            <div className="interest-steps-card">
              <strong className="interest-steps-title">ماذا يحدث الآن؟</strong>
              <div className="interest-step-row">
                <span className="interest-step-num">1</span>
                <span>
                  ستقوم الدكتورة أو منسقة المركز بالاطلاع على طلبكِ وحجز الموعد الأنسب لجدولكِ.
                </span>
              </div>
              <div className="interest-step-row">
                <span className="interest-step-num">2</span>
                <span>
                  لا توجد أي رسوم إلكترونية مطلوبة الآن، الدفع يكون مباشرة بالعيادة عند الحضور.
                </span>
              </div>
            </div>
          </div>
        ) : (
          /* ==========================================================================
             Architectural Split Modal — Emerald Showcase + Clean Ivory Form
             ========================================================================== */
          <div className="interest-split-grid">
            {/* Right Panel: Deep Emerald Program Showcase */}
            {program && (
              <aside className="interest-split-aside" aria-label="تفاصيل البرنامج">
                <div className="interest-aside-top">
                  <span className="interest-hero-badge">
                    {program.period || 'باقة متابعة بالعيادة'}
                  </span>
                  <h3 className="interest-split-title">{program.title}</h3>
                  <p className="interest-split-subtitle">
                    متابعة متخصصة في التغذية العلاجية بإشراف د. رنا ياسر الشورى.
                  </p>
                </div>

                {program.price !== null && program.price !== undefined && (
                  <div className="interest-split-price-bar">
                    <div className="interest-price-row">
                      <span className="interest-price-val">{formatPrice(program.price)}</span>
                      <span className="interest-price-currency">ج.م</span>
                    </div>
                    <span className="interest-price-note">الدفع بالعيادة</span>
                  </div>
                )}

                <div className="interest-specs-row">
                  <div className="interest-spec-tile">
                    <Layers size={15} />
                    <strong>
                      {program.sessions ? `${program.sessions} جلسات` : 'جلسات متابعة'}
                    </strong>
                    <span>متابعة</span>
                  </div>

                  <div className="interest-spec-tile">
                    <Clock size={15} />
                    <strong>{program.duration ? `${program.duration} يوماً` : '30 يوماً'}</strong>
                    <span>الصلاحية</span>
                  </div>

                  <div className="interest-spec-tile">
                    <Award size={15} />
                    <strong>InBody</strong>
                    <span>فحص سريري</span>
                  </div>
                </div>

                <ul className="interest-perks-list">
                  <li className="interest-perk-item">
                    <span className="perk-check-icon">
                      <Check size={12} strokeWidth={2.8} />
                    </span>
                    <span>خطة تغذية علاجية مفصلة تناسب أهدافكِ الصحية</span>
                  </li>
                  <li className="interest-perk-item">
                    <span className="perk-check-icon">
                      <Check size={12} strokeWidth={2.8} />
                    </span>
                    <span>قياسات أسبوعية ونحت محيط القوام بدون ترهلات</span>
                  </li>
                </ul>
              </aside>
            )}

            {/* Left Panel: Clean Ivory Booking Form */}
            <form
              className="interest-split-form"
              onSubmit={handleSubmit(async (v) => {
                setError('');
                try {
                  const res = await api.interest({ ...v, programId: program!.id });
                  setResult(res);
                  void client.invalidateQueries({ queryKey: ['account'] });
                } catch (e) {
                  setError((e as Error).message || 'تعذر إرسال الطلب، يرجى المحاولة لاحقاً.');
                }
              })}
              noValidate
            >
              <div className="interest-form-header">
                <h3 className="interest-form-heading">تأكيد طلب الاشتراك</h3>
                <p className="interest-form-sub">
                  سجّلي بياناتكِ وسيتواصل معكِ الفريق لتحديد أول موعد.
                </p>
              </div>

              <div className="interest-fields-stack">
                {/* Full Name Input */}
                <div className="interest-field-group">
                  <label htmlFor="interest-name-field" className="interest-label-text">
                    الاسم بالكامل
                  </label>

                  <div className="interest-input-wrap">
                    <span className="interest-input-icon">
                      <User size={17} />
                    </span>
                    <input
                      id="interest-name-field"
                      {...register('name')}
                      type="text"
                      autoComplete="name"
                      placeholder="مثال: سارة أحمد محمود"
                      className={`interest-modern-input ${errors.name ? 'has-error' : ''}`}
                      aria-invalid={!!errors.name}
                    />
                    {nameVal && (
                      <button
                        type="button"
                        className="interest-field-clear"
                        onClick={() => setValue('name', '')}
                        title="مسح الاسم"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                  {errors.name && <p className="interest-field-error">{errors.name.message}</p>}
                </div>

                {/* Phone & WhatsApp Input */}
                <div className="interest-field-group">
                  <label htmlFor="interest-phone-field" className="interest-label-text">
                    رقم الهاتف والواتساب
                  </label>

                  <div className="interest-input-wrap">
                    <span className="interest-input-icon">
                      <Phone size={17} />
                    </span>
                    <input
                      id="interest-phone-field"
                      {...register('phone')}
                      type="tel"
                      dir="ltr"
                      autoComplete="tel"
                      placeholder="010XXXXXXXX"
                      className={`interest-modern-input is-tel ${errors.phone ? 'has-error' : ''}`}
                      aria-invalid={!!errors.phone}
                    />
                    {phoneVal && (
                      <button
                        type="button"
                        className="interest-field-clear"
                        onClick={() => setValue('phone', '')}
                        title="مسح الرقم"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                  {errors.phone && <p className="interest-field-error">{errors.phone.message}</p>}
                </div>

                {/* Interactive Consent Box */}
                <div
                  className={`interest-consent-box ${consentVal ? 'is-checked' : ''}`}
                  onClick={() => setValue('consent', !consentVal, { shouldValidate: true })}
                  role="checkbox"
                  aria-checked={Boolean(consentVal)}
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === ' ' || e.key === 'Enter') {
                      e.preventDefault();
                      setValue('consent', !consentVal, { shouldValidate: true });
                    }
                  }}
                >
                  <div className="interest-checkbox-indicator">
                    <Check size={13} strokeWidth={3} />
                  </div>
                  <span className="interest-consent-title">
                    أوافق على التواصل عبر واتساب لتأكيد موعد البدء وتفاصيل البرنامج
                  </span>
                </div>
                {errors.consent && <p className="interest-field-error">{errors.consent.message}</p>}

                {/* Form Error Notice */}
                {error && (
                  <div className="form-error" role="alert" style={{ margin: 0 }}>
                    {error}
                  </div>
                )}
              </div>

              <div className="interest-form-footer">
                <button type="submit" className="interest-submit-btn" disabled={isSubmitting}>
                  {isSubmitting ? (
                    <>
                      <Loader2 size={18} className="animate-spin" />
                      <span>جارِ تسجيل طلبكِ...</span>
                    </>
                  ) : (
                    <>
                      <span>إرسال طلب البرنامج</span>
                      <ArrowLeft size={18} aria-hidden="true" />
                    </>
                  )}
                </button>

                <div className="interest-trust-badge">
                  <ShieldCheck size={15} />
                  <span>خصوصية طبية تامة · بدون أي دفع إلكتروني</span>
                </div>
              </div>
            </form>
          </div>
        )}
      </div>
    </Modal>
  );
}
