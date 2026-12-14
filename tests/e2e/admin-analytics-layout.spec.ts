import type { ClinicAnalytics } from '@future/shared';
import { expect, test, type Locator } from '@playwright/test';

const date = '2026-12-14';

function analytics(range: 'today' | 'month'): ClinicAnalytics {
  const monthly = range === 'month';
  const day = {
    date,
    booked: monthly ? 165 : 0,
    completed: monthly ? 120 : 0,
    confirmed: monthly ? 35 : 0,
    received: monthly ? 165 : 0,
    pending: 0,
    noShow: 0,
    scheduledMinutes: 480,
    visitMinutes: monthly ? 360 : 0,
    turnCapacity: monthly ? 220 : 20,
    services: [],
  };
  return {
    date,
    today: date,
    weekStart: date,
    weekEnd: date,
    timezone: 'Africa/Cairo',
    demoSchedule: false,
    day,
    week: { received: day.received, days: [day], subscriptionsStarted: 0, subscriptionsActive: 0 },
    period: {
      ...day,
      range,
      startDate: monthly ? '2026-12-01' : date,
      endDate: date,
      attendanceRate: monthly ? 73 : 0,
      revenue: monthly ? 1_234_567.89 : 0,
      expenses: monthly ? 19 : 0,
      netRevenue: monthly ? 1_234_548.89 : 0,
      appointmentRevenue: monthly ? 1_000_000 : 0,
      subscriptionRevenue: monthly ? 234_567.89 : 0,
      expectedRevenue: monthly ? 300 : 0,
      subscriptionsStarted: monthly ? 12 : 0,
      days: [day],
    },
  };
}

async function expectLayout(summary: Locator, columns: number) {
  const layout = await summary.evaluate((grid) => {
    const cards = Array.from(grid.querySelectorAll('article'));
    const firstRow = cards.filter((card) => card.offsetTop === cards[0].offsetTop);
    return {
      columns: firstRow.length,
      direction: getComputedStyle(grid).direction,
      firstInReadingOrder: cards[0].offsetLeft >= firstRow.at(-1)!.offsetLeft,
      contentFits: cards.every((card) =>
        [card, ...card.querySelectorAll<HTMLElement>('h2, p, dl, dt, dd, a')].every(
          (element) => element.scrollWidth <= element.clientWidth + 1,
        ),
      ),
      pageFits: document.documentElement.scrollWidth <= innerWidth,
    };
  });
  expect(layout).toEqual({
    columns,
    direction: 'rtl',
    firstInReadingOrder: true,
    contentFits: true,
    pageFits: true,
  });
}

test('clinic summary fits its container in RTL and preserves report and renewal controls', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url());
    const user = {
      id: 'analytics-layout-doctor',
      role: 'doctor',
      name: 'حساب اختبار التحليلات',
      phone: '01000000000',
      createdAt: date,
    };

    switch (url.pathname) {
      case '/api/auth/me':
        return route.fulfill({
          json: { user: url.searchParams.get('context') === 'admin' ? user : null },
        });
      case '/api/catalog':
        return route.fulfill({
          json: { clinic: { name: 'مركز المستقبل' }, services: [], articles: [] },
        });
      case '/api/admin/analytics':
        return route.fulfill({
          json: analytics(url.searchParams.get('range') === 'month' ? 'month' : 'today'),
        });
      case '/api/admin/overview':
        return route.fulfill({
          json: { activeSubscriptionsCount: 18, expiringSubscriptionsCount: 4 },
        });
      default:
        return route.fulfill({ status: 404, json: { error: { message: 'غير متاح في الاختبار' } } });
    }
  });
  await page.goto('/admin/dashboard');
  const summary = page.getByRole('region', { name: 'ملخص مؤشرات العيادة' });
  await expect(summary.getByRole('heading')).toHaveCount(4);
  await page.evaluate(() => document.fonts.ready);

  for (const [width, columns] of [
    [320, 1],
    [360, 2],
    [390, 2],
    [768, 2],
    [1024, 2],
    [1440, 4],
  ]) {
    await page.setViewportSize({ width, height: 900 });
    await expectLayout(summary, columns);
  }

  await page.setViewportSize({ width: 390, height: 900 });
  const month = page.getByRole('button', { name: 'هذا الشهر' });
  await month.click();
  await expect(month).toHaveAttribute('aria-pressed', 'true');
  await expect(summary.getByText('1,234,548.89', { exact: true })).toBeVisible();
  await expect(summary.getByText('73%', { exact: true })).toBeVisible();
  await expectLayout(summary, 2);
  await expect(summary.getByRole('link', { name: '4 بحاجة للتجديد' })).toHaveAttribute(
    'href',
    '/admin/patients?tab=subscriptions&radar=expiring',
  );

  for (const [trigger, heading, endpoint] of [
    ['تقرير نهاية اليوم', /تقرير نهاية اليوم/, '/api/admin/reports/daily'],
    ['التقرير الشهري', /التقرير الشهري الشامل للعيادة/, '/api/admin/reports/monthly'],
  ] as const) {
    const request = page.waitForRequest((request) => new URL(request.url()).pathname === endpoint);
    await page.getByRole('button', { name: trigger, exact: true }).click();
    await request;
    await expect(page.getByRole('heading', { name: heading, exact: false })).toBeVisible();
    await page.getByRole('button', { name: 'إغلاق', exact: true }).click();
    await expect(page.getByRole('heading', { name: heading, exact: false })).toHaveCount(0);
  }
  await summary.getByRole('link', { name: '4 بحاجة للتجديد' }).click();
  await expect(page).toHaveURL(/\/admin\/patients\?tab=subscriptions&radar=expiring$/);
});
