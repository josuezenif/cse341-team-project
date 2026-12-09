import 'dotenv/config';
import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';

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

//  Pagination tests
describe('GET /api/trips pagination', () => {
    test('Valid pagination for trips', async () => {
        const response = await request(app).get('/api/trips');

        expect(response.status).toBe(200);
        expect(response.body.data).toBeInstanceOf(Array);
        expect(response.body).toEqual(expect.objectContaining({
            pagination: expect.any(Object)
        }));
        expect(response.body.data.length).toBeGreaterThanOrEqual(6);
    });

    // Testing region filter
    test('Region filter', async () => {
        const response = await request(app).get('/api/trips?region=central');

        expect(response.status).toBe(200);
        expect(response.body.data).not.toBeNull();
        expect(response.body.pagination.region).toEqual('central');
    });

    test('Season filter', async () => {
        const response = await request(app).get('/api/trips?season=spring');

        expect(response.status).toBe(200);
        expect(response.body.data).not.toBeNull();
        expect(response.body.pagination.season).toEqual('spring');
    });

    test('Search filter', async () => {
        const response = await request(app).get('/api/trips?q=coastal'); // Half of the name / keyword search behavior

        expect(response.status).toBe(200);
        expect(response.body.data).not.toBeNull();
        expect(response.body.pagination.search).toEqual('coastal');
    });

    test('No matches returned', async () => {
        const response = await request(app).get('/api/trips?season=summer&region=central&limit=5');

        expect(response.status).toBe(200);
        expect(response.body.data).toEqual([]); // empty array
        expect(response.body.pagination).toEqual(expect.objectContaining({
            season: 'summer',
            region: 'central',
            limit: 5
        }));
    });

    test('GET /api/trips rejects invalid pagination', async () => {
        const invalidPage = await request(app).get('/api/trips?page=0');
        const invalidLimit = await request(app).get('/api/trips?limit=101');
        const invalidSort = await request(app).get('/api/trips?sort=price');

        expect(invalidPage.status).toBe(400);
        expect(invalidPage.body).toEqual({
            error: 'The page parameter must be a positive integer.'
        });

        expect(invalidLimit.status).toBe(400);
        expect(invalidLimit.body).toEqual({
            error: 'The limit parameter must be an integer from 1 to 100.'
        });

        expect(invalidSort.status).toBe(400);
        expect(invalidSort.body).toEqual({
            error: 'The sort parameter must be name, region, or bestSeason.'
        });
    });
});
