import { DateTime } from 'luxon';
import mongoose from 'mongoose';
import crypto from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { connectDatabase } from '../src/database/connect.js';
import { Appointment } from '../src/models/appointment.model.js';
import { ArticleModel } from '../src/models/article.model.js';
import { Clinic } from '../src/models/clinic.model.js';
import { InBody } from '../src/models/inbody.model.js';
import { Interest } from '../src/models/interest.model.js';
import { PatientNote } from '../src/models/patient-note.model.js';
import { Prescription } from '../src/models/prescription.model.js';
import { Reservation } from '../src/models/reservation.model.js';
import { ServiceModel } from '../src/models/service.model.js';
import { Session } from '../src/models/session.model.js';
import { SubscriptionModel } from '../src/models/subscription.model.js';
import { User } from '../src/models/user.model.js';
import { seed } from '../src/seed.js';
import { createUser } from '../src/services/auth.service.js';
const dbName = 'future_center_test_portal_' + Date.now();
const app = createApp();
const patient = {
  name: 'عميلة اختبار الحساب',
  phone: '01000000011',
  password: 'Patient secret 123',
  consent: true,
};
const post = (agent: ReturnType<typeof request.agent>, url: string, body: unknown) =>
  agent.post(url).set('X-FC-Request', '1').send(body);
const futureDate = () => {
  let d = DateTime.now().setZone('Africa/Cairo').plus({ days: 3 });
  while (d.weekday === 5) d = d.plus({ days: 1 });
  return d.toISODate()!;
};
const booking = (extra: Record<string, unknown> = {}) => ({
  serviceId: 'nutrition',
  date: futureDate(),
  time: '10:00',
  name: patient.name,
  phone: patient.phone,
  consent: true,
  ...extra,
});
async function signedUp(phone = patient.phone) {
  const agent = request.agent(app);
  const response = await post(agent, '/api/auth/register', { ...patient, phone });
  expect(response.status).toBe(201);
  return { agent, response };
}
async function administrator() {
  await createUser('إدارة اختبار', '+201000000099', 'Administrator secret 123', 'admin');
  const agent = request.agent(app);
  expect(
    (
      await post(agent, '/api/auth/login', {
        phone: '01000000099',
        password: 'Administrator secret 123',
      })
    ).status,
  ).toBe(200);
  return agent;
}
beforeAll(async () => {
  await connectDatabase(`mongodb://127.0.0.1:27027/${dbName}?replicaSet=future-center`);
  await seed();
});
beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Session.deleteMany({}),
    Appointment.deleteMany({}),
    Reservation.deleteMany({}),
    Interest.deleteMany({}),
    SubscriptionModel.deleteMany({}),
  ]);
  await ServiceModel.updateMany({}, { $set: { active: true } });
  await ArticleModel.updateMany({}, { $set: { published: true } });
});
afterAll(async () => {
  if (mongoose.connection.name !== dbName || !dbName.startsWith('future_center_test_'))
    throw new Error('Unsafe cleanup');
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});
describe('authenticated patient and administrative workflows', () => {
  it('uses the booked duration for private rescheduling after a service is renamed, shortened and hidden', async () => {
    const { agent } = await signedUp();
    const b = await agent
      .post('/api/appointments')
      .set('X-FC-Request', '1')
      .set('Idempotency-Key', crypto.randomUUID())
      .send(booking({ serviceId: 'women' }));
    expect(b.status).toBe(201);
    expect(
      (
        await request(app)
          .post('/api/appointments')
          .set('Idempotency-Key', crypto.randomUUID())
          .send(booking({ phone: '01000000095', time: '12:15' }))
      ).status,
    ).toBe(201);
    await ServiceModel.updateOne(
      { id: 'women' },
      { $set: { title: 'اسم معدل للخدمة', duration: 45, active: false } },
    );
    const publicSlots = await request(app)
      .get('/api/availability')
      .query({ serviceId: 'women', date: futureDate() });
    expect(publicSlots.body.slots.find((s: { time: string }) => s.time === '11:30').available).toBe(
      true,
    );
    const accountSlots = await agent
      .get(`/api/account/appointments/${b.body.appointment.reference}/availability`)
      .query({ date: futureDate() });
    expect(
      accountSlots.body.slots.find((s: { time: string }) => s.time === '12:15').available,
    ).toBe(false);
    expect(
      accountSlots.body.slots.find((s: { time: string }) => s.time === '10:45').available,
    ).toBe(true);
    const guestSlots = await request(app)
      .get('/api/appointments/availability')
      .set('Authorization', 'Bearer ' + b.body.trackingToken)
      .query({ date: futureDate() });
    expect(guestSlots.body.slots.find((s: { time: string }) => s.time === '12:15').available).toBe(
      false,
    );
    await ServiceModel.updateOne(
      { id: 'women' },
      { $set: { title: 'تغذية المرأة', duration: 45, active: true } },
    );
  });
  it('requires the current password to change credentials and invalidates other signed-in sessions', async () => {
    const { agent } = await signedUp();
    const second = request.agent(app);
    await post(second, '/api/auth/login', { phone: patient.phone, password: patient.password });
    expect(
      (
        await post(agent, '/api/auth/password', {
          currentPassword: 'incorrect',
          password: 'Another password 123',
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await post(agent, '/api/auth/password', {
          currentPassword: patient.password,
          password: 'Another password 123',
        })
      ).status,
    ).toBe(200);
    expect((await agent.get('/api/account')).status).toBe(200);
    expect((await second.get('/api/account')).status).toBe(401);
    expect(
      (await post(second, '/api/auth/login', { phone: patient.phone, password: patient.password }))
        .status,
    ).toBe(401);
  });
  it('declines a time-change request without cancelling the original or removing its pending expiry', async () => {
    const b = await request(app)
      .post('/api/appointments')
      .set('Idempotency-Key', crypto.randomUUID())
      .send(booking());
    const before = await Appointment.findOne({ reference: b.body.appointment.reference }).lean();
    await request(app)
      .post('/api/appointments/reschedule')
      .set('Authorization', 'Bearer ' + b.body.trackingToken)
      .send({ date: futureDate(), time: '12:15' });
    const admin = await administrator();
    const decision = await post(
      admin,
      `/api/admin/appointments/${b.body.appointment.reference}/decision`,
      { action: 'decline_change', reason: 'الوقت الأصلي متاح، تواصلي معنا لمقترح آخر.' },
    );
    expect(decision.status).toBe(200);
    expect(decision.body.status).toBe('pending');
    expect(decision.body.time).toBe('10:00');
    expect(decision.body.reschedule).toBeNull();
    expect(decision.body.holdUntil).toBe(before!.holdUntil!.toISOString());
    expect(await Reservation.countDocuments()).toBe(9);
  });
  it('prevents overlaps even if an administrator shifts the opening time off the previous five-minute grid', async () => {
    expect(
      (
        await request(app)
          .post('/api/appointments')
          .set('Idempotency-Key', crypto.randomUUID())
          .send(booking())
      ).status,
    ).toBe(201);
    const date = futureDate();
    const weekday = DateTime.fromISO(date).weekday;
    const clinic = await Clinic.findOne({ key: 'main' }).lean();
    const hours = clinic!.hours.map((h) => (h.weekday === weekday ? { ...h, start: '10:03' } : h));
    await Clinic.updateOne({ key: 'main' }, { $set: { hours } });
    const r = await request(app)
      .post('/api/appointments')
      .set('Idempotency-Key', crypto.randomUUID())
      .send(booking({ time: '10:03' }));
    expect(r.status).toBe(409);
    await Clinic.updateOne({ key: 'main' }, { $set: { hours: clinic!.hours } });
  });
  it('creates patient-only accounts with hashed credentials, opaque cookies and no exposed hashes', async () => {
    const { agent, response } = await signedUp();
    expect(response.body.user.role).toBe('patient');
    expect(response.headers['set-cookie'][0]).toMatch(/HttpOnly/i);
    expect(response.headers['set-cookie'][0]).toMatch(/SameSite=Lax/i);
    expect(JSON.stringify(response.body)).not.toContain('passwordHash');
    const user = await User.findOne({ phone: '+201000000011' })
      .select('+passwordHash +recoveryHash')
      .lean();
    expect(user?.passwordHash).toMatch(/^scrypt:/);
    expect(user?.passwordHash).not.toContain(patient.password);
    expect(user?.recoveryHash).not.toEqual(response.body.recoveryCode);
    expect((await agent.get('/api/auth/me')).body.user.id).toBe(response.body.user.id);
    expect(
      (await post(agent, '/api/auth/register', { ...patient, phone: '01000000012', role: 'admin' }))
        .status,
    ).toBe(400);
  });
  it('rotates sessions, expires them and revokes logout on the server', async () => {
    const { agent } = await signedUp();
    const old = (await Session.findOne({}).lean())!;
    const login = await post(agent, '/api/auth/login', {
      phone: patient.phone,
      password: patient.password,
    });
    expect(login.status).toBe(200);
    expect(await Session.exists({ _id: old._id })).toBeNull();
    await Session.updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await agent.get('/api/account')).status).toBe(401);
    await post(agent, '/api/auth/login', { phone: patient.phone, password: patient.password });
    await post(agent, '/api/auth/logout', {});
    expect((await agent.get('/api/auth/me')).body.user).toBeNull();
  });
  it('uses one-time recovery codes, revokes other sessions and rejects incorrect credentials', async () => {
    const { agent, response } = await signedUp();
    const other = request.agent(app);
    await post(other, '/api/auth/login', { phone: patient.phone, password: patient.password });
    expect(
      (await post(other, '/api/auth/login', { phone: patient.phone, password: 'wrong password' }))
        .status,
    ).toBe(401);
    const recovered = await post(agent, '/api/auth/recover', {
      phone: patient.phone,
      recoveryCode: response.body.recoveryCode,
      password: 'Changed secret 456',
    });
    expect(recovered.status).toBe(200);
    expect(recovered.body.recoveryCode).not.toBe(response.body.recoveryCode);
    expect((await other.get('/api/account')).status).toBe(401);
    expect(
      (
        await post(agent, '/api/auth/recover', {
          phone: patient.phone,
          recoveryCode: response.body.recoveryCode,
          password: 'Changed secret 789',
        })
      ).status,
    ).toBe(400);
    expect(
      (await post(other, '/api/auth/login', { phone: patient.phone, password: patient.password }))
        .status,
    ).toBe(401);
    expect(
      (
        await post(other, '/api/auth/login', {
          phone: patient.phone,
          password: 'Changed secret 456',
        })
      ).status,
    ).toBe(200);
  });
  it('rejects cross-origin mutations and denies patient administrative access', async () => {
    const { agent } = await signedUp();
    expect(
      (
        await agent
          .post('/api/auth/profile')
          .set('Origin', 'https://attacker.invalid')
          .send({ name: 'اسم معدل' })
      ).status,
    ).toBe(403);
    expect((await agent.get('/api/admin/services')).status).toBe(401);
    const noHeader = await agent.patch('/api/auth/profile').send({ name: 'اسم معدل' });
    expect(noHeader.status).toBe(403);
    expect(
      (await agent.patch('/api/auth/profile').set('X-FC-Request', '1').send({ name: 'اسم معدل' }))
        .status,
    ).toBe(200);
  });
  it('does not expose matching-phone guest data; requires the private token and disallows ownership theft', async () => {
    const guest = await request(app)
      .post('/api/appointments')
      .set('Idempotency-Key', crypto.randomUUID())
      .send(booking());
    expect(guest.status).toBe(201);
    const { agent } = await signedUp();
    expect((await agent.get('/api/account')).body.appointments).toHaveLength(0);
    expect(
      (
        await post(agent, '/api/account/claim', {
          token: crypto.randomBytes(32).toString('base64url'),
        })
      ).status,
    ).toBe(404);
    expect(
      (await post(agent, '/api/account/claim', { token: guest.body.trackingToken })).status,
    ).toBe(200);
    expect((await agent.get('/api/account')).body.appointments).toHaveLength(1);
    const second = await signedUp('01000000012');
    expect(
      (await post(second.agent, '/api/account/claim', { token: guest.body.trackingToken })).status,
    ).toBe(409);
    expect(
      (
        await post(
          second.agent,
          `/api/account/appointments/${guest.body.appointment.reference}/cancel`,
          {},
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await post(
          agent,
          `/api/account/appointments/${guest.body.appointment.reference}/cancel`,
          {},
        )
      ).body.status,
    ).toBe('cancelled');
  });
  it('links new authenticated bookings and program leads to the owner only', async () => {
    const { agent } = await signedUp();
    const r = await agent
      .post('/api/appointments')
      .set('X-FC-Request', '1')
      .set('Idempotency-Key', crypto.randomUUID())
      .send(booking());
    expect(r.status).toBe(201);
    expect((await agent.get('/api/account')).body.appointments[0].reference).toBe(
      r.body.appointment.reference,
    );
    expect(
      (
        await post(agent, '/api/interests', {
          programId: 'monthly',
          name: patient.name,
          phone: patient.phone,
          consent: true,
        })
      ).status,
    ).toBe(201);
    const data = (await agent.get('/api/account')).body;
    expect(data.interests).toHaveLength(1);
    expect(data.interests[0].phone).toBeUndefined();
    const second = await signedUp('01000000012');
    expect((await second.agent.get('/api/account')).body.interests).toHaveLength(0);
  });
  it('supports admin approval, searching and price changes without rewriting old booking prices', async () => {
    const { agent } = await signedUp();
    const b = await agent
      .post('/api/appointments')
      .set('X-FC-Request', '1')
      .set('Idempotency-Key', crypto.randomUUID())
      .send(booking());
    const admin = await administrator();
    const list = await admin
      .get('/api/admin/booking-list')
      .query({ search: b.body.appointment.reference });
    expect(list.body.total).toBe(1);
    expect(list.body.appointments[0].phone).toBe('+201000000011');
    const approve = await post(
      admin,
      `/api/admin/appointments/${b.body.appointment.reference}/decision`,
      { action: 'approve' },
    );
    expect(approve.body.status).toBe('confirmed');
    const services = (await admin.get('/api/admin/services')).body.services;
    const service = services.find((s: { id: string }) => s.id === 'nutrition');
    const oldPrice = service.price;
    service.price = oldPrice + 100;
    expect(
      (await admin.put('/api/admin/services/nutrition').set('X-FC-Request', '1').send(service))
        .status,
    ).toBe(200);
    expect((await Appointment.findOne({ reference: b.body.appointment.reference }))?.price).toBe(
      oldPrice,
    );
    service.active = false;
    expect(
      (await admin.put('/api/admin/services/nutrition').set('X-FC-Request', '1').send(service))
        .status,
    ).toBe(200);
    expect(
      (await request(app).get('/api/catalog')).body.services.some(
        (s: { id: string }) => s.id === 'nutrition',
      ),
    ).toBe(false);
    expect(
      (
        await request(app)
          .post('/api/appointments')
          .set('Idempotency-Key', crypto.randomUUID())
          .send(booking({ time: '11:00' }))
      ).status,
    ).toBe(404);
  });
  it('manages subscriptions and sessions, validates totals, and keeps private notes out of the patient account', async () => {
    const { agent, response } = await signedUp();
    const admin = await administrator();
    const sub = {
      userId: response.body.user.id,
      name: patient.name,
      phone: patient.phone,
      programId: 'monthly',
      price: 1500,
      sessionsTotal: 4,
      sessionsUsed: 1,
      startDate: futureDate(),
      endDate: DateTime.fromISO(futureDate()).plus({ days: 30 }).toISODate(),
      status: 'active',
      notes: 'ملاحظة إدارية خاصة',
    };
    const saved = await admin
      .put('/api/admin/subscriptions/new')
      .set('X-FC-Request', '1')
      .send(sub);
    expect(saved.status).toBe(200);
    const account = (await agent.get('/api/account')).body;
    expect(account.subscriptions[0].sessionsUsed).toBe(1);
    expect(account.subscriptions[0].notes).toBeUndefined();
    expect(account.subscriptions[0].phone).toBeUndefined();
    expect(
      (
        await admin
          .put(`/api/admin/subscriptions/${saved.body.id}`)
          .set('X-FC-Request', '1')
          .send({ ...sub, sessionsUsed: 5 })
      ).status,
    ).toBe(400);
    expect(
      (await admin.get('/api/admin/audit')).body.events.some(
        (e: { action: string }) => e.action === 'subscription.save',
      ),
    ).toBe(true);
  });

  it('publishes independently uploaded before and after image references and allows clearing them', async () => {
    const agent = await administrator();
    const story = {
      name: 'حالة اختبار',
      title: 'تجربة اختبار الصور',
      category: 'تغذية',
      weightLostKg: 1,
      durationText: 'شهر',
      programTitle: 'برنامج اختبار',
      quote: 'نص للمعاينة والاختبار فقط.',
      storyType: 'transformation',
      published: true,
      beforeImageUrl: '/stories/before-test.webp',
      afterImageUrl: '/stories/after-test.webp',
    };
    const created = await post(agent, '/api/admin/stories', story);
    expect(created.status).toBe(201);
    const id = created.body.story.id;
    const readPublic = async () => {
      const response = await request(app).get('/api/stories');
      return response.body.stories.find((record: { id: string }) => record.id === id);
    };
    expect(await readPublic()).toMatchObject({
      beforeImageUrl: story.beforeImageUrl,
      afterImageUrl: story.afterImageUrl,
    });
    expect(
      (
        await agent
          .put('/api/admin/stories/' + id)
          .set('X-FC-Request', '1')
          .send({
            beforeImageUrl: '',
            afterImageUrl: '',
          })
      ).status,
    ).toBe(200);
    expect(await readPublic()).not.toHaveProperty('beforeImageUrl');
    expect(await readPublic()).not.toHaveProperty('afterImageUrl');
  });
  it('edits publication state and settings without accepting scripts or exposing draft articles', async () => {
    const admin = await administrator();
    const article = (await admin.get('/api/admin/articles')).body.articles[0];
    article.published = false;
    expect(
      (
        await admin
          .put(`/api/admin/articles/${article.slug}`)
          .set('X-FC-Request', '1')
          .send(article)
      ).status,
    ).toBe(200);
    expect(
      (await request(app).get('/api/catalog')).body.articles.some(
        (a: { slug: string }) => a.slug === article.slug,
      ),
    ).toBe(false);
    article.image = 'https://attacker.invalid/tracking.svg';
    expect(
      (
        await admin
          .put(`/api/admin/articles/${article.slug}`)
          .set('X-FC-Request', '1')
          .send(article)
      ).status,
    ).toBe(400);
    const settings = (await admin.get('/api/admin/settings')).body;
    settings.address = 'عنوان اختبار معتمد';
    expect(
      (await admin.put('/api/admin/settings').set('X-FC-Request', '1').send(settings)).status,
    ).toBe(200);
    expect((await request(app).get('/api/catalog')).body.clinic.address).toBe(settings.address);
  });

  it('lists only confirmed visits that ended without an outcome, and clears them once recorded', async () => {
    const cairo = DateTime.now().setZone('Africa/Cairo');
    const make = (reference: string, date: string, status: string) =>
      Appointment.create({
        reference,
        serviceId: 'nutrition',
        serviceTitle: 'كشف واستشارة بالعيادة',
        date,
        time: '10:00',
        duration: 30,
        status,
        name: 'مريضة اختبار التقفيل',
        phone: '01022223333',
        tokenHash: crypto.randomBytes(32).toString('hex'),
        payloadHash: crypto.randomBytes(32).toString('hex'),
        idempotencyHash: crypto.randomBytes(32).toString('hex'),
        history: [{ status, at: new Date(), message: 'اختبار', actor: 'admin' }],
      });
    const pastDate = cairo.minus({ days: 3 }).toISODate()!;
    await make('FC-PAST1', pastDate, 'confirmed');
    await make('FC-FUTR1', futureDate(), 'confirmed');
    await make('FC-PAST2', pastDate, 'completed');

    expect((await request(app).get('/api/admin/appointments/awaiting-outcome')).status).toBe(401);

    const admin = await administrator();
    const before = await admin.get('/api/admin/appointments/awaiting-outcome');
    expect(before.status).toBe(200);
    expect(before.body.total).toBe(1);
    expect(before.body.appointments.map((a: { reference: string }) => a.reference)).toEqual([
      'FC-PAST1',
    ]);

    expect(
      (await post(admin, '/api/admin/appointments/FC-PAST1/decision', { action: 'complete' }))
        .status,
    ).toBe(200);
    const after = await admin.get('/api/admin/appointments/awaiting-outcome');
    expect(after.body.total).toBe(0);
    expect(after.body.appointments).toEqual([]);
  });

  it('refuses passwordless quick login unless explicitly enabled for local development', async () => {
    expect((await request(app).get('/api/auth/quick-login')).status).toBe(404);
    expect(
      (await post(request.agent(app), '/api/auth/quick-login', { role: 'admin' })).status,
    ).toBe(404);
  });

  it('backfills followup service on pre-existing clinics unless explicitly deleted by admin', async () => {
    await ServiceModel.deleteOne({ id: 'followup' });
    await seed();
    const backfilled = await ServiceModel.findOne({ id: 'followup' }).lean();
    expect(backfilled?.id).toBe('followup');

    const admin = await administrator();
    expect((await admin.delete('/api/admin/services/followup').set('X-FC-Request', '1')).status).toBe(
      200,
    );
    await seed();
    expect(await ServiceModel.findOne({ id: 'followup' }).lean()).toBeNull();
  });

  it('records staff attribution on manual booking and deletes appointments cleanly', async () => {
    const admin = await administrator();
    const date = futureDate();
    const res = await admin
      .post('/api/admin/manual-booking')
      .set('X-FC-Request', '1')
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        serviceId: 'nutrition',
        date,
        time: '11:00',
        name: 'سلمى أحمد علي',
        phone: '01011223344',
        consent: true,
        recordedByName: 'سارة',
      });
    expect(res.status).toBe(201);
    expect(res.body.appointment.recordedByName).toBe('سارة');

    const ref = res.body.appointment.reference as string;
    const listRes = await admin.get('/api/admin/booking-list');
    expect(listRes.status).toBe(200);
    const listed = listRes.body.appointments.find((a: { reference: string }) => a.reference === ref);
    expect(listed?.recordedByName).toBe('سارة');

    expect(await Reservation.countDocuments()).toBeGreaterThan(0);

    const delRes = await admin
      .delete(`/api/admin/appointments/${encodeURIComponent(ref)}`)
      .set('X-FC-Request', '1');
    expect(delRes.status).toBe(200);
    expect(delRes.body.ok).toBe(true);
    expect(await Appointment.findOne({ reference: ref }).lean()).toBeNull();
    expect(await Reservation.countDocuments()).toBe(0);
  });

  it('previews all linked records before deleting a patient account and removes them atomically', async () => {
    const admin = await administrator();
    const created = await post(admin, '/api/admin/patients', {
      name: 'نورهان محمد اختبار',
      phone: '01055667788',
      age: 26,
    });
    expect(created.status).toBe(201);
    const patientId = created.body.user.id as string;
    const patientPhone = created.body.user.phone as string;

    const date = futureDate();
    const manualBookRes = await admin
      .post('/api/admin/manual-booking')
      .set('X-FC-Request', '1')
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        serviceId: 'nutrition',
        date,
        time: '12:00',
        name: 'نورهان محمد اختبار',
        phone: '01055667788',
        consent: true,
        userId: patientId,
        recordedByName: 'ندى',
      });
    expect(manualBookRes.status).toBe(201);

    await Promise.all([
      SubscriptionModel.create({
        reference: 'SUB-DEL-1',
        userId: new mongoose.Types.ObjectId(patientId),
        name: 'نورهان محمد اختبار',
        phone: patientPhone,
        programId: 'monthly',
        programTitle: 'متابعة شهرية',
        price: 280,
        sessionsTotal: 4,
        sessionsUsed: 1,
        startDate: date,
        endDate: date,
        status: 'active',
      }),
      InBody.create({
        userId: new mongoose.Types.ObjectId(patientId),
        patientName: 'نورهان محمد اختبار',
        patientPhone,
        date,
        weight: 72,
      }),
      Prescription.create({
        userId: new mongoose.Types.ObjectId(patientId),
        patientName: 'نورهان محمد اختبار',
        patientPhone,
        date,
        goal: 'إنقاص وزن',
      }),
      PatientNote.create({
        userId: new mongoose.Types.ObjectId(patientId),
        patientPhone,
        patientName: 'نورهان محمد اختبار',
        text: 'ملاحظة اختبار',
        authorName: 'طبيبة المركز',
      }),
    ]);

    const preview = await admin.get(`/api/admin/patients/${patientId}/delete-preview`);
    expect(preview.status).toBe(200);
    expect(preview.body.summary.appointmentsCount).toBe(1);
    expect(preview.body.summary.activeAppointmentsCount).toBe(1);
    expect(preview.body.summary.subscriptionsCount).toBe(1);
    expect(preview.body.summary.inbodyCount).toBe(1);
    expect(preview.body.summary.prescriptionsCount).toBe(1);
    expect(preview.body.summary.notesCount).toBe(1);
    expect(preview.body.summary.totalLinkedRecords).toBeGreaterThanOrEqual(5);

    const del = await admin.delete(`/api/admin/patients/${patientId}`).set('X-FC-Request', '1');
    expect(del.status).toBe(200);
    expect(del.body.ok).toBe(true);
    expect(del.body.deleted.appointments).toBe(1);
    expect(del.body.deleted.subscriptions).toBe(1);
    expect(del.body.deleted.inbody).toBe(1);
    expect(del.body.deleted.prescriptions).toBe(1);
    expect(del.body.deleted.notes).toBe(1);

    expect(await User.findById(patientId).lean()).toBeNull();
    expect(await Appointment.countDocuments()).toBe(0);
    expect(await Reservation.countDocuments()).toBe(0);
    expect(await SubscriptionModel.countDocuments()).toBe(0);
    expect(await InBody.countDocuments()).toBe(0);
    expect(await Prescription.countDocuments()).toBe(0);
    expect(await PatientNote.countDocuments()).toBe(0);
  });

  it('previews and deletes an entire guest case (all appointments and records) from an appointment reference', async () => {
    const admin = await administrator();
    const date1 = futureDate();

    const b1 = await admin
      .post('/api/admin/manual-booking')
      .set('X-FC-Request', '1')
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        serviceId: 'nutrition',
        date: date1,
        time: '13:00',
        name: 'حالة تجريبية - سارة محمد',
        phone: '01099887766',
        consent: true,
        recordedByName: 'سارة',
      });
    expect(b1.status).toBe(201);

    const b2 = await admin
      .post('/api/admin/manual-booking')
      .set('X-FC-Request', '1')
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        serviceId: 'nutrition',
        date: date1,
        time: '12:00',
        name: 'حالة تجريبية - سارة محمد',
        phone: '01099887766',
        consent: true,
        recordedByName: 'سارة',
      });
    expect(b2.status).toBe(201);

    await InBody.create({
      patientName: 'حالة تجريبية - سارة محمد',
      patientPhone: '+201099887766',
      date: date1,
      weight: 68,
    });

    const ref = b1.body.appointment.reference as string;
    const preview = await admin.get(
      `/api/admin/appointments/${encodeURIComponent(ref)}/case-delete-preview`,
    );
    expect(preview.status).toBe(200);
    expect(preview.body.patient.hasAccount).toBe(false);
    expect(preview.body.summary.appointmentsCount).toBe(2);
    expect(preview.body.summary.inbodyCount).toBe(1);

    const del = await admin
      .delete(`/api/admin/appointments/${encodeURIComponent(ref)}/case`)
      .set('X-FC-Request', '1');
    expect(del.status).toBe(200);
    expect(del.body.ok).toBe(true);
    expect(del.body.deleted.appointments).toBe(2);
    expect(del.body.deleted.inbody).toBe(1);

    expect(await Appointment.countDocuments()).toBe(0);
    expect(await Reservation.countDocuments()).toBe(0);
    expect(await InBody.countDocuments()).toBe(0);
  });

  it('normalizes legacy subscriptions, inbody, and interest documents without throwing errors', async () => {
    const admin = await administrator();
    const created = await post(admin, '/api/admin/patients', {
      name: 'مريضة بيانات قديمة',
      phone: '01077889900',
    });
    expect(created.status).toBe(201);
    const patientObjId = new mongoose.Types.ObjectId(created.body.user.id as string);

    await mongoose.connection.collection('subscriptions').insertOne({
      reference: 'SUB-LEGACY-1',
      userId: patientObjId,
      patientName: 'مريضة بيانات قديمة',
      patientPhone: '+201077889900',
      programTitle: 'برنامج متابعة شهرية بالعيادة',
      totalSessions: 4,
      usedSessions: 2,
      price: 280,
      status: 'active',
      startDate: '2026-12-01',
      endDate: '2026-12-31',
      createdAt: new Date(),
    });

    await mongoose.connection.collection('inbodies').insertOne({
      userId: patientObjId,
      date: '2026-12-05',
      weightKg: 76.5,
      muscleMassKg: 26.2,
      notes: 'تحسن ملحوظ',
      createdAt: new Date(),
    });

    await mongoose.connection.collection('interests').insertOne({
      reference: 'INT-LEGACY-1',
      serviceId: 'monthly',
      serviceTitle: 'برنامج متابعة شهرية بالعيادة',
      name: 'سارة علي',
      phone: '+201055443322',
      status: 'new',
      createdAt: new Date(),
    });

    const subsRes = await admin.get('/api/admin/subscriptions');
    expect(subsRes.status).toBe(200);
    const sub = subsRes.body.subscriptions.find(
      (s: { reference: string }) => s.reference === 'SUB-LEGACY-1',
    );
    expect(sub.name).toBe('مريضة بيانات قديمة');
    expect(sub.sessionsTotal).toBe(4);
    expect(sub.sessionsUsed).toBe(2);
    expect(sub.programId).toBe('monthly');

    const inbodyRes = await admin.get('/api/admin/inbody');
    expect(inbodyRes.status).toBe(200);
    expect(inbodyRes.body.records[0].patientName).toBe('مريضة بيانات قديمة');
    expect(inbodyRes.body.records[0].weight).toBe(76.5);
    expect(inbodyRes.body.records[0].muscleMass).toBe(26.2);
    expect(inbodyRes.body.records[0].doctorNotes).toBe('تحسن ملحوظ');

    const intRes = await admin.get('/api/admin/program-requests');
    expect(intRes.status).toBe(200);
    expect(intRes.body.interests[0].programId).toBe('monthly');
    expect(intRes.body.interests[0].programTitle).toBe('برنامج متابعة شهرية بالعيادة');
  });

  it('splits 280 EGP 4-session monthly subscription into 70 EGP per attended session in daily/monthly reports without double-counting', async () => {
    const admin = await administrator();
    const cairoToday = DateTime.now().setZone('Africa/Cairo').toISODate()!;
    const currentMonth = cairoToday.slice(0, 7);
    const nextDate = futureDate();

    // 1. Book a monthly visit for today (expected session fee = 70 EGP) and complete it
    const b1 = await admin
      .post('/api/admin/manual-booking')
      .set('X-FC-Request', '1')
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        serviceId: 'monthly',
        date: cairoToday,
        time: '13:00',
        name: 'علا حسام الدين',
        phone: '01033445566',
        consent: true,
        recordedByName: 'سارة',
      });
    expect(b1.status).toBe(201);
    const ref1 = b1.body.appointment.reference as string;
    expect(b1.body.appointment.subscriptionId).toBeTruthy();
    expect(b1.body.appointment.price).toBe(70);

    // Immediately appears in Subscriptions tab as pending (0/4, per_session) with staff attribution,
    // without realizing revenue before the patient actually attends
    const preSubs = await admin.get('/api/admin/subscriptions');
    expect(preSubs.status).toBe(200);
    const createdSub = preSubs.body.subscriptions.find(
      (s: { id: string }) => s.id === b1.body.appointment.subscriptionId,
    );
    expect(createdSub).toBeTruthy();
    expect(createdSub.status).toBe('pending');
    expect(createdSub.paymentMode).toBe('per_session');
    expect(createdSub.perSessionPrice).toBe(70);
    expect(createdSub.price).toBe(280);
    expect(createdSub.sessionsUsed).toBe(0);
    expect(createdSub.sessionsTotal).toBe(4);
    expect(createdSub.recordedByName).toBe('سارة');

    const preOverview = await admin.get('/api/admin/overview');
    expect(preOverview.body.todaySubscriptionRevenue).toBe(0);

    const complete1 = await post(admin, `/api/admin/appointments/${ref1}/decision`, {
      action: 'complete',
      price: 70,
    });
    expect(complete1.status).toBe(200);
    expect(complete1.body.subscriptionSessionNumber).toBe(1);
    expect(complete1.body.price).toBe(70);

    // Revenue in overview & daily report must equal 70 (subscription session #1), NOT 280 or 140!
    const overviewRes = await admin.get('/api/admin/overview');
    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.todayRevenue).toBe(0);
    expect(overviewRes.body.todaySubscriptionRevenue).toBe(70);
    expect(overviewRes.body.totalDailyRevenue).toBe(70);

    const dailyRes1 = await admin.get(`/api/admin/reports/daily?date=${cairoToday}`);
    expect(dailyRes1.status).toBe(200);
    expect(dailyRes1.body.metrics.clinicAppointmentsRevenue).toBe(0);
    expect(dailyRes1.body.metrics.subscriptionsCollectedRevenue).toBe(70);
    expect(dailyRes1.body.metrics.actualCollectedRevenue).toBe(70);
    const row1 = dailyRes1.body.appointmentsList.find(
      (a: { reference: string }) => a.reference === ref1,
    );
    expect(row1?.price).toBe(70);
    expect(row1?.isSubscriptionCovered).toBe(true);
    expect(row1?.subscriptionSessionNumber).toBe(1);

    // 2. Check eligibility returns activeSubscription with 3 remaining sessions and 70 EGP per session
    const eligRes = await admin.get('/api/admin/appointments/check-eligibility').query({
      phone: '01033445566',
      date: nextDate,
    });
    expect(eligRes.status).toBe(200);
    expect(eligRes.body.activeSubscription).toBeTruthy();
    expect(eligRes.body.activeSubscription.sessionsTotal).toBe(4);
    expect(eligRes.body.activeSubscription.sessionsUsed).toBe(1);
    expect(eligRes.body.activeSubscription.remainingSessions).toBe(3);
    expect(eligRes.body.activeSubscription.paymentMode).toBe('per_session');
    expect(eligRes.body.activeSubscription.perSessionPrice).toBe(70);

    // 3. Book session #2 today at another slot using subscriptionId -> price 70, and complete it
    const b2 = await admin
      .post('/api/admin/manual-booking')
      .set('X-FC-Request', '1')
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        serviceId: 'nutrition',
        date: cairoToday,
        time: '15:00',
        name: 'علا حسام الدين',
        phone: '01033445566',
        consent: true,
        subscriptionId: eligRes.body.activeSubscription.id,
        recordedByName: 'سارة',
      });
    expect(b2.status).toBe(201);
    expect(b2.body.appointment.price).toBe(70);
    const ref2 = b2.body.appointment.reference as string;

    const complete2 = await post(admin, `/api/admin/appointments/${ref2}/decision`, {
      action: 'complete',
    });
    expect(complete2.status).toBe(200);
    expect(complete2.body.subscriptionSessionNumber).toBe(2);
    expect(complete2.body.price).toBe(70);

    const subAfter2 = await SubscriptionModel.findById(eligRes.body.activeSubscription.id).lean();
    expect(subAfter2?.sessionsUsed).toBe(2);

    const monthlyRes = await admin.get(
      `/api/admin/reports/monthly?month=${currentMonth}&refresh=1`,
    );
    expect(monthlyRes.status).toBe(200);
    expect(monthlyRes.body.metrics.clinicAppointmentsRevenue).toBe(0);
    expect(monthlyRes.body.metrics.subscriptionsCollectedRevenue).toBe(140);
    expect(monthlyRes.body.metrics.grossRevenue).toBe(140);

    // 4. Deleting session #2 restores sessionsUsed back to 1
    const del2 = await admin
      .delete(`/api/admin/appointments/${encodeURIComponent(ref2)}`)
      .set('X-FC-Request', '1');
    expect(del2.status).toBe(200);
    const subAfterDel = await SubscriptionModel.findById(eligRes.body.activeSubscription.id).lean();
    expect(subAfterDel?.sessionsUsed).toBe(1);
  });
});
