import { describe, expect, test, vi } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { getDb } from '../src/db/connect.js';

// test template: describe( '',() => { test( '',()=> { //arrange //act request().<method>() //assert expect(); }) });

// read allSchedules test
describe( 'GET /api/schedules', () => {

    test( 'returns all schedules from Schedules collection', async () => { 
        const response = await request(app).get('/api/schedules');

        expect(response.status).toBe(200);
        expect(response.headers['content-type']).toContain('application/json');
        expect(response.body).toBeInstanceOf(Array);
        expect(response.body[0]).toEqual(
          expect.objectContaining({id: 1}),
          expect.objectContaining({id: 2}),
          expect.objectContaining({id: 3}),
          expect.objectContaining({id: 4}),
          expect.objectContaining({id: 5}),
          expect.objectContaining({id: 6}),
          expect.objectContaining({id: 7}),
          expect.objectContaining({id: 8})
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
        // not awaited and thus fails to get information before accessed

        expect(response.status).toBe(500); // server error
        expect(response.body).toEqual(
            {
                message: 'Could not retrieve schedules.'
            }
        );
    });
});
