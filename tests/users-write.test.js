
import { beforeEach, describe, expect, test } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import app from '../app.js';
import { User } from '../src/models/schemas/users.js';
import { Role } from '../src/models/schemas/roles.js';

const adminEmail = 'admin@example.com';
const adminPassword = 'AdminPass1';
const customerEmail = 'customer@example.com';
const customerPassword = 'CustomerPass1';

let adminUser;
let customerUser;

const loginAs = async (email, password) => {
  const agent = request.agent(app);

  const response = await agent
    .post('/login')
    .type('form')
    .send({ email, password });

  expect(response.status).toBe(302);

  return agent;
};

describe('Users API Write', () => {
  beforeEach(async () => {
    const adminRole = await Role.findOne({ name: 'admin' });
    const customerRole = await Role.findOne({ name: 'customer' });

    adminUser = await User.create({
      name: 'Test Administrator',
      email: adminEmail,
      passwordHash: await bcrypt.hash(adminPassword, 12),
      role: adminRole._id
    });

    customerUser = await User.create({
      name: 'Test Customer',
      email: customerEmail,
      passwordHash: await bcrypt.hash(customerPassword, 12),
      role: customerRole._id
    });
  });

  describe('PUT /api/users/edit/:id', () => {
    test('returns 401 when an unauthenticated user tries to update an account', async () => {
      const response = await request(app)
        .put(`/api/users/edit/${customerUser._id}`)
        .send({ name: 'Updated Customer' });

      expect(response.status).toBe(401);
    });

    test('allows a customer to update their own name', async () => {
      const agent = await loginAs(customerEmail, customerPassword);

      const response = await agent
        .put(`/api/users/edit/${customerUser._id}`)
        .send({ name: 'Updated Customer' });

      expect(response.status).toBe(200);
      expect(response.body.user.name).toBe('Updated Customer');

      const updatedUser = await User.findById(customerUser._id);
      expect(updatedUser.name).toBe('Updated Customer');
    });

    test('allows an admin to update another user', async () => {
      const agent = await loginAs(adminEmail, adminPassword);

      const response = await agent
        .put(`/api/users/edit/${customerUser._id}`)
        .send({ name: 'Admin Updated Customer' });

      expect(response.status).toBe(200);
      expect(response.body.user.name).toBe('Admin Updated Customer');

      const updatedUser = await User.findById(customerUser._id);
      expect(updatedUser.name).toBe('Admin Updated Customer');
    });

    test('does not allow a customer to promote themselves to admin', async () => {
      const agent = await loginAs(customerEmail, customerPassword);

      const response = await agent
        .put(`/api/users/edit/${customerUser._id}`)
        .send({ role: 'admin' });

      expect(response.status).toBe(403);

      const unchangedUser = await User.findById(customerUser._id)
        .populate('role');

      expect(unchangedUser.role.name).toBe('customer');
    });
  });

  describe('DELETE /api/users/delete/:id', () => {
    test('returns 401 when an unauthenticated user tries to delete an account', async () => {
      const response = await request(app)
        .delete(`/api/users/delete/${customerUser._id}`);

      expect(response.status).toBe(401);
    });

    test('allows a customer to delete their own account', async () => {
      const agent = await loginAs(customerEmail, customerPassword);

      const response = await agent
        .delete(`/api/users/delete/${customerUser._id}`);

      expect(response.status).toBe(204);

      const deletedUser = await User.findById(customerUser._id);
      expect(deletedUser).toBeNull();
    });

    test('allows an admin to delete another user', async () => {
      const agent = await loginAs(adminEmail, adminPassword);

      const response = await agent
        .delete(`/api/users/delete/${customerUser._id}`);

      expect(response.status).toBe(204);

      const deletedUser = await User.findById(customerUser._id);
      expect(deletedUser).toBeNull();
    });
  });
});
