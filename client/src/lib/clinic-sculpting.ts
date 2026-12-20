export interface SculptingInjection {
  id: string;
  hash: string;
  name: string;
  origin: string;
  badge: string;
  shortHint: string;
  summary: string;
  pairedWith: string[];
  whatsappText: string;
}

export interface SculptingDevice {
  id: string;
  hash: string;
  name: string;
  code: string;
  badge: string;
  shortHint: string;
  summary: string;
  highlights: string[];
  whatsappText: string;
}

export const SCULPTING_INJECTIONS: SculptingInjection[] = [
  {
    id: 'lostar',
    hash: 'sculpt-lostar',
    name: 'حقن لوستار الألماني',
    origin: 'ألماني',
    badge: 'حقن موضعي · ألماني',
    shortHint: 'تفتيت الدهون العنيدة + دعم بالكافيتيشن وP333',
    summary:
      'حقن موضعية تستهدف تفتيت الدهون المتراكمة في المناطق العنيدة، وتُدمج معها جلسات أجهزة لتعزيز الشد والنتيجة.',
    pairedWith: ['جهاز الكافيتيشن (شد وشفط وتفتيت الدهون)', 'جهاز P333 (تقوية العضلات وشد القوام)'],
    whatsappText: 'أهلاً د. رنا، أود الاستفسار عن حقن لوستار الألماني والجلسات المصاحبة لها.',
  },
  {
    id: 'skinim',
    hash: 'sculpt-skinim',
    name: 'حقن إسكنيم الإسباني',
    origin: 'إسباني',
    badge: 'حقن موضعي · إسباني',
    shortHint: 'تفتيت وتنسيق القوام + دعم بالكافيتيشن',
    summary:
      'حقن موضعية مخصصة لتفتيت الدهون وتحسين تناسق القوام، وتُدمج معها جلسات جهاز الكافيتيشن لشد الجلد وتصريف الدهون.',
    pairedWith: [
      'جهاز الكافيتيشن (شد وشفط وتفتيت الدهون)',
      'جلسات متابعة لتنسيق القوام وشد الأنسجة',
    ],
    whatsappText: 'أهلاً د. رنا، أود الاستفسار عن حقن إسكنيم الإسباني وجلسات الكافيتيشن معها.',
  },
];

export const SCULPTING_DEVICES: SculptingDevice[] = [
  {
    id: 'cryo',
    hash: 'sculpt-cryo',
    name: 'جهاز الكرايو',
    code: 'Cryo',
    badge: 'تجميد الدهون · Cryo',
    shortHint: 'تجميد وتكسير الدهون الموضعية',
    summary: 'جلسات تبريد موجّه لتجميد وتكسير الخلايا الدهنية الموضعية بأمان وبدون جراحة.',
    highlights: [
      'تجميد وتكسير الخلايا الدهنية الموضعية بالتبريد',
      'إجراء آمن وموجّه للمناطق العنيدة بدون تدخل جراحي',
    ],
    whatsappText: 'أهلاً د. رنا، أود الاستفسار عن جلسات جهاز الكرايو لتجميد الدهون.',
  },
  {
    id: 'cavitation',
    hash: 'sculpt-cavitation',
    name: 'جهاز الكافيتيشن',
    code: 'Cavitation',
    badge: 'شد وتفتيت · Cavitation',
    shortHint: 'شد وشفط وتفتيت الدهون',
    summary: 'جلسات موجات متخصصة لتفتيت الدهون الموضعية مع شد الأنسجة وتحسين تناسق القوام.',
    highlights: [
      'تفتيت الدهون الموضعية بالموجات فوق الصوتية',
      'شد الأنسجة والشفط السطحي لتحسين تناسق القوام',
    ],
    whatsappText: 'أهلاً د. رنا، أود الاستفسار عن جلسات جهاز الكافيتيشن لشد وتفتيت الدهون.',
  },
  {
    id: 'p333',
    hash: 'sculpt-p333',
    name: 'جهاز P333',
    code: 'P333',
    badge: 'تقوية العضلات · P333',
    shortHint: 'تقوية العضلات وشد القوام',
    summary: 'جلسات مخصصة لتنشيط وتقوية العضلات ورفع كفاءة الشد العضلي ودعم نتائج التفتيت.',
    highlights: ['تنشيط وتقوية العضلات ورفع كفاءة الشد', 'دعم نتائج التفتيت ونحت تناسق الجسم'],
    whatsappText: 'أهلاً د. رنا، أود الاستفسار عن جلسات جهاز P333 لتقوية العضلات.',
  },
];
