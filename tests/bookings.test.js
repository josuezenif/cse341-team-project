import { describe, expect, test } from 'vitest';
import request from 'supertest';
import path from 'node:path';
import bcrypt from 'bcrypt';
import swaggerJsdoc from 'swagger-jsdoc';
import app from '../app.js';
import { getDb } from '../src/db/connect.js';
import { migrateBookings } from '../src/db/initialize.js';
import { Role } from '../src/models/schemas/roles.js';
import { User } from '../src/models/schemas/users.js';

const createAdminAgent = async () => {
  const role = await Role.findOne({ name: 'admin' });
  await User.create({
    name: 'Admin',
    email: 'admin@example.com',
    passwordHash: await bcrypt.hash('admin-password', 4),
    role: role._id
  });
  const agent = request.agent(app);
  await agent.post('/login').type('form').send({
    email: 'admin@example.com',
    password: 'admin-password'
  });
  return agent;
};

const createReadAgent = async (roleName, email) => {
  const role = await Role.findOne({ name: roleName });
  expect(role).not.toBeNull();

  const password = 'read-test-password';
  await User.create({
    name: 'Read Test User',
    email,
    passwordHash: await bcrypt.hash(password, 4),
    role: role._id
  });

  const agent = request.agent(app);
  const loginResponse = await agent.post('/login').type('form').send({
    email,
    password
  });

  expect(loginResponse.status).toBe(302);
  expect(loginResponse.headers.location).toBe(
    roleName === 'admin' ? '/admin-dashboard' : '/dashboard'
  );
  return agent;
};

const insertReadBooking = async ({
  id,
  email,
  ticketClass = 'standard',
  createdAt = new Date('2026-01-01T12:00:00.000Z')
}) => {
  await getDb().collection('bookings').insertOne({
    id,
    passengers: [{
      firstName: 'Read',
      lastName: 'Test',
      email,
      phone: '+81 90-1234-5678'
    }],
    scheduleId: '1',
    tripId: 'alpine-panorama',
    ticketClass,
    selectedDay: 'monday',
    createdAt,
    updatedAt: createdAt
  });
};

describe('Bookings', () => {
  test('Swagger UI is available', async () => {
    const response = await request(app).get('/api-docs/');

    expect(response.status).toBe(200);
    expect(response.text).toContain('Swagger UI');

    const specification = swaggerJsdoc({
      definition: { openapi: '3.0.0', info: { title: 'Test API', version: '1.0.0' } },
      apis: [path.join(process.cwd(), 'src', 'routes', 'api-routes.js')]
    });
    expect(specification.paths['/api/bookings/{bookingId}']).toBeDefined();
    expect(specification.paths['/api/bookings/me'].get.responses['401']).toBeDefined();
    expect(specification.paths['/api/bookings'].get.responses['403']).toBeDefined();
  });

  test('bookings admin page starts in a client-side loading state', async () => {
    const agent = await createAdminAgent();
    const response = await agent.get('/bookings-admin');

    expect(response.status).toBe(200);
    expect(response.text).toContain('id="bookings-loading"');
    expect(response.text).toContain('id="booking-card-template"');
    expect(response.text).not.toContain('JR');
  });

  test('bookings page renders the styled admin listing', async () => {
    const agent = await createAdminAgent();
    const response = await agent.get('/bookings');

    expect(response.status).toBe(200);
    expect(response.text).toContain('href="/css/main.css"');
    expect(response.text).toContain('id="bookings-list"');
    expect(response.text).toContain('id="bookings-loading"');
  });

  test('new booking page selects a schedule before showing its booking form', async () => {
    const selectionResponse = await request(app).get('/bookings/new');

    expect(selectionResponse.status).toBe(200);
    expect(selectionResponse.text).toContain('name="scheduleId"');
    expect(selectionResponse.text).toContain('Choose a trip schedule');

    const formResponse = await request(app).get('/bookings/new?scheduleId=1');
    expect(formResponse.status).toBe(200);
    expect(formResponse.text).toContain('Complete your booking details');
    expect(formResponse.text).toContain('name="scheduleId" value="1"');
  });

  test('booking routes render the form and return 404 for an unknown booking', async () => {
    const formResponse = await request(app).get('/trips/booking/1');
    expect(formResponse.status).toBe(200);
    expect(formResponse.text).toContain('Complete your booking details');

    const missingResponse = await request(app).get('/trips/confirmation/unknown');
    expect(missingResponse.status).toBe(404);

    const missingPageResponse = await request(app).get('/bookings/unknown');
    expect(missingPageResponse.status).toBe(404);
  });

  describe('Booking API read endpoints', () => {
    test('GET /api/bookings returns an empty page when there are no bookings', async () => {
      const agent = await createReadAgent('admin', 'read-empty-admin@example.com');
      const response = await agent.get('/api/bookings');

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        data: [],
        pagination: {
          page: 1,
          limit: 10,
          totalItems: 0,
          totalPages: 0
        }
      });
    });

    test('GET /api/bookings returns booking data and pagination to an admin', async () => {
      await insertReadBooking({
        id: 'JRREADADMIN001',
        email: 'admin-list@example.com',
        ticketClass: 'standard',
        createdAt: new Date('2026-01-01T12:00:00.000Z')
      });
      await insertReadBooking({
        id: 'JRREADADMIN002',
        email: 'admin-list@example.com',
        ticketClass: 'premium',
        createdAt: new Date('2026-01-02T12:00:00.000Z')
      });
      const agent = await createReadAgent('admin', 'read-list-admin@example.com');

      const response = await agent.get('/api/bookings');

      expect(response.status).toBe(200);
      expect(response.body.pagination).toEqual({
        page: 1,
        limit: 10,
        totalItems: 2,
        totalPages: 1
      });
      expect(response.body.data.map(({ id }) => id)).toEqual([
        'JRREADADMIN002',
        'JRREADADMIN001'
      ]);
      expect(response.body.data[0]).toMatchObject({
        tripId: 'alpine-panorama',
        scheduleId: '1',
        ticketClass: 'premium',
        passengers: [{ firstName: 'Read', lastName: 'Test' }]
      });
      expect(response.body.data[0]).not.toHaveProperty('_id');
    });

    test('GET /api/bookings denies unauthenticated requests', async () => {
      const response = await request(app).get('/api/bookings');

      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe('UNAUTHENTICATED');
    });

    test('GET /api/bookings denies standard customers', async () => {
      const agent = await createReadAgent('customer', 'read-list-customer@example.com');

      const response = await agent.get('/api/bookings');

      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe('FORBIDDEN');
    });

    test('GET /api/bookings/:bookingId returns a booking and returns 404 for an unknown reference', async () => {
      await insertReadBooking({
        id: 'JRREADBYID001',
        email: 'by-id@example.com'
      });

      const response = await request(app).get('/api/bookings/JRREADBYID001');
      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        id: 'JRREADBYID001',
        tripId: 'alpine-panorama',
        scheduleId: '1',
        ticketClass: 'standard',
        passengers: [{ firstName: 'Read', lastName: 'Test', email: 'by-id@example.com' }]
      });
      expect(response.body).not.toHaveProperty('_id');

      const missingResponse = await request(app).get('/api/bookings/JRREADMISSING001');
      expect(missingResponse.status).toBe(404);
      expect(missingResponse.body.error.code).toBe('NOT_FOUND');
    });

    test('GET /api/bookings/me returns only bookings for the signed-in customer', async () => {
      await insertReadBooking({
        id: 'JRREADMINE001',
        email: 'read-owner@example.com'
      });
      await insertReadBooking({
        id: 'JRREADOTHER001',
        email: 'another-customer@example.com'
      });
      const agent = await createReadAgent('customer', 'read-owner@example.com');

      const response = await agent.get('/api/bookings/me');

      expect(response.status).toBe(200);
      expect(response.body).toHaveLength(1);
      expect(response.body[0]).toMatchObject({
        id: 'JRREADMINE001',
        tripId: 'alpine-panorama',
        scheduleId: '1',
        passengers: [{
          firstName: 'Read',
          lastName: 'Test',
          email: 'read-owner@example.com'
        }]
      });
      expect(response.body.map(({ id }) => id)).not.toContain('JRREADOTHER001');
    });

    test('GET /api/bookings/me denies unauthenticated requests', async () => {
      const response = await request(app).get('/api/bookings/me');

      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe('UNAUTHENTICATED');
    });
  });

  test('booking API creates and retrieves a booking by ID', async () => {
    const createResponse = await request(app)
      .post('/api/bookings')
      .send({
        scheduleId: '1',
        tripId: 'alpine-panorama',
        ticketClass: 'standard',
        selectedDay: 'monday',
        passengers: [{
          firstName: 'Alex',
          lastName: 'Smith',
          email: 'alex@example.com',
          phone: '+81 90-1234-5678'
        }]
      });

    expect(createResponse.status).toBe(201);
    expect(createResponse.headers.location).toBe(`/api/bookings/${createResponse.body.id}`);

    const getResponse = await request(app).get(createResponse.headers.location);
    expect(getResponse.status).toBe(200);
    expect(getResponse.body).toMatchObject({
      id: createResponse.body.id,
      tripId: 'alpine-panorama',
      passengers: [{ firstName: 'Alex', lastName: 'Smith' }]
    });

    const bookingPageResponse = await request(app).get(`/bookings/${createResponse.body.id}`);
    expect(bookingPageResponse.status).toBe(200);
    expect(bookingPageResponse.text).toContain(createResponse.body.id);

    const missingResponse = await request(app).get('/api/bookings/unknown');
    expect(missingResponse.status).toBe(404);
  });

  test('booking form submission stores passenger details and renders the booking', async () => {
    const agent = await createAdminAgent();
    const response = await request(app)
      .post('/trips/book')
      .type('form')
      .send({
        scheduleId: '1',
        tripId: 'alpine-panorama',
        ticketClass: 'standard',
        selectedDay: 'monday',
        'passengers[0][firstName]': 'Alex',
        'passengers[0][lastName]': 'Smith',
        'passengers[0][email]': 'alex@example.com',
        'passengers[0][phone]': '+81 90-1234-5678'
      });

    expect(response.status).toBe(302);
    expect(response.headers.location).toMatch(/^\/trips\/confirmation\/JR/);

    const bookingsResponse = await agent.get('/api/bookings');
    expect(bookingsResponse.status).toBe(200);
    expect(bookingsResponse.body).toHaveLength(1);
    expect(bookingsResponse.body[0]).toMatchObject({
      tripId: 'alpine-panorama',
      passengers: [{
        firstName: 'Alex',
        lastName: 'Smith',
        email: 'alex@example.com',
        phone: '+81 90-1234-5678'
      }]
    });
    expect(bookingsResponse.body[0]).not.toHaveProperty('_id');

    const confirmationResponse = await request(app).get(response.headers.location);
    expect(confirmationResponse.status).toBe(200);
    expect(confirmationResponse.text).toContain(bookingsResponse.body[0].id);
  });

  test('invalid bookings return an error and are not saved', async () => {
    const agent = await createAdminAgent();
    const response = await request(app)
      .post('/trips/book')
      .type('form')
      .send({
        scheduleId: '1',
        tripId: 'alpine-panorama',
        ticketClass: 'standard',
        selectedDay: 'monday'
      });

    expect(response.status).toBe(400);
    expect(response.text).toContain('booking details are invalid');

    const bookingsResponse = await agent.get('/api/bookings');
    expect(bookingsResponse.body).toEqual([]);
  });

  test('legacy booking documents migrate without being discarded', async () => {
    const db = getDb();
    const legacyCollection = db.collection('confirmations');
    await legacyCollection.insertOne({
      id: 'legacy-1',
      passengers: [{ firstName: 'Sam', lastName: 'Lee', email: 'sam@example.com', phone: '123' }]
    });

    await migrateBookings(db);

    expect(await db.collection('confirmations').countDocuments()).toBe(0);
    expect(await db.collection('bookings').findOne({ id: 'legacy-1' })).toMatchObject({
      id: 'legacy-1',
      passengers: [{ firstName: 'Sam', lastName: 'Lee' }]
    });
  });

  test('legacy ID conflicts abort migration and leave source data intact', async () => {
    const db = getDb();
    await db.collection('bookings').insertOne({ id: 'shared-id', passengers: [] });
    await db.collection('confirmations').insertOne({ id: 'shared-id', passengers: [] });

    await expect(migrateBookings(db)).rejects.toThrow('shared-id');
    expect(await db.collection('confirmations').countDocuments()).toBe(1);
  });
});
