
import { beforeEach, describe, expect, test } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import app from '../app.js';
import { User } from '../src/models/schemas/users.js';
import { Role } from '../src/models/schemas/roles.js';

const adminEmail = 'admin@example.com';
const customerEmail = 'customer@example.com';
const adminPassword = 'AdminPass1';
const customerPassword = 'CustomerPass1';

const loginAs = async (email, password) => {
  const agent = request.agent(app);

  const response = await agent
    .post('/login')
    .type('form')
    .send({ email, password });

  expect(response.status).toBe(302);

  return agent;
};

describe('Users API Read - Profile and Users List', () => {
  beforeEach(async () => {
    const adminRole = await Role.findOne({ name: 'admin' });
    const customerRole = await Role.findOne({ name: 'customer' });

    await User.create([
      {
        name: 'Test Administrator',
        email: adminEmail,
        passwordHash: await bcrypt.hash(adminPassword, 10),
        role: adminRole._id
      },
      {
        name: 'Test Customer',
        email: customerEmail,
        passwordHash: await bcrypt.hash(customerPassword, 10),
        role: customerRole._id
      }
    ]);
  });

  test('returns 401 when an unauthenticated user requests their information', async () => {
    const response = await request(app).get('/api/users/me');

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });

  test('allows a customer to retrieve their own information without exposing private data', async () => {
    const agent = await loginAs(customerEmail, customerPassword);

    const response = await agent.get('/api/users/me');

    expect(response.status).toBe(200);
    expect(response.body.email).toBe(customerEmail);
    expect(response.body.name).toBe('Test Customer');
    expect(response.body.role.name).toBe('customer');
    expect(response.body).not.toHaveProperty('passwordHash');
  });

  test('allows an administrator to retrieve their own information without exposing private data', async () => {
    const agent = await loginAs(adminEmail, adminPassword);

    const response = await agent.get('/api/users/me');

    expect(response.status).toBe(200);
    expect(response.body.email).toBe(adminEmail);
    expect(response.body.role.name).toBe('admin');
    expect(response.body).not.toHaveProperty('passwordHash');
  });

  test('returns the users list to an administrator without exposing private data', async () => {
    const agent = await loginAs(adminEmail, adminPassword);

    const response = await agent.get('/api/users/all');

    expect(response.status).toBe(200);
    expect(response.body.data).toBeInstanceOf(Array);
    expect(response.body.data).toHaveLength(2);

    expect(response.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ email: adminEmail }),
        expect.objectContaining({ email: customerEmail })
      ])
    );

    response.body.data.forEach((user) => {
      expect(user).not.toHaveProperty('passwordHash');
    });
  });

  test('returns 403 when a customer requests the users list', async () => {
    const agent = await loginAs(customerEmail, customerPassword);

    const response = await agent.get('/api/users/all');

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });
});
