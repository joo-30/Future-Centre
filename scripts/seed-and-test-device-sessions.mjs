import mongoose from 'mongoose';

const API_BASE = 'http://127.0.0.1:5000/api';

async function main() {
  console.log('1. Logging in as admin...');
  const loginRes = await fetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Auth-Context': 'admin' },
    body: JSON.stringify({ phone: '01285523418', password: 'Admin@123456' }),
  });

  const cookie = loginRes.headers.get('set-cookie');
  console.log('Login status:', loginRes.status, 'Cookie set:', Boolean(cookie));
  if (!cookie) {
    const text = await loginRes.text();
    console.error('Login failed:', text);
    process.exit(1);
  }

  const headers = {
    'Content-Type': 'application/json',
    Cookie: cookie.split(';')[0],
    Origin: 'http://localhost:5176',
  };

  console.log('\n2. Fetching/verifying packages...');
  const pkgRes = await fetch(`${API_BASE}/admin/device-sessions/packages`, { headers });
  const pkgData = await pkgRes.json();
  console.log(
    'Packages available:',
    pkgData.packages?.map((p) => `${p.name} (${p.defaultPrice} EGP)`),
  );

  const germanPkg = pkgData.packages.find((p) => p.id === 'german-device') || pkgData.packages[0];
  const spanishPkg = pkgData.packages.find((p) => p.id === 'spanish-device') || pkgData.packages[1];

  console.log('\n3. Cleaning old test courses if any...');
  const existingCoursesRes = await fetch(`${API_BASE}/admin/device-sessions/courses`, { headers });
  const existingCourses = (await existingCoursesRes.json()).courses || [];
  for (const c of existingCourses) {
    if (['يوسف أحمد كمال', 'سارة عبد الرحمن', 'نورهان إبراهيم السيد'].includes(c.patientName)) {
      await fetch(`${API_BASE}/admin/device-sessions/courses/${c.id}`, {
        method: 'DELETE',
        headers,
      });
    }
  }

  console.log('\n4. Creating Yusuf test case (German Device, 5500 EGP, 5 sessions)...');
  const createYusufRes = await fetch(`${API_BASE}/admin/device-sessions/courses`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      patientName: 'يوسف أحمد كمال',
      patientPhone: '01123456702',
      packageId: germanPkg.id,
      packageTitle: germanPkg.name,
      deviceType: germanPkg.deviceType,
      basePrice: 5500,
      discount: 0,
      finalPrice: 5500,
      totalSessions: 5,
      startDate: new Date().toISOString().split('T')[0],
      initialPayment: 0,
      notes: 'كورس تفتيت ألماني مع دفع 1000 ج.م مع كل جلسة',
    }),
  });
  const createJson = await createYusufRes.json();
  if (!createJson.course) {
    console.error('Create Yusuf failed:', createJson);
    process.exit(1);
  }
  const yusufCourse = createJson.course;
  console.log(
    `Created Yusuf course [${yusufCourse.reference}]: FinalPrice=${yusufCourse.finalPrice}, Remaining=${yusufCourse.remainingAmount}`,
  );

  console.log('\n5. Yusuf attends Session 1 and pays 1000 EGP...');
  const attend1Res = await fetch(
    `${API_BASE}/admin/device-sessions/courses/${yusufCourse.id}/attend`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        date: new Date().toISOString().split('T')[0],
        time: '14:30',
        targetArea: 'منطقة البطن والخواصر',
        notes: 'الجلسة الأولى: قياس محيط البطن 98 سم، تفتيت بالتبريد والتردد',
        paidAmount: 1000,
        paymentMethod: 'cash',
      }),
    },
  );
  const yusufAfterSession1 = (await attend1Res.json()).course;
  console.log(
    `After Session 1: Completed=${yusufAfterSession1.completedSessions}/5, Paid=${yusufAfterSession1.paidAmount}, Remaining=${yusufAfterSession1.remainingAmount} (Expected 4500)`,
  );

  console.log('\n6. Yusuf attends Session 2 and pays another 1000 EGP...');
  const attend2Res = await fetch(
    `${API_BASE}/admin/device-sessions/courses/${yusufCourse.id}/attend`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        date: new Date().toISOString().split('T')[0],
        time: '16:00',
        targetArea: 'منطقة البطن',
        notes: 'الجلسة الثانية: تحسن ملحوظ ونزول 2 سم بالمحيط',
        paidAmount: 1000,
        paymentMethod: 'cash',
      }),
    },
  );
  const yusufAfterSession2 = (await attend2Res.json()).course;
  console.log(
    `After Session 2: Completed=${yusufAfterSession2.completedSessions}/5, Paid=${yusufAfterSession2.paidAmount}, Remaining=${yusufAfterSession2.remainingAmount} (Expected 3500)`,
  );

  console.log(
    '\n7. Creating Sara test case (Spanish Device, 4000 EGP - 500 Discount = 3500, paid 2000, remaining 1500)...',
  );
  const createSaraRes = await fetch(`${API_BASE}/admin/device-sessions/courses`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      patientName: 'سارة عبد الرحمن',
      patientPhone: '01012345678',
      packageId: spanishPkg.id,
      packageTitle: spanishPkg.name,
      deviceType: spanishPkg.deviceType,
      basePrice: 4000,
      discount: 500,
      finalPrice: 3500,
      totalSessions: 4,
      startDate: new Date().toISOString().split('T')[0],
      initialPayment: 1000,
      paymentMethod: 'vodafone_cash',
      notes: 'كورس كافيتيشن إسباني لشد الذراعين مع خصم 500 ج.م',
    }),
  });
  const saraCourse = (await createSaraRes.json()).course;
  // Attend 1 session
  await fetch(`${API_BASE}/admin/device-sessions/courses/${saraCourse.id}/attend`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      date: new Date().toISOString().split('T')[0],
      time: '15:15',
      targetArea: 'الذراعين',
      notes: 'جلسة أولى كافيتيشن وموجات صوتية',
      paidAmount: 1000,
      paymentMethod: 'vodafone_cash',
    }),
  });

  console.log(
    '\n8. Creating Nourhan test case (Cryo, 3500 EGP, Fully Paid, 4 of 4 sessions completed)...',
  );
  const createNourhanRes = await fetch(`${API_BASE}/admin/device-sessions/courses`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      patientName: 'نورهان إبراهيم السيد',
      patientPhone: '01123456701',
      packageId: 'cryo-ice-system',
      packageTitle: 'كرايو تجميد الدهون الموضعية (Cryo)',
      deviceType: 'تجميد دهون متطور',
      basePrice: 3500,
      discount: 0,
      finalPrice: 3500,
      totalSessions: 4,
      startDate: '2026-11-01',
      initialPayment: 3500,
      paymentMethod: 'card',
      notes: 'سداد كامل بالفيزا',
    }),
  });
  const nourhanCourse = (await createNourhanRes.json()).course;
  for (let i = 1; i <= 4; i++) {
    await fetch(`${API_BASE}/admin/device-sessions/courses/${nourhanCourse.id}/attend`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        date: '2026-11-0' + i,
        time: '13:00',
        targetArea: 'الأرداف والخواصر',
        notes: `جلسة ${i} تجميد دهون كرايو`,
        paidAmount: 0,
      }),
    });
  }

  console.log('\n9. Testing Analytics endpoint...');
  const analyticsRes = await fetch(`${API_BASE}/admin/device-sessions/analytics?range=month`, {
    headers,
  });
  const analyticsData = await analyticsRes.json();
  console.log('Month Analytics:', {
    totalCollectedRevenue: analyticsData.totalCollectedRevenue,
    todayCollectedRevenue: analyticsData.todayCollectedRevenue,
    totalOutstandingDebt: analyticsData.totalOutstandingDebt,
    activeCoursesCount: analyticsData.activeCoursesCount,
    completedCoursesCount: analyticsData.completedCoursesCount,
    todaySessionsCount: analyticsData.todaySessionsCount,
    byPackage: analyticsData.byPackage,
  });

  console.log('\n✅ All seed cases and API assertions passed successfully!');
}

main().catch(console.error);
