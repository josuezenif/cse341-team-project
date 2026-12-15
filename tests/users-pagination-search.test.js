
import { beforeEach, describe, expect, test } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import app from '../app.js';
import { User } from '../src/models/schemas/users.js';
import { Role } from '../src/models/schemas/roles.js';

const adminEmail = 'admin@example.com';
const adminPassword = 'AdminPass1';

async function loginAs(email, password) {
  const agent = request.agent(app);

  const response = await agent
    .post('/login')
    .type('form')
    .send({ email, password });

  expect(response.status).toBe(302);

  return agent;
}

describe('Users API Pagination and Search', () => {
  let adminAgent;

  beforeEach(async () => {
    const adminRole = await Role.findOne({ name: 'admin' });
    const customerRole = await Role.findOne({ name: 'customer' });

    const passwordHash = await bcrypt.hash(adminPassword, 10);

    await User.create([
      {
        name: 'Test Administrator',
        email: adminEmail,
        passwordHash,
        role: adminRole._id
      },
      {
        name: 'Alice Johnson',
        email: 'alice@example.com',
        passwordHash,
        role: customerRole._id
      },
      {
        name: 'Bob Smith',
        email: 'bob@example.com',
        passwordHash,
        role: customerRole._id
      },
      {
        name: 'Charlie Brown',
        email: 'charlie@example.com',
        passwordHash,
        role: customerRole._id
      },
      {
        name: 'Diana Prince',
        email: 'diana@example.com',
        passwordHash,
        role: customerRole._id
      },
      {
        name: 'Ethan Hunt',
        email: 'ethan@example.com',
        passwordHash,
        role: customerRole._id
      }
    ]);

    adminAgent = await loginAs(adminEmail, adminPassword);
  });

  describe('Pagination', () => {
    test('returns default pagination values when no parameters are provided', async () => {
      const response = await adminAgent.get('/api/users/all');

      expect(response.status).toBe(200);
      expect(response.body.data).toHaveLength(6);

      expect(response.body.pagination).toMatchObject({
        page: 1,
        limit: 10,
        totalItems: 6,
        totalPages: 1,
        hasNextPage: false,
        hasPreviousPage: false
      });
    });

    test('returns the requested page and limit', async () => {
      const response = await adminAgent
        .get('/api/users/all')
        .query({ page: 2, limit: 2 });

      expect(response.status).toBe(200);
      expect(response.body.data).toHaveLength(2);

      expect(response.body.pagination).toMatchObject({
        page: 2,
        limit: 2,
        totalItems: 6,
        totalPages: 3,
        hasNextPage: true,
        hasPreviousPage: true
      });
    });

    test('returns the correct metadata on the last page', async () => {
      const response = await adminAgent
        .get('/api/users/all')
        .query({ page: 3, limit: 2 });

      expect(response.status).toBe(200);
      expect(response.body.data).toHaveLength(2);

      expect(response.body.pagination).toMatchObject({
        page: 3,
        limit: 2,
        totalItems: 6,
        totalPages: 3,
        hasNextPage: false,
        hasPreviousPage: true
      });
    });

    test.each(['0', '-1', 'abc'])(
      'rejects invalid page value: %s',
      async (page) => {
        const response = await adminAgent
          .get('/api/users/all')
          .query({ page });

        expect(response.status).toBe(400);
        expect(response.body.errors[0].field).toBe('pagination');
      }
    );

    test.each(['0', '-1', 'abc'])(
      'rejects invalid limit value: %s',
      async (limit) => {
        const response = await adminAgent
          .get('/api/users/all')
          .query({ limit });

        expect(response.status).toBe(400);
        expect(response.body.errors[0].field).toBe('pagination');
      }
    );

    test('rejects limits greater than 20', async () => {
      const response = await adminAgent
        .get('/api/users/all')
        .query({ limit: 21 });

      expect(response.status).toBe(400);
      expect(response.body.errors[0].field).toBe('pagination');
    });

    test('rejects page numbers beyond the available pages', async () => {
      const response = await adminAgent
        .get('/api/users/all')
        .query({ page: 4, limit: 2 });

      expect(response.status).toBe(400);
      expect(response.body.errors[0].field).toBe('pagination');
    });
  });

  describe('Search', () => {
    test('searches users by name', async () => {
      const response = await adminAgent
        .get('/api/users/all')
        .query({ q: 'Alice' });

      expect(response.status).toBe(200);
      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0].name).toBe('Alice Johnson');
    });

    test('searches users by email', async () => {
      const response = await adminAgent
        .get('/api/users/all')
        .query({ q: 'alice@example.com' });

      expect(response.status).toBe(200);
      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0].email).toBe('alice@example.com');
    });

    test('performs case-insensitive searches', async () => {
      const response = await adminAgent
        .get('/api/users/all')
        .query({ q: 'aLiCe' });

      expect(response.status).toBe(200);
      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0].name).toBe('Alice Johnson');
    });

    test('rejects search queries longer than 50 characters', async () => {
      const response = await adminAgent
        .get('/api/users/all')
        .query({ q: 'a'.repeat(51) });

      expect(response.status).toBe(400);
      expect(response.body.errors[0].field).toBe('q');
    });
  });

  describe('Role Filtering', () => {
    test('filters users by administrator role', async () => {
      const response = await adminAgent
        .get('/api/users/all')
        .query({ role: 'admin' });

      expect(response.status).toBe(200);
      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0].role.name).toBe('admin');
    });

    test('filters users by customer role', async () => {
      const response = await adminAgent
        .get('/api/users/all')
        .query({ role: 'customer' });

      expect(response.status).toBe(200);
      expect(response.body.data).toHaveLength(5);

      response.body.data.forEach((user) => {
        expect(user.role.name).toBe('customer');
      });
    });

    test('rejects unsupported role filters', async () => {
      const response = await adminAgent
        .get('/api/users/all')
        .query({ role: 'manager' });

      expect(response.status).toBe(400);
      expect(response.body.errors[0].field).toBe('role');
    });
  });

  describe('Sorting', () => {
    test('sorts users by name in ascending order', async () => {
      const response = await adminAgent
        .get('/api/users/all')
        .query({ sort: 'name', order: 'asc' });

      expect(response.status).toBe(200);

      const names = response.body.data.map((user) => user.name);

      expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    });

    test('sorts users by name in descending order', async () => {
      const response = await adminAgent
        .get('/api/users/all')
        .query({ sort: 'name', order: 'desc' });

      expect(response.status).toBe(200);

      const names = response.body.data.map((user) => user.name);

      expect(names).toEqual(
        [...names].sort((a, b) => b.localeCompare(a))
      );
    });

    test('sorts users by email in ascending order', async () => {
      const response = await adminAgent
        .get('/api/users/all')
        .query({ sort: 'email', order: 'asc' });

      expect(response.status).toBe(200);

      const emails = response.body.data.map((user) => user.email);

      expect(emails).toEqual(
        [...emails].sort((a, b) => a.localeCompare(b))
      );
    });

    test('sorts users by email in descending order', async () => {
      const response = await adminAgent
        .get('/api/users/all')
        .query({ sort: 'email', order: 'desc' });

      expect(response.status).toBe(200);

      const emails = response.body.data.map((user) => user.email);

      expect(emails).toEqual(
        [...emails].sort((a, b) => b.localeCompare(a))
      );
    });

    test('rejects unsupported sorting fields', async () => {
      const response = await adminAgent
        .get('/api/users/all')
        .query({ sort: 'passwordHash' });

      expect(response.status).toBe(400);
      expect(response.body.errors[0].field).toBe('sort');
    });
  });
});
