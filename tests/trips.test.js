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

describe('PUT /api/trips', () => {
    test('Edits an existing trip and returns 200', async () => {
        const trip = await Trips.findOne({ id: 'alpine-panorama' });

        expect(trip).not.toBeNull();

        const response = await request(app).put(`/api/trips/${trip.id}`).send({
            // id: trip.id,
            name: 'test trip japan',
            description: 'test japan in central region',
            region: 'central',
            startStation: "nagoya",
            endStation: "toyama",
            duration: "4.5 hours",
            distance: 200,
            highlights: [
                "Mount Tateyama views",
                "Hida River gorge",
                "Traditional alpine villages"
            ],
            bestSeason: "autumn",
            operatingMonths: [
                4,
                5,
                6,
                7,
                8,
                9,
                10,
                11
            ],
            imageUrl: "/images/routes/alpine-panorama.png"
        });

        expect(response.status).toBe(200);
        expect(response.body).toHaveProperty('distance');
        expect(response.body).toEqual(expect.objectContaining({
            id: trip.id,
            name: 'test trip japan'
        }));
    });
});