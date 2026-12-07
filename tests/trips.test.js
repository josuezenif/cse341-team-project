import 'dotenv/config';
import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import Trips from '../src/models/schemas/trips.js';
import { User } from '../src/models/schemas/users.js';
import { Role } from '../src/models/schemas/roles.js';
import bcrypt from "bcrypt";
import { getDb } from '../src/db/connect.js';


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

const createAdminAgent = async (roleName, email) => {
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
    return agent;
};

describe('PUT /api/trips', () => {
    test('Edits an existing trip and returns 200', async () => {
        const trip = await Trips.findOne({ id: 'alpine-panorama' });
        expect(trip).not.toBeNull();

        const agent = await createAdminAgent('admin', 'admin@example.com');
        expect(agent).not.toBeNull();

        const response = await agent.put(`/api/trips/${trip.id}`).send({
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
        expect(response.body.trip).toHaveProperty("id");
        expect(response.body.message).toEqual("Trip updated successfully.");
    });

    test('Getting 401 unauthenticated for trying', async () => {
        const trip = await Trips.findOne({ id: 'alpine-panorama' });

        const response = await request(app).put(`/api/trips/${trip.id}`).send({
            name: 'test trip japan',
            description: 'test japan in central region',
            region: 'central'
        });

        expect(response.status).toBe(401);
        expect(response.body.error).toEqual({
            code: 'UNAUTHENTICATED',
            message: 'You must be signed in to access this resource.'
        });
    });

});

describe('DELETE /api/trips', () => {
    test('Deletes a trip given the id and returns code 200', async () => {
        const newTrip = {
            id: "test-trip-001",
            name: "Tokyo Mountain Adventure",
            description: "An unforgettable journey through the beautiful mountains and traditional villages of Japan.",
            region: "central",
            startStation: "tokyo",
            endStation: "nagano",
            duration: "5 hours",
            distance: 250,
            highlights: [
                "Mountain landscapes",
                "Traditional Japanese villages",
                "Scenic train views"
            ],
            bestSeason: "spring",
            operatingMonths: [
                3,
                4,
                5
            ],
            imageUrl: "/images/routes/test-trip-001.png",
            updatedAt: new Date()
        }
        await getDb().collection('trips').insertOne(newTrip);

        const trip = await Trips.findOne({ id: 'test-trip-001' });
        const adminAgent = await createAdminAgent('admin', 'admin@gmail.com');

        const response = await adminAgent.delete(`/api/trips/${trip.id}`);

        expect(response.status).toBe(200);
        expect(response.body.message).toEqual('Trip deleted successfully.');
    });
});