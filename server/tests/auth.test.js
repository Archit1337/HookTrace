import request from 'supertest';
import User from '../src/models/User.js';
import { app, clearDatabase, createAuthedAgent, setupDatabase, teardownDatabase } from './helpers/testUtils.js';

beforeAll(setupDatabase);
afterEach(clearDatabase);
afterAll(teardownDatabase);

describe('Authentication', () => {
  const credentials = { name: 'Asha Dev', email: 'asha@test.dev', password: 'Passw0rd!' };

  test('registers a user, hashes the password and sets an httpOnly cookie', async () => {
    const res = await request(app).post('/api/auth/register').send(credentials);

    expect(res.status).toBe(201);
    expect(res.body.data.user).toMatchObject({ name: 'Asha Dev', email: 'asha@test.dev' });
    expect(res.body.data.user.passwordHash).toBeUndefined();

    const cookie = res.headers['set-cookie'][0];
    expect(cookie).toMatch(/^ht_token=/);
    expect(cookie).toMatch(/HttpOnly/i);

    const stored = await User.findOne({ email: 'asha@test.dev' }).select('+passwordHash').lean();
    expect(stored.passwordHash).not.toBe(credentials.password);
    expect(stored.passwordHash).toMatch(/^\$2[aby]\$12\$/); // bcrypt, cost 12
  });

  test('rejects registration with an existing email (409)', async () => {
    await request(app).post('/api/auth/register').send(credentials);
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...credentials, email: 'ASHA@test.dev' }); // emails are case-insensitive

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_TAKEN');
  });

  test('rejects weak passwords and invalid emails with field details (400)', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'A', email: 'not-an-email', password: 'short' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    const fields = res.body.error.details.map((d) => d.field);
    expect(fields).toEqual(expect.arrayContaining(['name', 'email', 'password']));
  });

  test('logs in with valid credentials', async () => {
    await request(app).post('/api/auth/register').send(credentials);
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: credentials.email, password: credentials.password });

    expect(res.status).toBe(200);
    expect(res.headers['set-cookie'][0]).toMatch(/^ht_token=/);
  });

  test('rejects invalid credentials with a generic message (401)', async () => {
    await request(app).post('/api/auth/register').send(credentials);
    const wrongPassword = await request(app)
      .post('/api/auth/login')
      .send({ email: credentials.email, password: 'WrongPass1' });
    const unknownEmail = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@test.dev', password: 'WrongPass1' });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    // Same message either way, so attackers can't tell which emails exist.
    expect(wrongPassword.body.error.message).toBe(unknownEmail.body.error.message);
  });

  test('blocks protected routes without authentication (401)', async () => {
    for (const path of ['/api/auth/me', '/api/endpoints', '/api/events', '/api/events/stats']) {
      const res = await request(app).get(path);
      expect(res.status).toBe(401);
    }
  });

  test('rejects a tampered token', async () => {
    const res = await request(app).get('/api/auth/me').set('Cookie', 'ht_token=not.a.real.token');
    expect(res.status).toBe(401);
  });

  test('returns the current user, and logout clears the session', async () => {
    const { agent } = await createAuthedAgent({ name: 'Ravi' });

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.data.user.name).toBe('Ravi');

    await agent.post('/api/auth/logout').expect(200);
    await agent.get('/api/auth/me').expect(401);
  });

  test('changes password only when the current password is correct', async () => {
    const { agent, credentials: creds } = await createAuthedAgent();

    await agent
      .post('/api/auth/change-password')
      .send({ currentPassword: 'wrong-one', newPassword: 'NewPassw0rd' })
      .expect(400);

    await agent
      .post('/api/auth/change-password')
      .send({ currentPassword: creds.password, newPassword: 'NewPassw0rd' })
      .expect(200);

    await request(app).post('/api/auth/login').send({ email: creds.email, password: 'NewPassw0rd' }).expect(200);
  });
});
