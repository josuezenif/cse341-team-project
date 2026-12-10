import { afterEach, describe, expect, test, vi } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { getDb } from '../src/db/connect.js';
import { Schedule } from '../src/models/schemas/schedules.js';
import { getSingleSchedule } from '../src/models/schedules.js';

// test template: describe( '',() => { test( '',()=> { //arrange //act request().<method>() //assert expect(); }) });

afterEach(() => {
  vi.restoreAllMocks();
}); //fixes issue with spies mucking up each others tests.

// read getSchedule test
describe( 'GET single schedule record',() => { 
    test( 'returns schedule records referenced by tripId', async ()=> { 
        //arrange 
        const id = 1;
        //act 
        const response = await request(app).get(`/api/schedules/${id}`);
        
        // assert 
        expect(response.status).toBe(200);
        expect(response.headers['content-type']).toContain('application/json');
        expect(response.body).toEqual(
          expect.objectContaining({id: 1, tripId:'alpine-panorama', departureTime: '08:30', arrivalTime: '13:00',operatingMonths: [4,5,6,7], daysOfWeek: ["monday","tuesday","wednesday", "thursday", "friday"]})
        );
    });
    test( 'returns 404 server error', async () => { 
        //arrange 
        const id = 99;

        //act 
        const response = await request(app).get(`/api/schedules/${id}`);

        expect(response.status).toBe(404); // not found error
        expect(response.body).toEqual(
            {
                message: 'Could not find schedule.'
            }
        );
    }); 
    test( 'returns 500 server error', async () => { 
        vi.spyOn(Schedule, 'findOne').mockReturnValue({
        // uses schema and method to mock a return value from function
          lean: vi.fn().mockRejectedValue(new Error('Test database failure')),
        });

        const id = 1;

        const response = await request(app).get(`/api/schedules/${id}`); 

        expect(response.status).toBe(500); // server error
        expect(response.headers['content-type']).toContain('application/json');
        expect(response.body).toEqual(
            {
                message: 'Could not retrieve schedule.'
            }
        );
    });
});

// read allSchedules test
describe( 'GET /api/schedules', () => {

    test( 'returns all schedules from Schedules collection', async () => { 
        const response = await request(app).get('/api/schedules');

        expect(response.status).toBe(200);
        expect(response.headers['content-type']).toContain('application/json');
        expect(response.body).toBeInstanceOf(Array);
        expect(response.body[0]).toEqual(
          expect.objectContaining({id: 1, departureTime: '08:30', arrivalTime: '13:00',operatingMonths: [4,5,6,7], daysOfWeek: ["monday","tuesday","wednesday", "thursday", "friday"]}),
          expect.objectContaining({id: 2, departureTime: '13:15', arrivalTime: '17:45',operatingMonths: [8,9,10,11], daysOfWeek: [,"monday","tuesday","wednesday", "thursday", "saturday"]}),
          expect.objectContaining({id: 3, departureTime: '09:00', arrivalTime: '14:00',operatingMonths: [1,2,3,4,5,6], daysOfWeek: ["sunday","monday","wednesday", "friday", "saturday"]}),
          expect.objectContaining({id: 4, departureTime: '14:30', arrivalTime: '19:30',operatingMonths: [7,8,9,10,11,12], daysOfWeek: ["sunday","tuesday", "thursday", "saturday"]}),
          expect.objectContaining({id: 5, departureTime: '10:00', arrivalTime: '12:30',operatingMonths: [3,4,5,6], daysOfWeek: ["monday","tuesday","wednesday", "friday", "saturday"]}),
          expect.objectContaining({id: 6, departureTime: '15:00', arrivalTime: '17:30',operatingMonths: [7,8,9,10], daysOfWeek: ["sunday","monday","tuesday", "thursday", "friday"]}),
          expect.objectContaining({id: 7, departureTime: '09:30', arrivalTime: '11:00',operatingMonths: [4,5,6], daysOfWeek: ["monday","tuesday","wednesday", "thursday", "saturday"]}),
          expect.objectContaining({id: 8, departureTime: '12:00', arrivalTime: '13:30',operatingMonths: [7,8], daysOfWeek: ["sunday","monday","wednesday", "thursday", "friday"]})
        );
    });


    test( 'returns 500 server error', async () => { 
        vi.spyOn(getDb(), 'collection').mockReturnValue({ 
            //checks if getDb is referencing the mongoose collection function
            find: vi.fn().mockReturnValue({
                // if so then in the find() method put THIS value in
                toArray: vi.fn().mockRejectedValue(new Error('Test database failure')),
            }),
        });


        const response = await request(app).get('/api/schedules'); 

        expect(response.status).toBe(500); // server error
        expect(response.body).toEqual(
            {
                message: 'Could not retrieve schedules.'
            }
        );
    });
});


// Schedules -> Trips relationship test
describe('Get /api/trips/:id/schedules', () => {
    test( 'return an two schedules by tripId alongside the respective trip information', async () => { 
        //arrange 
        const id = 'alpine-panorama';

        //act 
        const response = await request(app).get(`/api/trips/${id}/schedules`);

        expect(response.status).toBe(200);
        expect(response.headers['content-type']).toContain('application/json');
        expect(response.body).toBeInstanceOf(Array);
        expect(response.body[0]).toEqual(
                expect.objectContaining({id: 1,tripId: 'alpine-panorama',
                  trip: expect.objectContaining({
                    name: 'Alpine Panorama Express',
                    description: 'Journey through the Japanese Alps with stunning mountain views and traditional villages.',
                    highlights: [
                      'Mount Tateyama views',
                      'Hida River gorge',
                      'Traditional alpine villages',
                    ],
                  }),
                }),
                expect.objectContaining({id: 2,tripId: 'alpine-panorama',
                  trip: expect.objectContaining({
                    name: 'Alpine Panorama Express',
                    description: 'Journey through the Japanese Alps with stunning mountain views and traditional villages.',
                    highlights: [
                      'Mount Tateyama views',
                      'Hida River gorge',
                      'Traditional alpine villages',
                    ],
                  }),
                })
            );
    }); 

    test( 'return an one schedules by tripId, and filtered by month alongside the respective trip information', async () => { 
        //arrange 
        const id = 'alpine-panorama';

        const month = 4;

        const monthOption = `?month=${month}`;

        //act 
        const response = await request(app).get(`/api/trips/${id}/schedules${monthOption}`);

        expect(response.status).toBe(200);
        expect(response.headers['content-type']).toContain('application/json');
        expect(response.body).toBeInstanceOf(Array);
        expect(response.body[0]).toEqual(
                expect.objectContaining({id: 1,tripId: 'alpine-panorama',
                  trip: expect.objectContaining({
                    name: 'Alpine Panorama Express',
                    description: 'Journey through the Japanese Alps with stunning mountain views and traditional villages.',
                    highlights: [
                      'Mount Tateyama views',
                      'Hida River gorge',
                      'Traditional alpine villages',
                    ],
                  }),
                })
            );
    }); 

    test( 'return a 400 error due to improper month value', async() => {
        //arrange 
        const id = 'alpine-panorama';
        const month = 13;

        const monthOption = `?month=${month}`;

        //act 
        const response = await request(app).get(`/api/trips/${id}/schedules${monthOption}`);

        expect(response.status).toBe(400); // invalid month error
        expect(response.body).toEqual(
            {
                error: 'month option is not supported.'
            }
        );
    });
    test( 'return an 404 error due to non existant record reference', async () => { 
        //arrange 
        const id = 'alppy-panaroomie';

        //act 
        const response = await request(app).get(`/api/trips/${id}/schedules`);

        expect(response.status).toBe(404); // not found error
        expect(response.body).toEqual(
            {
                error: 'Schedules not found',
            });
    }); 
    test( 'returns 500 server error', async () => { 
        vi.spyOn(Schedule, 'find').mockReturnValue({
        // uses schema and method to mock a return value from function
          lean: vi.fn().mockRejectedValue(new Error('Test database failure')),
        });

        const id = 'alpine-panorama';

        const response = await request(app).get(`/api/trips/${id}/schedules`); 

        expect(response.status).toBe(500); // server error
        expect(response.headers['content-type']).toContain('application/json');
        expect(response.body).toEqual(
            {
                error: 'Failed to fetch schedules'
            }
        );
    });
})