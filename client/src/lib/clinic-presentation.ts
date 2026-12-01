const shorterTitles = new Map([
  ['برنامج متابعة شهرية بالعيادة', 'برنامج المتابعة الشهرية'],
  ['كشف واستشارة بالعيادة (حضور شخصي)', 'كشف واستشارة في العيادة'],
  ['كشف واستشارة بالعيادة', 'كشف واستشارة في العيادة'],
  ['تغذية المرأة ورعاية الحمل بالعيادة', 'تغذية المرأة ورعاية الحمل'],
  ['إعادة كشف واستشارة متابعة بالعيادة', 'إعادة كشف ومتابعة بالعيادة'],
  ['إعادة كشف ومتابعة بالعيادة', 'إعادة كشف ومتابعة بالعيادة'],
]);

export const clinicServiceTitle = (title: string) => shorterTitles.get(title) ?? title;

export const clinicServiceArtwork = new Map([
  ['nutrition', '/assets/clinic-services-consultation.webp'],
  ['followup', '/assets/clinic-services-consultation.webp'],
  ['women', '/assets/clinic-services-women.webp'],
  ['monthly', '/assets/clinic-services-monthly.webp'],
]);

const serviceRank = new Map([
  ['nutrition', 0],
  ['followup', 1],
  ['women', 2],
  ['monthly', 3],
]);

export const clinicServiceRank = (id: string) => serviceRank.get(id) ?? 2;
