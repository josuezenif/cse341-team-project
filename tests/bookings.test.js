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
import { getTicketClassesForDay } from '../src/models/ticket-classes.js';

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

const getValidBookingPayload = async (
  email,
  {
    update = false,
    selectedDay,
    excludeTicketClass,
    ticketClass
  } = {}
) => {
  const db = getDb();
  const trip = await db.collection('trips').findOne({ id: 'alpine-panorama' });
  const schedule = await db.collection('schedules').findOne({ id: 1 });
  expect(trip).not.toBeNull();
  expect(schedule).not.toBeNull();

  const day = selectedDay || schedule.daysOfWeek[0];
  const availableClasses = await getTicketClassesForDay(day);
  const selectedClass = ticketClass || availableClasses.find(
    (item) => item.available && item.class !== excludeTicketClass
  )?.class;
  expect(selectedClass).toBeDefined();

  const payload = {
    tripId: trip.id,
    scheduleId: String(schedule.id),
    ticketClass: selectedClass,
    selectedDay: day,
    passengers: [{
      firstName: 'Write',
      lastName: 'Test',
      email,
      phone: '+81 90-1234-5678'
    }]
  };

  if (!update) {
    return payload;
  }

  return {
    ticketClass: payload.ticketClass,
    selectedDay: payload.selectedDay,
    passengers: payload.passengers
  };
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

    test('GET /api/bookings paginates newest bookings without duplicates or skips', async () => {
      for (let index = 0; index < 5; index += 1) {
        await insertReadBooking({
          id: `JRPAGE${String(index + 1).padStart(3, '0')}`,
          email: `page-${index + 1}@example.com`,
          createdAt: new Date(Date.UTC(2026, 1, index + 1))
        });
      }
      const agent = await createReadAgent('admin', 'read-pagination-admin@example.com');
      const expectedPages = [
        ['JRPAGE005', 'JRPAGE004'],
        ['JRPAGE003', 'JRPAGE002'],
        ['JRPAGE001']
      ];
      const returnedReferences = [];

      for (let index = 0; index < expectedPages.length; index += 1) {
        const page = index + 1;
        const response = await agent.get('/api/bookings').query({ page, limit: 2 });

        expect(response.status).toBe(200);
        expect(response.body.pagination).toEqual({
          page,
          limit: 2,
          totalItems: 5,
          totalPages: 3
        });
        const references = response.body.data.map(({ id }) => id);
        expect(references).toEqual(expectedPages[index]);
        returnedReferences.push(...references);
      }

      expect(returnedReferences).toEqual([
        'JRPAGE005',
        'JRPAGE004',
        'JRPAGE003',
        'JRPAGE002',
        'JRPAGE001'
      ]);
      expect(new Set(returnedReferences).size).toBe(returnedReferences.length);
    });

    test('GET /api/bookings filters by ticket class and paginates matching bookings only', async () => {
      await insertReadBooking({
        id: 'JRCLASSSTANDARD001',
        email: 'class-standard@example.com',
        ticketClass: 'standard',
        createdAt: new Date('2026-02-01T12:00:00.000Z')
      });
      await insertReadBooking({
        id: 'JRCLASSPREMIUM001',
        email: 'class-premium-one@example.com',
        ticketClass: 'premium',
        createdAt: new Date('2026-02-02T12:00:00.000Z')
      });
      await insertReadBooking({
        id: 'JRCLASSFIRST001',
        email: 'class-first@example.com',
        ticketClass: 'first',
        createdAt: new Date('2026-02-03T12:00:00.000Z')
      });
      await insertReadBooking({
        id: 'JRCLASSPREMIUM002',
        email: 'class-premium-two@example.com',
        ticketClass: 'premium',
        createdAt: new Date('2026-02-04T12:00:00.000Z')
      });
      const agent = await createReadAgent('admin', 'read-ticket-class-admin@example.com');

      const firstPage = await agent.get('/api/bookings')
        .query({ ticketClass: 'premium', page: 1, limit: 1 });
      expect(firstPage.status).toBe(200);
      expect(firstPage.body.data.map(({ id }) => id)).toEqual(['JRCLASSPREMIUM002']);
      expect(firstPage.body.data.every(({ ticketClass }) => ticketClass === 'premium')).toBe(true);
      expect(firstPage.body.pagination).toEqual({
        page: 1,
        limit: 1,
        totalItems: 2,
        totalPages: 2
      });

      const secondPage = await agent.get('/api/bookings')
        .query({ ticketClass: 'premium', page: 2, limit: 1 });
      expect(secondPage.status).toBe(200);
      expect(secondPage.body.data.map(({ id }) => id)).toEqual(['JRCLASSPREMIUM001']);
      expect(secondPage.body.pagination).toEqual({
        page: 2,
        limit: 1,
        totalItems: 2,
        totalPages: 2
      });
    });

    test('GET /api/bookings applies inclusive UTC date bounds independently and with ticket class', async () => {
      await insertReadBooking({
        id: 'JRDATEBEFORE001',
        email: 'date-before@example.com',
        ticketClass: 'standard',
        createdAt: new Date('2026-04-08T23:59:59.999Z')
      });
      await insertReadBooking({
        id: 'JRDATESTART001',
        email: 'date-start@example.com',
        ticketClass: 'standard',
        createdAt: new Date('2026-04-09T00:00:00.000Z')
      });
      await insertReadBooking({
        id: 'JRDATEPREMIUM001',
        email: 'date-premium@example.com',
        ticketClass: 'premium',
        createdAt: new Date('2026-04-09T12:00:00.000Z')
      });
      await insertReadBooking({
        id: 'JRDATEEND001',
        email: 'date-end@example.com',
        ticketClass: 'standard',
        createdAt: new Date('2026-04-09T23:59:59.999Z')
      });
      await insertReadBooking({
        id: 'JRDATEAFTER001',
        email: 'date-after@example.com',
        ticketClass: 'premium',
        createdAt: new Date('2026-04-10T00:00:00.000Z')
      });
      const agent = await createReadAgent('admin', 'read-booking-dates-admin@example.com');

      const startBound = await agent.get('/api/bookings').query({ startDate: '2026-04-09' });
      expect(startBound.status).toBe(200);
      expect(startBound.body.data.map(({ id }) => id)).toEqual([
        'JRDATEAFTER001',
        'JRDATEEND001',
        'JRDATEPREMIUM001',
        'JRDATESTART001'
      ]);
      expect(startBound.body.pagination).toEqual({
        page: 1,
        limit: 10,
        totalItems: 4,
        totalPages: 1
      });

      const endBound = await agent.get('/api/bookings').query({ endDate: '2026-04-09' });
      expect(endBound.status).toBe(200);
      expect(endBound.body.data.map(({ id }) => id)).toEqual([
        'JRDATEEND001',
        'JRDATEPREMIUM001',
        'JRDATESTART001',
        'JRDATEBEFORE001'
      ]);
      expect(endBound.body.pagination.totalItems).toBe(4);

      const combinedFilter = await agent.get('/api/bookings').query({
        ticketClass: 'standard',
        startDate: '2026-04-09',
        endDate: '2026-04-09'
      });
      expect(combinedFilter.status).toBe(200);
      expect(combinedFilter.body.data.map(({ id }) => id)).toEqual([
        'JRDATEEND001',
        'JRDATESTART001'
      ]);
      expect(combinedFilter.body.data.every(({ ticketClass }) => ticketClass === 'standard'))
        .toBe(true);
      expect(combinedFilter.body.pagination).toEqual({
        page: 1,
        limit: 10,
        totalItems: 2,
        totalPages: 1
      });
    });

    test('GET /api/bookings returns empty data and correct pagination for empty result pages', async () => {
      await insertReadBooking({
        id: 'JROUTRANGE001',
        email: 'out-of-range-one@example.com',
        createdAt: new Date('2026-05-01T12:00:00.000Z')
      });
      await insertReadBooking({
        id: 'JROUTRANGE002',
        email: 'out-of-range-two@example.com',
        ticketClass: 'premium',
        createdAt: new Date('2026-05-02T12:00:00.000Z')
      });
      const agent = await createReadAgent('admin', 'read-empty-page-admin@example.com');

      const outOfRangePage = await agent.get('/api/bookings').query({ page: 3, limit: 1 });
      expect(outOfRangePage.status).toBe(200);
      expect(outOfRangePage.body.data).toEqual([]);
      expect(outOfRangePage.body.pagination).toEqual({
        page: 3,
        limit: 1,
        totalItems: 2,
        totalPages: 2
      });

      const noMatches = await agent.get('/api/bookings')
        .query({ ticketClass: 'first', startDate: '2026-05-01', endDate: '2026-05-02' });
      expect(noMatches.status).toBe(200);
      expect(noMatches.body.data).toEqual([]);
      expect(noMatches.body.pagination).toEqual({
        page: 1,
        limit: 10,
        totalItems: 0,
        totalPages: 0
      });
    });

    test.each([
      {
        name: 'invalid page',
        query: 'page=0',
        message: 'page must be a whole number of 1 or more.'
      },
      {
        name: 'invalid limit',
        query: 'limit=51',
        message: 'limit must be a whole number between 1 and 50.'
      },
      {
        name: 'unsupported ticket class',
        query: 'ticketClass=luxury',
        message: 'ticketClass must be one of: standard, premium, first.'
      },
      {
        name: 'invalid calendar date',
        query: 'startDate=2026-02-30',
        message: 'startDate and endDate must be valid dates in YYYY-MM-DD format.'
      },
      {
        name: 'reversed date range',
        query: 'startDate=2026-05-02&endDate=2026-05-01',
        message: 'startDate must not be later than endDate.'
      },
      {
        name: 'repeated page parameter',
        query: 'page=1&page=2',
        message: 'page must be a whole number of 1 or more.'
      },
      {
        name: 'repeated ticket-class parameter',
        query: 'ticketClass=standard&ticketClass=premium',
        message: 'ticketClass must be one of: standard, premium, first.'
      },
      {
        name: 'nested ticket-class parameter',
        query: 'ticketClass%5B%24ne%5D=standard',
        message: 'ticketClass must be one of: standard, premium, first.'
      },
      {
        name: 'nested date parameter',
        query: 'startDate%5Bvalue%5D=2026-05-01',
        message: 'startDate and endDate must be valid dates in YYYY-MM-DD format.'
      }
    ])('GET /api/bookings rejects $name', async ({ name, query, message }) => {
      const emailSuffix = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const agent = await createReadAgent('admin', `read-invalid-${emailSuffix}@example.com`);

      const response = await agent.get(`/api/bookings?${query}`);

      expect(response.status).toBe(400);
      expect(response.body.error).toEqual({
        code: 'VALIDATION_ERROR',
        message
      });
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

  describe('Booking API write endpoints', () => {
    test('POST /api/bookings creates an unauthenticated booking and persists normalized fields', async () => {
      const payload = await getValidBookingPayload('  WRITE.API@Example.COM  ');
      payload._id = '64b000000000000000000001';
      payload.id = 'CLIENT-SUPPLIED-ID';
      payload.__v = 99;
      payload.createdAt = '2000-01-01T00:00:00.000Z';
      payload.unexpectedField = 'ignored';

      const response = await request(app).post('/api/bookings').send(payload);

      expect(response.status).toBe(201);
      expect(response.headers.location).toBe(`/api/bookings/${response.body.id}`);
      expect(response.body.id).toEqual(expect.any(String));
      expect(response.body.id).not.toBe('CLIENT-SUPPLIED-ID');
      expect(response.body).toMatchObject({
        tripId: payload.tripId,
        scheduleId: payload.scheduleId,
        ticketClass: payload.ticketClass,
        selectedDay: payload.selectedDay,
        passengers: [{
          firstName: 'Write',
          lastName: 'Test',
          email: 'write.api@example.com',
          phone: '+81 90-1234-5678'
        }]
      });
      expect(response.body).not.toHaveProperty('_id');
      expect(response.body).not.toHaveProperty('__v');
      expect(response.body).not.toHaveProperty('unexpectedField');

      const storedBooking = await getDb()
        .collection('bookings')
        .findOne({ id: response.body.id });
      expect(storedBooking).toMatchObject({
        id: response.body.id,
        tripId: payload.tripId,
        scheduleId: payload.scheduleId,
        ticketClass: payload.ticketClass,
        selectedDay: payload.selectedDay,
        passengers: [{
          firstName: 'Write',
          lastName: 'Test',
          email: 'write.api@example.com',
          phone: '+81 90-1234-5678'
        }]
      });
      expect(storedBooking._id.toString()).not.toBe(payload._id);
      expect(storedBooking.id).not.toBe(payload.id);
      expect(storedBooking).not.toHaveProperty('__v');
      expect(storedBooking).not.toHaveProperty('unexpectedField');
      expect(await getDb().collection('bookings').countDocuments()).toBe(1);
    });

    const invalidBookingPayloads = [
      {
        name: 'a missing tripId',
        mutate: (payload) => { delete payload.tripId; },
        message: 'tripId is required.'
      },
      {
        name: 'a missing scheduleId',
        mutate: (payload) => { delete payload.scheduleId; },
        message: 'scheduleId is required.'
      },
      {
        name: 'a missing ticketClass',
        mutate: (payload) => { delete payload.ticketClass; },
        message: 'ticketClass is required.'
      },
      {
        name: 'a missing selectedDay',
        mutate: (payload) => { delete payload.selectedDay; },
        message: 'selectedDay is required.'
      },
      {
        name: 'a missing passenger list',
        mutate: (payload) => { delete payload.passengers; },
        message: 'passengers must be a non-empty array.'
      },
      {
        name: 'an empty passenger list',
        mutate: (payload) => { payload.passengers = []; },
        message: 'passengers must be a non-empty array.'
      },
      {
        name: 'a passenger without firstName',
        mutate: (payload) => { delete payload.passengers[0].firstName; },
        message: 'passengers[0].firstName is required.'
      },
      {
        name: 'a passenger without lastName',
        mutate: (payload) => { delete payload.passengers[0].lastName; },
        message: 'passengers[0].lastName is required.'
      },
      {
        name: 'a passenger without email',
        mutate: (payload) => { delete payload.passengers[0].email; },
        message: 'passengers[0].email is required.'
      },
      {
        name: 'a passenger without phone',
        mutate: (payload) => { delete payload.passengers[0].phone; },
        message: 'passengers[0].phone is required.'
      },
      {
        name: 'an operator-style tripId',
        mutate: (payload) => { payload.tripId = { $ne: '' }; },
        message: 'tripId must be a string.'
      },
      {
        name: 'an operator-style ticketClass',
        mutate: (payload) => { payload.ticketClass = { $ne: 'standard' }; },
        message: 'ticketClass must be a string.'
      },
      {
        name: 'an operator-style passenger email',
        mutate: (payload) => { payload.passengers[0].email = { $ne: '' }; },
        message: 'passengers[0].email must be a string.'
      },
      {
        name: 'a malformed passenger email',
        mutate: (payload) => { payload.passengers[0].email = 'invalid-email'; },
        message: 'passengers[0].email must be a valid email address.'
      },
      {
        name: 'an unsupported ticket class',
        mutate: (payload) => { payload.ticketClass = 'luxury'; },
        message: 'ticketClass must be one of: standard, premium, first.'
      },
      {
        name: 'an unknown trip',
        mutate: (payload) => { payload.tripId = 'unknown-trip'; },
        message: 'tripId does not match an existing trip.'
      },
      {
        name: 'an unknown schedule',
        mutate: (payload) => { payload.scheduleId = '999999'; },
        message: 'scheduleId does not belong to tripId.'
      },
      {
        name: 'a schedule belonging to another trip',
        mutate: (payload) => { payload.scheduleId = '3'; },
        message: 'scheduleId does not belong to tripId.'
      },
      {
        name: 'a day not offered by the schedule',
        mutate: (payload) => { payload.selectedDay = 'not-a-scheduled-day'; },
        message: 'selectedDay is not available for scheduleId.'
      },
      {
        name: 'a ticket class unavailable on the selected day',
        mutate: async (payload) => {
          const schedule = await getDb().collection('schedules').findOne({ id: 1 });
          const dayAvailability = await Promise.all(schedule.daysOfWeek.map(async (day) => ({
            day,
            classes: await getTicketClassesForDay(day)
          })));
          const unavailableDay = dayAvailability.find(({ classes }) => (
            !classes.find((item) => item.class === 'first')?.available
          ))?.day;
          expect(unavailableDay).toBeDefined();
          payload.selectedDay = unavailableDay;
          payload.ticketClass = 'first';
        },
        message: 'ticketClass is not available on selectedDay.'
      }
    ];

    test.each(invalidBookingPayloads)(
      'POST /api/bookings rejects $name without saving a booking',
      async ({ name, mutate, message }) => {
        const emailSuffix = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        const payload = await getValidBookingPayload(`invalid-${emailSuffix}@example.com`);
        await mutate(payload);
        const bookingCountBefore = await getDb().collection('bookings').countDocuments();

        const response = await request(app).post('/api/bookings').send(payload);

        expect(response.status).toBe(400);
        expect(response.body.error).toEqual({
          code: 'VALIDATION_ERROR',
          message
        });
        expect(await getDb().collection('bookings').countDocuments())
          .toBe(bookingCountBefore);
      }
    );

    test('PUT /api/bookings/:bookingId lets the owner update a booking and preserves other data', async () => {
      const ownerEmail = 'write-owner@example.com';
      const bookingId = 'JRWRITEOWNER001';
      const otherBookingId = 'JRWRITEOTHER001';
      await insertReadBooking({
        id: bookingId,
        email: ` ${ownerEmail.toUpperCase()} `
      });
      await insertReadBooking({
        id: otherBookingId,
        email: 'another-write-customer@example.com',
        ticketClass: 'premium'
      });
      const originalBooking = await getDb().collection('bookings').findOne({ id: bookingId });
      const otherBooking = await getDb().collection('bookings').findOne({ id: otherBookingId });
      const schedule = await getDb().collection('schedules').findOne({ id: 1 });
      const updatedDay = schedule.daysOfWeek[schedule.daysOfWeek.length - 1];
      const payload = await getValidBookingPayload(ownerEmail, {
        update: true,
        selectedDay: updatedDay,
        excludeTicketClass: originalBooking.ticketClass
      });
      payload.passengers[0].firstName = 'Updated';
      payload.passengers[0].lastName = 'Owner';

      const agent = await createReadAgent('customer', ownerEmail);
      const response = await agent.put(`/api/bookings/${bookingId}`).send(payload);

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        id: bookingId,
        tripId: originalBooking.tripId,
        scheduleId: originalBooking.scheduleId,
        ticketClass: payload.ticketClass,
        selectedDay: updatedDay,
        passengers: payload.passengers
      });
      expect(response.body).not.toHaveProperty('_id');

      const updatedBooking = await getDb().collection('bookings').findOne({ id: bookingId });
      expect(updatedBooking).toMatchObject({
        id: bookingId,
        tripId: originalBooking.tripId,
        scheduleId: originalBooking.scheduleId,
        ticketClass: payload.ticketClass,
        selectedDay: updatedDay,
        passengers: payload.passengers,
        createdAt: originalBooking.createdAt
      });
      expect(updatedBooking._id).toEqual(originalBooking._id);
      expect(await getDb().collection('bookings').findOne({ id: otherBookingId }))
        .toEqual(otherBooking);
    });

    test('PUT /api/bookings/:bookingId lets an admin update a booking they do not own', async () => {
      const bookingId = 'JRWRITEADMIN001';
      await insertReadBooking({
        id: bookingId,
        email: 'different-customer@example.com'
      });
      const payload = await getValidBookingPayload('write-admin@example.com', {
        update: true
      });
      const agent = await createReadAgent('admin', 'write-admin@example.com');

      const response = await agent.put(`/api/bookings/${bookingId}`).send(payload);

      expect(response.status).toBe(200);
      expect(response.body.id).toBe(bookingId);
      const storedBooking = await getDb().collection('bookings').findOne({ id: bookingId });
      expect(storedBooking).toMatchObject({
        id: bookingId,
        ticketClass: payload.ticketClass,
        selectedDay: payload.selectedDay,
        passengers: payload.passengers
      });
    });

    test('PUT /api/bookings/:bookingId requires authentication before validating the body', async () => {
      const bookingId = 'JRWRITEUNAUTH001';
      await insertReadBooking({ id: bookingId, email: 'owner@example.com' });
      const originalBooking = await getDb().collection('bookings').findOne({ id: bookingId });

      const response = await request(app).put(`/api/bookings/${bookingId}`).send({});

      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe('UNAUTHENTICATED');
      expect(await getDb().collection('bookings').findOne({ id: bookingId }))
        .toEqual(originalBooking);
    });

    test('PUT /api/bookings/:bookingId checks ownership before validating the body', async () => {
      const bookingId = 'JRWRITENONOWNER001';
      await insertReadBooking({ id: bookingId, email: 'booking-owner@example.com' });
      const originalBooking = await getDb().collection('bookings').findOne({ id: bookingId });
      const agent = await createReadAgent('customer', 'not-the-owner@example.com');

      const response = await agent.put(`/api/bookings/${bookingId}`).send({});

      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe('FORBIDDEN');
      expect(await getDb().collection('bookings').findOne({ id: bookingId }))
        .toEqual(originalBooking);
    });

    test('PUT /api/bookings/:bookingId returns 404 for an unknown booking', async () => {
      const agent = await createReadAgent('customer', 'write-missing@example.com');
      const payload = await getValidBookingPayload('write-missing@example.com', { update: true });

      const response = await agent.put('/api/bookings/JRWRITEMISSING001').send(payload);

      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe('NOT_FOUND');
    });

    const invalidUpdatePayloads = [
      {
        name: 'an immutable tripId field',
        mutate: (payload) => { payload.tripId = 'alpine-panorama'; },
        message: 'tripId is not allowed.'
      },
      {
        name: 'a missing ticketClass',
        mutate: (payload) => { delete payload.ticketClass; },
        message: 'ticketClass is required.'
      },
      {
        name: 'an invalid passenger email',
        mutate: (payload) => { payload.passengers[0].email = 'invalid-email'; },
        message: 'passengers[0].email must be a valid email address.'
      }
    ];

    test.each(invalidUpdatePayloads)(
      'PUT /api/bookings/:bookingId rejects $name without changing the booking',
      async ({ name, mutate, message }) => {
        const referenceSuffix = name.toUpperCase().replace(/[^A-Z0-9]+/g, '');
        const ownerEmail = `write-invalid-${referenceSuffix.toLowerCase()}@example.com`;
        const bookingId = `JRWRITEINVALID${referenceSuffix}`;
        await insertReadBooking({ id: bookingId, email: ownerEmail });
        const originalBooking = await getDb().collection('bookings').findOne({ id: bookingId });
        const payload = await getValidBookingPayload(ownerEmail, { update: true });
        await mutate(payload);
        const agent = await createReadAgent('customer', ownerEmail);

        const response = await agent.put(`/api/bookings/${bookingId}`).send(payload);

        expect(response.status).toBe(400);
        expect(response.body.error).toEqual({
          code: 'VALIDATION_ERROR',
          message
        });
        expect(await getDb().collection('bookings').findOne({ id: bookingId }))
          .toEqual(originalBooking);
      }
    );

    test('DELETE /api/bookings/:bookingId lets the owner delete and returns 404 on repeat', async () => {
      const ownerEmail = 'write-delete-owner@example.com';
      const bookingId = 'JRWRITEDELETE001';
      const otherBookingId = 'JRWRITEDELETEOTHER001';
      await insertReadBooking({ id: bookingId, email: ownerEmail });
      await insertReadBooking({
        id: otherBookingId,
        email: 'another-delete-customer@example.com'
      });
      const agent = await createReadAgent('customer', ownerEmail);

      const response = await agent.delete(`/api/bookings/${bookingId}`);

      expect(response.status).toBe(204);
      expect(response.text).toBe('');
      expect(await getDb().collection('bookings').findOne({ id: bookingId })).toBeNull();
      expect(await getDb().collection('bookings').findOne({ id: otherBookingId }))
        .not.toBeNull();

      const repeatedResponse = await agent.delete(`/api/bookings/${bookingId}`);
      expect(repeatedResponse.status).toBe(404);
      expect(repeatedResponse.body.error.code).toBe('NOT_FOUND');
    });

    test('DELETE /api/bookings/:bookingId lets an admin delete a booking they do not own', async () => {
      const bookingId = 'JRWRITEADMINDELETE001';
      await insertReadBooking({ id: bookingId, email: 'different-delete-owner@example.com' });
      const agent = await createReadAgent('admin', 'write-admin-delete@example.com');

      const response = await agent.delete(`/api/bookings/${bookingId}`);

      expect(response.status).toBe(204);
      expect(await getDb().collection('bookings').findOne({ id: bookingId })).toBeNull();
    });

    test('DELETE /api/bookings/:bookingId requires authentication', async () => {
      const bookingId = 'JRWRITEDELETEUNAUTH001';
      await insertReadBooking({ id: bookingId, email: 'delete-owner@example.com' });
      const originalBooking = await getDb().collection('bookings').findOne({ id: bookingId });

      const response = await request(app).delete(`/api/bookings/${bookingId}`);

      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe('UNAUTHENTICATED');
      expect(await getDb().collection('bookings').findOne({ id: bookingId }))
        .toEqual(originalBooking);
    });

    test('DELETE /api/bookings/:bookingId denies a non-owner customer', async () => {
      const bookingId = 'JRWRITEDELETENONOWNER001';
      await insertReadBooking({ id: bookingId, email: 'delete-booking-owner@example.com' });
      const originalBooking = await getDb().collection('bookings').findOne({ id: bookingId });
      const agent = await createReadAgent('customer', 'not-delete-owner@example.com');

      const response = await agent.delete(`/api/bookings/${bookingId}`);

      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe('FORBIDDEN');
      expect(await getDb().collection('bookings').findOne({ id: bookingId }))
        .toEqual(originalBooking);
    });

    test('DELETE /api/bookings/:bookingId returns 404 for an unknown booking', async () => {
      const agent = await createReadAgent('customer', 'write-delete-missing@example.com');

      const response = await agent.delete('/api/bookings/JRWRITEDELETEMISSING001');

      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe('NOT_FOUND');
    });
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
    expect(bookingsResponse.body.data).toHaveLength(1);
    expect(bookingsResponse.body.data[0]).toMatchObject({
      tripId: 'alpine-panorama',
      passengers: [{
        firstName: 'Alex',
        lastName: 'Smith',
        email: 'alex@example.com',
        phone: '+81 90-1234-5678'
      }]
    });
    expect(bookingsResponse.body.data[0]).not.toHaveProperty('_id');

    const confirmationResponse = await request(app).get(response.headers.location);
    expect(confirmationResponse.status).toBe(200);
    expect(confirmationResponse.text).toContain(bookingsResponse.body.data[0].id);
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
    expect(bookingsResponse.body).toEqual({
      data: [],
      pagination: {
        page: 1,
        limit: 10,
        totalItems: 0,
        totalPages: 0
      }
    });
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
