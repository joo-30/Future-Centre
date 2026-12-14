import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  Camera,
  Check,
  CheckCircle2,
  Clipboard,
  Droplets,
  Flame,
  Image as ImageIcon,
  Loader2,
  Percent,
  Phone,
  Ruler,
  Scale,
  Send,
  Sparkles,
  Stethoscope,
  UploadCloud,
  User,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { DatePicker } from '../../../components/forms/DatePicker';
import { PatientSearchSelect } from '../../../components/forms/PatientSearchSelect';
import { WhatsAppIcon } from '../../../components/icons/WhatsAppIcon';
import { today, whatsappUrl } from '../../../lib/api';
import { adminApi } from '../../../lib/portal-api';
import { Notice } from '../components/Notice';
import { readFormNumber, readFormText } from '../lib/form-data';

interface InBodySuccessData {
  patientName: string;
  patientPhone: string;
  date: string;
  weight: number;
  bodyFatPercent?: number;
  muscleMass?: number;
  waterPercent?: number;
  visceralFat?: number;
  waistCm?: number;
}

export function InBodyEditor({
  defaultPatient,
  onSaved,
}: {
  defaultPatient?: { userId?: string; name?: string; phone?: string } | null;
  onSaved: () => void;
}) {
  const patients = useQuery({
    queryKey: ['admin', 'patients'],
    queryFn: () => adminApi.patients(),
  });

  const [patientName, setPatientName] = useState(defaultPatient?.name || '');
  const [patientPhone, setPatientPhone] = useState(defaultPatient?.phone || '');
  const [userId, setUserId] = useState(defaultPatient?.userId || '');
  const [date, setDate] = useState(today());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saveSuccessData, setSaveSuccessData] = useState<InBodySuccessData | null>(null);

  // Auto-Fill & Smart AI InBody Extraction States
  const [weight, setWeight] = useState('');
  const [bodyFatPercent, setBodyFatPercent] = useState('');
  const [muscleMass, setMuscleMass] = useState('');
  const [waterPercent, setWaterPercent] = useState('');
  const [visceralFat, setVisceralFat] = useState('');
  const [waistCm, setWaistCm] = useState('');

  const [isScanning, setIsScanning] = useState(false);
  const [scanError, setScanError] = useState('');
  const [scanSuccess, setScanSuccess] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pastedText, setPastedText] = useState('');
  const [showCamera, setShowCamera] = useState(false);
  const [autoFilledFields, setAutoFilledFields] = useState<Record<string, boolean>>({});

  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Global clipboard listener: captures Ctrl+V screenshot if pasted anywhere in modal
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') {
        return;
      }
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.indexOf('image') !== -1) {
          const file = items[i].getAsFile();
          if (file) {
            handleImageFile(file);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, []);

  // Cleanup video stream on unmount
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const handleImageFile = (file: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const rawBase64 = reader.result as string;
      const img = new Image();
      img.onload = async () => {
        const maxDimension = 1600;
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          const optimizedBase64 = canvas.toDataURL('image/jpeg', 0.85);
          await runExtraction({ image: optimizedBase64, mimeType: 'image/jpeg' });
        } else {
          await runExtraction({ image: rawBase64, mimeType: file.type || 'image/jpeg' });
        }
      };
      img.onerror = async () => {
        await runExtraction({ image: rawBase64, mimeType: file.type || 'image/jpeg' });
      };
      img.src = rawBase64;
    };
    reader.readAsDataURL(file);
  };

  const startCamera = async () => {
    setScanError('');
    setShowCamera(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 } },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch {
      setShowCamera(false);
      setScanError(
        'تعذر الوصول للكاميرا. يرجى التأكد من السماح بالوصول إليها أو استخدام رفع الصورة.',
      );
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setShowCamera(false);
  };

  const snapCamera = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const base64 = canvas.toDataURL('image/jpeg', 0.85);
    stopCamera();
    void runExtraction({ image: base64, mimeType: 'image/jpeg' });
  };

  const runExtraction = async (payload: {
    image?: string;
    mimeType?: string;
    text?: string;
    qrPayload?: string;
  }) => {
    setIsScanning(true);
    setScanError('');
    setScanSuccess(null);
    try {
      const res = await adminApi.extractInbody(payload);
      if (res?.data) {
        const d = res.data;
        const newFilled: Record<string, boolean> = {};

        if (d.weight !== undefined && d.weight !== null) {
          setWeight(String(d.weight));
          newFilled.weight = true;
        }
        if (d.bodyFatPercent !== undefined && d.bodyFatPercent !== null) {
          setBodyFatPercent(String(d.bodyFatPercent));
          newFilled.bodyFatPercent = true;
        }
        if (d.muscleMass !== undefined && d.muscleMass !== null) {
          setMuscleMass(String(d.muscleMass));
          newFilled.muscleMass = true;
        }
        if (d.waterPercent !== undefined && d.waterPercent !== null) {
          setWaterPercent(String(d.waterPercent));
          newFilled.waterPercent = true;
        }
        if (d.visceralFat !== undefined && d.visceralFat !== null) {
          setVisceralFat(String(d.visceralFat));
          newFilled.visceralFat = true;
        }
        if (d.waistCm !== undefined && d.waistCm !== null) {
          setWaistCm(String(d.waistCm));
          newFilled.waistCm = true;
        }

        setAutoFilledFields(newFilled);

        const summaryParts: string[] = [];
        if (d.weight) summaryParts.push(`الوزن: ${d.weight} كجم`);
        if (d.bodyFatPercent) summaryParts.push(`الدهون: ${d.bodyFatPercent}%`);
        if (d.muscleMass) summaryParts.push(`العضلات: ${d.muscleMass} كجم`);
        if (d.waterPercent) summaryParts.push(`الماء: ${d.waterPercent}%`);
        if (d.visceralFat) summaryParts.push(`الحشوية: ${d.visceralFat}`);
        if (d.waistCm) summaryParts.push(`الخصر: ${d.waistCm} سم`);

        setScanSuccess(
          summaryParts.length > 0
            ? `تم استخراج القياسات وتعبئة الخانات تلقائياً بنجاح 🎯 (${summaryParts.join(' • ')})`
            : 'تمت قراءة التقرير ولكن لم يتم العثور على أرقام واضحة، يمكنك كتابتها يدوياً.',
        );

        setTimeout(() => setAutoFilledFields({}), 8000);
      }
    } catch (e) {
      setScanError((e as Error).message || 'تعذر استخراج البيانات من التقرير.');
    } finally {
      setIsScanning(false);
      setShowPasteBox(false);
    }
  };

  const selectedPatientObj = patients.data?.patients.find((p) => p.id === userId);

  const onSelectPatient = (id: string) => {
    setUserId(id);
    if (!id) return;
    const found = patients.data?.patients.find((p) => p.id === id);
    if (found) {
      setPatientName(found.name);
      setPatientPhone(found.phone);
    }
  };

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError('');

    const weightNum = readFormNumber(f, 'weight');
    const fatNum = readFormText(f, 'bodyFatPercent')
      ? readFormNumber(f, 'bodyFatPercent')
      : undefined;
    const muscleNum = readFormText(f, 'muscleMass') ? readFormNumber(f, 'muscleMass') : undefined;
    const waterNum = readFormText(f, 'waterPercent')
      ? readFormNumber(f, 'waterPercent')
      : undefined;
    const visceralNum = readFormText(f, 'visceralFat')
      ? readFormNumber(f, 'visceralFat')
      : undefined;
    const waistNum = readFormText(f, 'waistCm') ? readFormNumber(f, 'waistCm') : undefined;
    const patientNameStr = readFormText(f, 'patientName') || patientName;
    const patientPhoneStr = readFormText(f, 'patientPhone') || patientPhone;
    const dateStr = readFormText(f, 'date') || date || today();

    try {
      await adminApi.saveInbody({
        userId: userId || null,
        patientName: patientNameStr,
        patientPhone: patientPhoneStr,
        date: dateStr,
        weight: weightNum,
        bodyFatPercent: fatNum,
        muscleMass: muscleNum,
        waterPercent: waterNum,
        visceralFat: visceralNum,
        waistCm: waistNum,
        doctorNotes: readFormText(f, 'doctorNotes') || undefined,
      });

      // Show immediate confirmation & one-click dispatch screen
      setSaveSuccessData({
        patientName: patientNameStr,
        patientPhone: patientPhoneStr,
        date: dateStr,
        weight: weightNum,
        bodyFatPercent: fatNum,
        muscleMass: muscleNum,
        waterPercent: waterNum,
        visceralFat: visceralNum,
        waistCm: waistNum,
      });
    } catch (e) {
      setError((e as Error).message || 'تعذر حفظ فحص الـ InBody.');
    } finally {
      setBusy(false);
    }
  }

  // 1. Post-Save Success & Patient WhatsApp Dispatch Dialog
  if (saveSuccessData) {
    const shareMessage = `أهلاً بكِ ${saveSuccessData.patientName.split(' ')[0]} 🌸
معكِ د. رنا الشوري - مركز المستقبل للتغذية العلاجية.

📊 مرفق لكِ نتائج فحص الـ InBody لتاريخ (${saveSuccessData.date}):
⚖️ الوزن الحالي: ${saveSuccessData.weight} كجم${saveSuccessData.bodyFatPercent ? `\n💧 نسبة الدهون: ${saveSuccessData.bodyFatPercent}%` : ''}${saveSuccessData.muscleMass ? `\n💪 الكتلة العضلية: ${saveSuccessData.muscleMass} كجم` : ''}${saveSuccessData.waterPercent ? `\n🌊 نسبة الماء: ${saveSuccessData.waterPercent}%` : ''}${saveSuccessData.visceralFat ? `\n🔥 الدهون الحشوية: مستوى ${saveSuccessData.visceralFat}` : ''}${saveSuccessData.waistCm ? `\n📏 محيط الخصر: ${saveSuccessData.waistCm} سم` : ''}

تم تحديث ملفكِ الصحي وتستطيعين متابعة الرسم البياني لتطور وزنك من خلال حسابكِ بالمركز عبر:
${window.location.origin}/account?tab=inbody

دمتِ بصحة ورشاقة دائمًا 🌿`;

    return (
      <div className="inbody-success-dialog">
        <div className="inbody-success-icon-wrap">
          <CheckCircle2 size={36} strokeWidth={2.5} />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <h3 className="inbody-success-title">تم حفظ الفحص وإرسال التقرير للمريض بنجاح! 🚀</h3>
          <p className="inbody-success-desc">
            تم تسجيل الفحص وربطه بملف المريضة <strong>{saveSuccessData.patientName}</strong>، وأُرسل
            إشعار تلقائي وفوري لحسابها وتطبيقها لمتابعة تطور الوزن.
          </p>
        </div>

        {/* Metrics KPI Cards */}
        <div className="inbody-metrics-summary-card">
          <div className="inbody-metric-item">
            <span className="inbody-metric-label">الوزن الحالي</span>
            <span className="inbody-metric-value">{saveSuccessData.weight} كجم</span>
          </div>
          <div className="inbody-metric-item">
            <span className="inbody-metric-label">نسبة الدهون</span>
            <span className="inbody-metric-value">
              {saveSuccessData.bodyFatPercent !== undefined
                ? `${saveSuccessData.bodyFatPercent}%`
                : '—'}
            </span>
          </div>
          <div className="inbody-metric-item">
            <span className="inbody-metric-label">الكتلة العضلية</span>
            <span className="inbody-metric-value">
              {saveSuccessData.muscleMass !== undefined ? `${saveSuccessData.muscleMass} كجم` : '—'}
            </span>
          </div>
        </div>

        {/* WhatsApp One-Click Action */}
        {saveSuccessData.patientPhone && (
          <a
            href={whatsappUrl(saveSuccessData.patientPhone, shareMessage)}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-inbody-whatsapp-share"
            title="إرسال التقرير للمريض عبر واتساب مباشرة"
          >
            <WhatsAppIcon size={18} />
            <span>مشاركة التقرير عبر واتساب الآن 📱</span>
          </a>
        )}

        <div style={{ display: 'flex', justifyContent: 'center', width: '100%', marginTop: '4px' }}>
          <button type="button" className="btn-inbody-done-close" onClick={onSaved}>
            تم / إغلاق النافذة
          </button>
        </div>
      </div>
    );
  }

  // 2. Main Deluxe InBody Editor Form
  return (
    <form className="inbody-editor-form" onSubmit={(e) => void save(e)}>
      {/* Refined Header Context Strip */}
      <div className="inbody-header-strip">
        <div className="inbody-header-tag">
          <span className="inbody-pulse-dot" />
          <span>فحص سريري • Charder & InBody</span>
        </div>
        <p className="inbody-header-hint">مزامنة وتحديث فوري لمؤشرات المريض</p>
      </div>

      {/* Patient Selection Card */}
      <div className="inbody-clean-card">
        <div className="inbody-clean-section-header">
          <span className="inbody-section-title-clean">
            <User size={15} />
            <span>بيانات المريض</span>
          </span>
          <span className="inbody-section-hint-clean">ربط بحساب مسجل أو إدخال يدوي</span>
        </div>

        <div>
          <PatientSearchSelect
            patients={patients.data?.patients || []}
            selectedId={userId}
            onSelect={onSelectPatient}
            placeholder="ابحثي بالاسم أو رقم الهاتف لجلب بيانات المريض تلقائياً..."
          />
        </div>

        {selectedPatientObj && (
          <div className="inbody-connected-patient">
            <div className="inbody-connected-left">
              <div className="inbody-connected-avatar">{selectedPatientObj.name.slice(0, 1)}</div>
              <strong className="inbody-connected-name">{selectedPatientObj.name}</strong>
              {selectedPatientObj.fileNumber && (
                <span className="inbody-connected-file">ملف #{selectedPatientObj.fileNumber}</span>
              )}
            </div>
            <span className="inbody-connected-status">
              <Check size={12} strokeWidth={3} />
              <span>مرتبط بالحساب</span>
            </span>
          </div>
        )}

        <div className="inbody-inputs-grid">
          <div className="inbody-field-wrap">
            <label htmlFor="inbody-patient-name" className="inbody-field-label-clean">
              اسم المريض بالكامل <span className="required-star">*</span>
            </label>
            <div className="inbody-input-clean-box">
              <input
                id="inbody-patient-name"
                name="patientName"
                className="inbody-clean-input"
                style={{
                  direction: 'rtl',
                  textAlign: 'right',
                  paddingRight: '14px',
                  paddingLeft: '14px',
                }}
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
                placeholder="اسم المريض بالكامل"
                required
              />
            </div>
          </div>

          <div className="inbody-field-wrap">
            <label htmlFor="inbody-patient-phone" className="inbody-field-label-clean">
              رقم الهاتف للتواصل <span className="required-star">*</span>
            </label>
            <div className="inbody-input-clean-box">
              <span className="inbody-input-icon-clean" style={{ right: 'auto', left: '12px' }}>
                <Phone size={15} />
              </span>
              <input
                id="inbody-patient-phone"
                name="patientPhone"
                type="tel"
                dir="ltr"
                className="inbody-clean-input"
                style={{ textAlign: 'left', paddingLeft: '36px', paddingRight: '14px' }}
                value={patientPhone}
                onChange={(e) => setPatientPhone(e.target.value)}
                placeholder="010XXXXXXXX"
                required
              />
            </div>
          </div>
        </div>
      </div>

      <div
        className={`inbody-ai-scanner-card ${isDragOver ? 'is-dragover' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragOver(false);
          const file = e.dataTransfer.files?.[0];
          if (file) handleImageFile(file);
        }}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleImageFile(f);
          }}
        />

        <div className="inbody-ai-header">
          <div className="inbody-ai-title-wrap">
            {/*  */}
            <div>
              <h4 className="inbody-ai-title">المسح الذكي الفوري للتقرير</h4>
            </div>
          </div>
        </div>

        {/* Live Camera Viewfinder */}
        {showCamera && (
          <div className="inbody-camera-box">
            <video ref={videoRef} autoPlay playsInline className="inbody-camera-video" />
            <div className="inbody-camera-controls">
              <button type="button" className="btn-inbody-snap" onClick={snapCamera}>
                <Camera size={15} />
                <span>التقاط الصورة وتعبئة البيانات</span>
              </button>
              <button type="button" className="btn-inbody-camera-cancel" onClick={stopCamera}>
                إلغاء
              </button>
            </div>
          </div>
        )}

        {/* Scanning Laser Beam Overlay */}
        {isScanning && (
          <div className="inbody-scanning-overlay">
            <div className="inbody-scanning-laser" />
            <div className="inbody-scanning-title">
              <Loader2 size={17} className="animate-spin" />
              <span>جارِ استخراج وقراءة نتائج الفحص ...</span>
            </div>
            <p className="inbody-scanning-desc">
              يتم تحليل الصورة واستخراج مؤشرات الوزن والدهون والعضلات بدقة.
            </p>
          </div>
        )}

        {/* Extraction Success Banner */}
        {!isScanning && scanSuccess && (
          <div className="inbody-extracted-banner">
            <div className="inbody-extracted-text">
              <CheckCircle2 size={15} />
              <span>{scanSuccess}</span>
            </div>
            <button
              type="button"
              className="btn-inbody-rescan"
              onClick={() => {
                setScanSuccess(null);
                fileInputRef.current?.click();
              }}
            >
              مسح صورة أخرى
            </button>
          </div>
        )}

        {/* Scan Error Alert */}
        {scanError && (
          <div
            style={{
              color: '#b91c1c',
              background: '#fef2f2',
              border: '1px solid #fecaca',
              borderRadius: '10px',
              padding: '8px 12px',
              fontSize: '12px',
              fontWeight: 700,
            }}
          >
            {scanError}
          </div>
        )}

        {/* Dropzone & Quick Trigger Actions */}
        {!showCamera && !isScanning && (
          <>
            <div className="inbody-ai-dropzone" onClick={() => fileInputRef.current?.click()}>
              <div className="inbody-ai-dropzone-icon">
                <UploadCloud size={20} />
              </div>
              <p className="inbody-ai-dropzone-main-text">
                اسحبي صورة التقرير هنا أو انقري لاختيار صورة من جهازك
              </p>
              <p className="inbody-ai-dropzone-sub-text">
                <span>يدعم شاشة Charder U310 وتقارير InBody والورق الحراري</span>
                <span className="inbody-kbd-pill">Ctrl + V للصق لقطة الشاشة</span>
              </p>
            </div>

            <div className="inbody-ai-actions-bar">
              <button
                type="button"
                className="btn-inbody-ai-action"
                onClick={startCamera}
                title="فتح الكاميرا لتصوير شاشة الميزان أو التقرير مباشرة"
              >
                <Camera size={14} />
                <span>كاميرا الفحص</span>
              </button>

              <button
                type="button"
                className="btn-inbody-ai-action"
                onClick={() => fileInputRef.current?.click()}
              >
                <ImageIcon size={14} />
                <span>اختيار صورة</span>
              </button>

              <button
                type="button"
                className={`btn-inbody-ai-action ${showPasteBox ? 'is-active' : ''}`}
                onClick={() => setShowPasteBox(!showPasteBox)}
              >
                <Clipboard size={14} />
                <span>لصق نص / QR</span>
              </button>
            </div>

            {/* Smart Text Paste Fallback Box */}
            {showPasteBox && (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                  background: '#ffffff',
                  border: '1px solid #cbd5e1',
                  borderRadius: '12px',
                  padding: '12px',
                }}
              >
                <div
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                >
                  <span style={{ fontSize: '12px', fontWeight: 800, color: '#0f172a' }}>
                    اللصق السريع (Smart Paste)
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowPasteBox(false)}
                    style={{
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      color: '#64748b',
                    }}
                  >
                    <X size={15} />
                  </button>
                </div>
                <textarea
                  value={pastedText}
                  onChange={(e) => setPastedText(e.target.value)}
                  placeholder="الصقي هنا نص التقرير المنسوخ من برنامج الجهاز، أو محتوى كود الـ QR..."
                  rows={2}
                  className="inbody-clean-textarea"
                  style={{ fontSize: '12px' }}
                />
                <button
                  type="button"
                  className="btn-inbody-submit-clean"
                  style={{ height: '36px', fontSize: '12px' }}
                  onClick={() => {
                    if (pastedText.trim()) {
                      void runExtraction({ text: pastedText });
                    }
                  }}
                >
                  <Sparkles size={14} />
                  <span>استخراج وتعبئة الخانات فوراً</span>
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* 3. Body Composition Metrics Card */}
      <div className="inbody-clean-card">
        <div className="inbody-clean-section-header">
          <span className="inbody-section-title-clean">
            <Activity size={15} />
            <span>قياسات وتركيب الجسم (InBody)</span>
          </span>
          <span className="inbody-section-hint-clean">تسجيل رقمي دقيق</span>
        </div>

        <div className="inbody-inputs-grid">
          {/* Weight */}
          <div className="inbody-field-wrap">
            <label htmlFor="inbody-weight" className="inbody-field-label-clean">
              الوزن الحالي <span className="required-star">*</span>
            </label>
            <div className="inbody-input-clean-box">
              <span className="inbody-input-icon-clean">
                <Scale size={15} />
              </span>
              <input
                id="inbody-weight"
                name="weight"
                type="number"
                step="0.1"
                min="20"
                max="300"
                placeholder="74.5"
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
                className={`inbody-clean-input ${autoFilledFields.weight ? 'is-autofilled' : ''}`}
                onFocus={(e) => e.target.select()}
                required
              />
              <span className="inbody-unit-clean-suffix">كجم</span>
            </div>
          </div>

          {/* Test Date */}
          <div className="inbody-field-wrap">
            <label className="inbody-field-label-clean">تاريخ الفحص</label>
            <DatePicker name="date" value={date} onChange={setDate} required />
          </div>

          {/* Body Fat % */}
          <div className="inbody-field-wrap">
            <label htmlFor="inbody-fat" className="inbody-field-label-clean">
              نسبة الدهون بالجسم
            </label>
            <div className="inbody-input-clean-box">
              <span className="inbody-input-icon-clean">
                <Percent size={15} />
              </span>
              <input
                id="inbody-fat"
                name="bodyFatPercent"
                type="number"
                step="0.1"
                min="1"
                max="70"
                placeholder="26.4"
                value={bodyFatPercent}
                onChange={(e) => setBodyFatPercent(e.target.value)}
                className={`inbody-clean-input ${autoFilledFields.bodyFatPercent ? 'is-autofilled' : ''}`}
                onFocus={(e) => e.target.select()}
              />
              <span className="inbody-unit-clean-suffix">%</span>
            </div>
          </div>

          {/* Muscle Mass */}
          <div className="inbody-field-wrap">
            <label htmlFor="inbody-muscle" className="inbody-field-label-clean">
              الكتلة العضلية
            </label>
            <div className="inbody-input-clean-box">
              <span className="inbody-input-icon-clean">
                <Activity size={15} />
              </span>
              <input
                id="inbody-muscle"
                name="muscleMass"
                type="number"
                step="0.1"
                min="5"
                max="150"
                placeholder="32.8"
                value={muscleMass}
                onChange={(e) => setMuscleMass(e.target.value)}
                className={`inbody-clean-input ${autoFilledFields.muscleMass ? 'is-autofilled' : ''}`}
                onFocus={(e) => e.target.select()}
              />
              <span className="inbody-unit-clean-suffix">كجم</span>
            </div>
          </div>

          {/* Body Water % */}
          <div className="inbody-field-wrap">
            <label htmlFor="inbody-water" className="inbody-field-label-clean">
              نسبة الماء بالجسم
            </label>
            <div className="inbody-input-clean-box">
              <span className="inbody-input-icon-clean">
                <Droplets size={15} />
              </span>
              <input
                id="inbody-water"
                name="waterPercent"
                type="number"
                step="0.1"
                min="10"
                max="85"
                placeholder="53.2"
                value={waterPercent}
                onChange={(e) => setWaterPercent(e.target.value)}
                className={`inbody-clean-input ${autoFilledFields.waterPercent ? 'is-autofilled' : ''}`}
                onFocus={(e) => e.target.select()}
              />
              <span className="inbody-unit-clean-suffix">%</span>
            </div>
          </div>

          {/* Visceral Fat */}
          <div className="inbody-field-wrap">
            <label htmlFor="inbody-visceral" className="inbody-field-label-clean">
              الدهون الحشوية
            </label>
            <div className="inbody-input-clean-box">
              <span className="inbody-input-icon-clean">
                <Flame size={15} />
              </span>
              <input
                id="inbody-visceral"
                name="visceralFat"
                type="number"
                min="1"
                max="20"
                placeholder="6"
                value={visceralFat}
                onChange={(e) => setVisceralFat(e.target.value)}
                className={`inbody-clean-input ${autoFilledFields.visceralFat ? 'is-autofilled' : ''}`}
                onFocus={(e) => e.target.select()}
              />
              <span className="inbody-unit-clean-suffix">مستوى</span>
            </div>
          </div>

          {/* Waist Circumference */}
          <div className="inbody-field-wrap" style={{ gridColumn: '1 / -1' }}>
            <label htmlFor="inbody-waist" className="inbody-field-label-clean">
              محيط الخصر (اختياري)
            </label>
            <div className="inbody-input-clean-box">
              <span className="inbody-input-icon-clean">
                <Ruler size={15} />
              </span>
              <input
                id="inbody-waist"
                name="waistCm"
                type="number"
                step="0.5"
                min="30"
                max="250"
                placeholder="82.0"
                value={waistCm}
                onChange={(e) => setWaistCm(e.target.value)}
                className={`inbody-clean-input ${autoFilledFields.waistCm ? 'is-autofilled' : ''}`}
                onFocus={(e) => e.target.select()}
              />
              <span className="inbody-unit-clean-suffix">سم</span>
            </div>
          </div>
        </div>
      </div>

      {/* Clinical Guidance Textarea */}
      <div className="inbody-clean-card">
        <div className="inbody-clean-section-header">
          <span className="inbody-section-title-clean">
            <Stethoscope size={15} />
            <span>توجيهات الدكتورة والملاحظات الغذائية</span>
          </span>
          <span className="inbody-section-hint-clean">تظهر في تقرير المريض</span>
        </div>
        <textarea
          name="doctorNotes"
          className="inbody-clean-textarea"
          rows={3}
          placeholder="مثال: التزام ممتاز بالخطة الغذائية، الاستمرار على شرب 3 لتر ماء يومياً وزيادة النشاط الحركي 30 دقيقة."
        />
      </div>

      {/* Modern Minimal Sync Indicator */}
      <div className="inbody-footer-sync-row">
        <div className="inbody-sync-status">
          <span className="inbody-pulse-dot" />
          <span>مزامنة فورية وتحديث الرسم البياني للمريض فور الحفظ</span>
        </div>
        <span className="inbody-sync-pill">مباشر وتلقائي</span>
      </div>

      {error && <Notice message={error} error />}

      {/* Action Buttons */}
      <div className="inbody-actions-bar">
        <button type="button" className="btn-inbody-cancel-clean" onClick={onSaved} disabled={busy}>
          إلغاء
        </button>

        <button type="submit" className="btn-inbody-submit-clean" disabled={busy}>
          {busy ? (
            <>
              <Loader2 size={16} className="animate-spin" />
              <span>جارِ الحفظ والاعتماد...</span>
            </>
          ) : (
            <>
              <Send size={15} />
              <span>حفظ الفحص واعتماد التقرير</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
}
