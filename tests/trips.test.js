import 'dotenv/config';
import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import Trips from '../src/models/schemas/trips.js';

describe('GET /api/trips', () => {
    test('returns all trips from db', async () => {
        const response = await request(app).get('/api/trips');

        expect(response.status).toBe(200);
        expect(response.body.data).toBeInstanceOf(Array);
        expect(response.headers['content-type']).toContain('application/json');
        expect(response.body.pagination).toEqual(expect.objectContaining({
            currentPage: 1,
            limit: 10
        }));
    });

    test('GET /api/trips/:id returns one trip given id', async () => {
        const response = await request(app).get('/api/trips/alpine-panorama');

        expect(response.status).toBe(200);
        expect(response.body).toEqual(expect.objectContaining({
            id: 'alpine-panorama'
        }));
    });

    test('Returns 404 not found trip', async () => {
        const response = await request(app).get('/api/trips/alpine-panarama'); // id is not valid

        expect(response.status).toBe(404); // not found given id
        expect(response.body).toEqual(
            {
                message: 'Trip not found given id!'
            }
        );
    });
});

describe('POST /api/trips', () => {
    test('Creates a new trip and returns 201', async () => {
        const trip = Trips.findOne({ id: 'alpine-panorama' });

        const response = (await request(app).post('/api/trips')).send({
            trip: [{
                tripId: trip._id.toString()
            }]
        });
    });
});