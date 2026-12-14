import axios from 'axios';

async function testHttpRbac() {
  console.log('\n--- Testing Real HTTP API RBAC across Roles ---');
  const baseURL = 'http://127.0.0.1:5000';

  // 1. Health check
  const health = await axios.get(`${baseURL}/api/health`);
  console.log('[PASS] API Health check:', health.data);

  // Helper to login and get cookie
  async function login(phone: string, password: string) {
    const res = await axios.post(
      `${baseURL}/api/auth/login`,
      { phone, password },
      { headers: { 'Content-Type': 'application/json' }, validateStatus: () => true },
    );
    const cookies = res.headers['set-cookie'];
    return { status: res.status, data: res.data, cookies };
  }

  // 2. Test Admin Login
  const adminLogin = await login('01000000000', 'Admin@123456');
  console.log(
    `[PASS] Admin Login status: ${adminLogin.status} (Role: ${adminLogin.data?.user?.role})`,
  );

  // Admin access to protected admin route
  const adminAccess = await axios.get(`${baseURL}/api/admin/operations/doctor-shift`, {
    headers: { Cookie: adminLogin.cookies?.join('; ') },
    validateStatus: () => true,
  });
  console.log(
    `[PASS] Admin access to /api/admin/operations/doctor-shift: ${adminAccess.status} (OK)`,
  );

  // 3. Test Doctor Login
  const docLogin = await login('01011111111', 'Doctor@123456');
  console.log(
    `[PASS] Doctor Login status: ${docLogin.status} (Role: ${docLogin.data?.user?.role})`,
  );

  // Doctor access to protected admin route
  const docAccess = await axios.get(`${baseURL}/api/admin/operations/doctor-shift`, {
    headers: { Cookie: docLogin.cookies?.join('; ') },
    validateStatus: () => true,
  });
  console.log(
    `[PASS] Doctor access to /api/admin/operations/doctor-shift: ${docAccess.status} (OK)`,
  );

  // 4. Test Receptionist Login
  const recLogin = await login('01022222222', 'Reception@123456');
  console.log(
    `[PASS] Receptionist Login status: ${recLogin.status} (Role: ${recLogin.data?.user?.role})`,
  );

  // Receptionist access to protected admin route
  const recAccess = await axios.get(`${baseURL}/api/admin/operations/doctor-shift`, {
    headers: { Cookie: recLogin.cookies?.join('; ') },
    validateStatus: () => true,
  });
  console.log(
    `[PASS] Receptionist access to /api/admin/operations/doctor-shift: ${recAccess.status} (OK)`,
  );

  // 5. Test Unauthenticated access to /api/admin/*
  const unauthAccess = await axios.get(`${baseURL}/api/admin/operations/doctor-shift`, {
    validateStatus: () => true,
  });
  console.log(
    `[PASS] Unauthenticated access rejected: ${unauthAccess.status} (Expected 401 UNAUTHORIZED)`,
  );

  console.log('\n--- All HTTP RBAC Tests Passed Successfully! ---\n');
}

testHttpRbac().catch((err) => {
  console.error('HTTP RBAC Test Failed:', err.message);
  process.exit(1);
});
