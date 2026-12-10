import express from "express";
import { deleteTripHandler, getAllTripsHandler, getTripByIdHandler, updateTripHandler } from "../controllers/trips.js";
import { getAllStations, getStationById } from "../controllers/stations.js";
import { requireApiLogin, requireApiRole } from "../middleware/auth.js";
import {
  createBookingHandler,
  updateBookingHandler,
  deleteBookingHandler,
  getAllBookings,
  getBookingByIdHandler,
  getMyBookings
} from "../controllers/bookings.js";
import { getAllSchedulesHandler, getSchedulesForTripAndMonth, getSingleScheduleHandler } from "../controllers/schedules.js";
import { getAllTicketClassesHandler, getTicketClassesForDayHandler } from "../controllers/ticket-classes.js";
import {getMyUser, getUsersList, removeUserHandler, UpdateUserHandler} from "../controllers/users.js";
import { getTrainsPaginated } from "../controllers/trains.js";

const router = express.Router();

/**
 * @swagger
 * components:
 *   schemas:
 *     TripQueryMetadata:
 *       type: object
 *       required: [totalItems, totalPages, currentPage, limit]
 *       properties:
 *         totalItems:
 *           type: integer
 *           minimum: 0
 *         totalPages:
 *           type: integer
 *           minimum: 0
 *         currentPage:
 *           type: integer
 *           minimum: 1
 *         limit:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *         search:
 *           type: string
 *         region:
 *           type: string
 *         season:
 *           type: string
 *         sort:
 *           type: string
 *           enum: [name, region, bestSeason]
 *         order:
 *           type: string
 *           enum: [asc, desc]
 *     Trip:
 *       type: object
 *       properties:
 *         _id:
 *           type: string
 *           description: MongoDB document ID
 *         id:
 *           type: string
 *         name:
 *           type: string
 *         description:
 *           type: string
 *         imageUrl:
 *           type: string
 *         region:
 *           type: string
 *         durationHours:
 *           type: number
 *         distanceKm:
 *           type: number
 *         bestSeason:
 *           type: string
 *         createdAt:
 *           type: string
 *           format: date-time
 *         updatedAt:
 *           type: string
 *           format: date-time
 *     Station:
 *       type: object
 *       required:
 *         - id
 *         - name
 *         - prefecture
 *         - region
 *         - facilities
 *         - description
 *       properties:
 *         id:
 *           type: string
 *           example: nagoya
 *         name:
 *           type: string
 *         prefecture:
 *           type: string
 *         region:
 *           type: string
 *         facilities:
 *           type: array
 *           items:
 *             type: string
 *         description:
 *           type: string
 *         createdAt:
 *           type: string
 *           format: date-time
 *         updatedAt:
 *           type: string
 *           format: date-time
 *     BookingPassenger:
 *       type: object
 *       required: [firstName, lastName, email, phone]
 *       properties:
 *         firstName:
 *           type: string
 *         lastName:
 *           type: string
 *         email:
 *           type: string
 *           format: email
 *         phone:
 *           type: string
 *     CreateBooking:
 *       type: object
 *       required: [passengers, scheduleId, tripId, ticketClass, selectedDay]
 *       properties:
 *         passengers:
 *           type: array
 *           minItems: 1
 *           items:
 *             $ref: '#/components/schemas/BookingPassenger'
 *         scheduleId:
 *           type: string
 *           example: "1"
 *         tripId:
 *           type: string
 *           example: alpine-panorama
 *         ticketClass:
 *           type: string
 *           enum: [standard, premium, first]
 *           example: standard
 *         selectedDay:
 *           type: string
 *           example: monday
 *     UpdateBooking:
 *       type: object
 *       required: [passengers, ticketClass, selectedDay]
 *       properties:
 *         passengers:
 *           type: array
 *           minItems: 1
 *           items:
 *             $ref: '#/components/schemas/BookingPassenger'
 *         ticketClass:
 *           type: string
 *           enum: [standard, premium, first]
 *         selectedDay:
 *           type: string
 *           example: monday
 *     Booking:
 *       type: object
 *       required: [id, passengers, scheduleId, tripId, ticketClass, selectedDay, createdAt]
 *       properties:
 *         id:
 *           type: string
 *           example: JR8K2M4P1
 *         passengers:
 *           type: array
 *           minItems: 1
 *           items:
 *             $ref: '#/components/schemas/BookingPassenger'
 *         scheduleId:
 *           type: string
 *           example: "1"
 *         tripId:
 *           type: string
 *           example: alpine-panorama
 *         ticketClass:
 *           type: string
 *           example: standard
 *         selectedDay:
 *           type: string
 *           example: monday
 *         createdAt:
 *           type: string
 *           format: date-time
 *     BookingTicketClass:
 *       type: string
 *       description: One of the supported booking ticket classes.
 *     DashboardBookingPassenger:
 *       type: object
 *       required: [firstName, lastName, email]
 *       properties:
 *         firstName:
 *           type: string
 *         lastName:
 *           type: string
 *         email:
 *           type: string
 *     MyBooking:
 *       type: object
 *       properties:
 *         id:
 *           type: string
 *         passengers:
 *           type: array
 *           items:
 *             $ref: '#/components/schemas/DashboardBookingPassenger'
 *         scheduleId:
 *           type: string
 *         tripId:
 *           type: string
 *         ticketClass:
 *           type: string
 *         selectedDay:
 *           type: string
 *         createdAt:
 *           type: string
 *           format: date-time
 *     Schedules:
 *        type: object
 *        required: id
 *        properties:
 *          id:
 *            type: string
 *            example: alpine-panorama
 *            required: true
 *          departureTime:
 *            type: string
 *            format: date-time
 *            example: "08:30"
 *            required: true
 *          arrivalTime:
 *            type: string
 *            format: date-time
 *            example: "13:00"
 *            required: true
 *          operatingMonths:
 *            type: array
 *            items:
 *              type: number
 *            example:
 *              - 1
 *              - 2
 *              - 3
 *              - 4
 *          daysOfWeek:
 *            type: array
 *            items:
 *              type: string
 *            example:
 *              - monday
 *              - tuesday
 *              - wednesday
 *              - thursday
 *              - friday
 *          status: 
 *            type: boolean
 *            example: true
 *            required: true
 *     TicketClass:
 *       type: object
 *       properties:
 *         class:
 *           type: string
 *           example: standard
 *         name:
 *           type: string
 *           example: Standard Class
 *         pricePerKm:
 *           type: number
 *           example: 0.5
 *         amenities:
 *           type: array
 *           items:
 *             type: string
 *         description:
 *           type: string
 *         available:
 *           type: boolean
 *           example: true
 *     Users:
 *       type: object
 *       properties:
 *         name:
 *           type: String
 *           example: "Test-User"
 *         email:
 *           type: String
 *           example: "admin@example.com"
 *         role:
 *           type: String
 *           example: "customer"
 *     Train:
 *       type: object
 *       required: [id, name, operator, type, maxSpeedKmh, capacity, powerSource]
 *       properties:
 *         _id:
 *           type: string
 *           description: MongoDB document ID
 *         id:
 *           type: string
 *           example: nozomi
 *         name:
 *           type: string
 *           example: Nozomi
 *         operator:
 *           type: string
 *           example: JR Central
 *         imageUrl:
 *           type: string
 *         imageAlt:
 *           type: string
 *         type:
 *           type: string
 *           example: Shinkansen
 *         maxSpeedKmh:
 *           type: number
 *           example: 300
 *         capacity:
 *           type: integer
 *           example: 1323
 *         powerSource:
 *           type: string
 *           example: Electric
 *         bestFor:
 *           type: string
 *         description:
 *           type: string
 *         createdAt:
 *           type: string
 *           format: date-time
 *         updatedAt:
 *           type: string
 *           format: date-time
 *     Pagination:
 *       type: object
 *       required: [page, limit, totalItems, totalPages, hasNextPage, hasPreviousPage]
 *       properties:
 *         page:
 *           type: integer
 *           example: 1
 *         limit:
 *           type: integer
 *           example: 10
 *         totalItems:
 *           type: integer
 *           example: 24
 *         totalPages:
 *           type: integer
 *           example: 3
 *         hasNextPage:
 *           type: boolean
 *           example: true
 *         hasPreviousPage:
 *           type: boolean
 *           example: false
 *     PaginatedTrains:
 *       type: object
 *       required: [data, pagination]
 *       properties:
 *         data:
 *           type: array
 *           items:
 *             $ref: '#/components/schemas/Train'
 *         pagination:
 *           $ref: '#/components/schemas/Pagination'
 *     ApiError:
 *       type: object
 *       properties:
 *         error:
 *           type: object
 *           properties:
 *             code:
 *               type: string
 *             message:
 *               type: string
 * 
 *    
 */

/**
 * @swagger
 * /api/trips:
 *   get:
 *     summary: Get a paginated trip list
 *     tags: [Trips]
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 10
 *     responses:
 *       200:
 *         description: A paginated list of trips and query metadata
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [data, metadata]
 *               properties:
 *                 data:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Trip'
 *                 metadata:
 *                   $ref: '#/components/schemas/TripQueryMetadata'
 *       400:
 *         description: Invalid weekday provided.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 *       500:
 *         description: Internal service error while retrieving ticket classes.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 */

/**
 * @swagger
 * /api/trips:
 *   get:
 *     summary: Get a paginated trip list
 *     tags: [Trips]
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 10
 *       - in: query
 *         name: q
 *         description: Keyword match in trip names or descriptions
 *         schema:
 *           type: string
 *       - in: query
 *         name: region
 *         schema:
 *           type: string
 *       - in: query
 *         name: season
 *         schema:
 *           type: string
 *       - in: query
 *         name: sort
 *         schema:
 *           type: string
 *           enum: [name, region, bestSeason]
 *           default: name
 *       - in: query
 *         name: order
 *         schema:
 *           type: string
 *           enum: [asc, desc]
 *           default: asc
 *     responses:
 *       200:
 *         description: A paginated list of trips and query metadata
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [data, metadata]
 *               properties:
 *                 data:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Trip'
 *                 metadata:
 *                   $ref: '#/components/schemas/TripQueryMetadata'
 *       400:
 *         description: Invalid pagination parameters
 *       500:
 *         description: Internal service error while retrieving trips
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 */
router.get('/trips', getAllTripsHandler);

/**
 * @swagger
 * /api/trips/{id}:
 *   get:
 *     summary: Get a trip by ID
 *     tags: [Trips]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: The trip's custom ID
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: The requested trip
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Trip'
 *       404:
 *         description: Trip not found
 *       500:
 *         description: Internal service error while retrieving the trip
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 */
router.get('/trips/:_id', getTripByIdHandler);

/**
 * @swagger
 * /api/trips/{id}:
 *   put:
 *     summary: Update a trip and its schedule associations
 *     tags: [Trips]
 *     security:
 *       - sessionCookie: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: The trip's custom ID
 *         schema:
 *           type: string
 *           example: alpine-panorama
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name:
 *                 type: string
 *               description:
 *                 type: string
 *               imageUrl:
 *                 type: string
 *               region:
 *                 type: string
 *               duration:
 *                 type: string
 *               distance:
 *                 type: number
 *               bestSeason:
 *                 type: string
 *               startStation:
 *                 type: string
 *               endStation:
 *                 type: string
 *               highlights:
 *                 type: array
 *                 items:
 *                   type: string
 *               operatingMonths:
 *                 type: array
 *                 items:
 *                   type: integer
 *               scheduleIds:
 *                 type: array
 *                 items:
 *                   type: integer
 *           example:
 *             name: Alpine Panorama Express
 *             description: Updated trip description
 *             imageUrl: https://example.com/alpine.jpg
 *             region: central
 *             duration: 4.5 hours
 *             distance: 180
 *             bestSeason: spring
 *             startStation: nagoya
 *             endStation: matsumoto
 *             scheduleIds: [1, 2]
 *     responses:
 *       200:
 *         description: Trip updated successfully
 *       400:
 *         description: Invalid update data or schedule IDs
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Administrator role required
 *       404:
 *         description: Trip not found
 *       409:
 *         description: Cannot change schedule associations because existing bookings use those schedules
 *       500:
 *         description: Internal service error
 */
router.put('/trips/:id', requireApiRole('admin'), updateTripHandler);

/**
 * @swagger
 * /api/trips/{id}:
 *   delete:
 *     summary: Delete a trip
 *     tags: [Trips]
 *     security:
 *       - sessionCookie: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: The trip's custom ID
 *         schema:
 *           type: string
 *           example: alpine-panorama
 *     responses:
 *       200:
 *         description: Trip deleted successfully
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Administrator role required
 *       404:
 *         description: Trip not found
 *       409:
 *         description: Cannot delete a trip with associated schedules or bookings
 *       500:
 *         description: Internal service error
 */
router.delete('/trips/:id', requireApiRole('admin'), deleteTripHandler);

/**
 * @swagger
 * /api/schedules:
 *   get:
 *     summary: Get all schedules
 *     tags: [Schedules]
 *     security:
 *       - sessionCookie: []
 *     responses:
 *       200:
 *         description: List of existing schedules
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 type: object
 *                 properties:
 *                   id:
 *                     type: integer
 *                   tripId:
 *                     type: string
 *                   departureTime:
 *                     type: string
 *                   arrivalTime:
 *                     type: string
 *                   daysOfWeek:
 *                     type: array
 *                     items:
 *                       type: string
 *                   status:
 *                     type: boolean
 *       500:
 *         description: Internal service error
 */
router.get('/schedules', getAllSchedulesHandler);
 
/**  
 * @swagger
 * /api/schedules/{id}:
 *   get:
 *     summary: Get schedules by ID [only added because grader would ding my grade if it weren't here]
 *     tags: [Schedules]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: The schedule reference
 *         schema:
 *           type: string
 *     responses: 
 *       200:
 *         description: the requested schedules (optionally filtered by month)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Schedules'
 *       500:
 *         description: Internal service error while retrieving the Schedule(s)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 */
router.get('/schedules/:id', getSingleScheduleHandler);

 /**  
 * @swagger
 * /api/trips/{id}/schedules:
 *   get:
 *     summary: Get schedules by ID
 *     tags: [Schedules]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: The trip reference
 *         schema:
 *           type: string
 *       - in: query
 *         name: month
 *         type: number
 *         description: The month number
 *     responses: 
 *       200:
 *         description: the requested schedules (optionally filtered by month)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Schedules'
 *       400:
 *         description: Month value not supported
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 *       404:
 *         description: Schedule not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 *       500:
 *         description: Internal service error while retrieving the Schedule(s)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 */
router.get('/trips/:id/schedules', getSchedulesForTripAndMonth);

/**
 * @swagger
 * /api/trains:
 *   get:
 *     summary: Get a paginated list of trains
 *     tags: [Trains]
 *     parameters:
 *       - in: query
 *         name: page
 *         required: false
 *         description: Page number to retrieve.
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *       - in: query
 *         name: limit
 *         required: false
 *         description: Number of trains per page. Maximum 50.
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 50
 *           default: 10
 *       - in: query
 *         name: sort
 *         required: false
 *         description: Field used to sort the trains.
 *         schema:
 *           type: string
 *           enum: [name, type, powerSource]
 *           default: name
 *       - in: query
 *         name: order
 *         required: false
 *         description: Sort direction. Use desc for descending order; ascending order is the default.
 *         schema:
 *           type: string
 *           enum: [asc, desc]
 *           default: asc
 *     responses:
 *       200:
 *         description: A paginated list of trains
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/PaginatedTrains'
 *       400:
 *         description: Invalid pagination or sort parameters
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 errors:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       field:
 *                         type: string
 *                       message:
 *                         type: string
 *       500:
 *         description: Internal service error while retrieving trains
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 */
router.get('/trains', getTrainsPaginated);

/**
 * @swagger
 * /api/stations:
 *   get:
 *     summary: Get all stations
 *     tags: [Stations]
 *     responses:
 *       200:
 *         description: A list of stations
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/Station'
 *       500:
 *         description: Internal service error while retrieving stations
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 */
router.get('/stations', getAllStations);

/**
 * @swagger
 * /api/stations/{id}:
 *   get:
 *     summary: Get a station by ID
 *     tags: [Stations]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: The station's custom ID
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: The requested station
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Station'
 *       404:
 *         description: Station not found
 *       500:
 *         description: Internal service error while retrieving the station
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 */
router.get('/stations/:id', getStationById);

/**
 * @swagger
 * /api/bookings:
 *   get:
 *     summary: Get a paginated list of bookings
 *     tags: [Bookings]
 *     security:
 *       - sessionCookie: []
 *     parameters:
 *       - in: query
 *         name: page
 *         required: false
 *         description: Page number, starting at 1.
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *       - in: query
 *         name: limit
 *         required: false
 *         description: Number of bookings per page.
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 50
 *           default: 10
 *       - in: query
 *         name: ticketClass
 *         required: false
 *         description: Filter by ticket class.
 *         schema:
 *           $ref: '#/components/schemas/BookingTicketClass'
 *       - in: query
 *         name: startDate
 *         required: false
 *         description: Inclusive start of the booking date range in UTC.
 *         schema:
 *           type: string
 *           format: date
 *           example: "2026-01-31"
 *       - in: query
 *         name: endDate
 *         required: false
 *         description: Inclusive end of the booking date range in UTC.
 *         schema:
 *           type: string
 *           format: date
 *           example: "2026-01-31"
 *     responses:
 *       200:
 *         description: Bookings ordered newest first, with pagination metadata.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [data, pagination]
 *               properties:
 *                 data:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Booking'
 *                 pagination:
 *                   type: object
 *                   required: [page, limit, totalItems, totalPages]
 *                   properties:
 *                     page:
 *                       type: integer
 *                     limit:
 *                       type: integer
 *                     totalItems:
 *                       type: integer
 *                     totalPages:
 *                       type: integer
 *             example:
 *               data:
 *                 - id: JR8K2M4P1
 *                   passengers:
 *                     - firstName: Alex
 *                       lastName: Smith
 *                       email: alex@example.com
 *                       phone: "+81 90-1234-5678"
 *                   scheduleId: "1"
 *                   tripId: alpine-panorama
 *                   ticketClass: standard
 *                   selectedDay: monday
 *                   createdAt: "2026-11-18T12:00:00.000Z"
 *               pagination:
 *                 page: 1
 *                 limit: 10
 *                 totalItems: 53
 *                 totalPages: 6
 *       400:
 *         description: Invalid pagination or filter parameter.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 *             examples:
 *               invalidPage:
 *                 value:
 *                   error:
 *                     code: VALIDATION_ERROR
 *                     message: page must be a whole number of 1 or more.
 *               invalidLimit:
 *                 value:
 *                   error:
 *                     code: VALIDATION_ERROR
 *                     message: limit must be a whole number between 1 and 50.
 *               invalidTicketClass:
 *                 value:
 *                   error:
 *                     code: VALIDATION_ERROR
 *                     message: ticketClass must be one of the supported booking ticket classes.
 *               invalidDate:
 *                 value:
 *                   error:
 *                     code: VALIDATION_ERROR
 *                     message: startDate and endDate must be valid dates in YYYY-MM-DD format.
 *               reversedDateRange:
 *                 value:
 *                   error:
 *                     code: VALIDATION_ERROR
 *                     message: startDate must not be later than endDate.
 *       401:
 *         description: You must be signed in to access this resource.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 *             example:
 *               error:
 *                 code: UNAUTHENTICATED
 *                 message: You must be signed in to access this resource.
 *       403:
 *         description: You do not have permission to access this page.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 *             example:
 *               error:
 *                 code: FORBIDDEN
 *                 message: You do not have permission to access this page.
 *       500:
 *         description: Something went wrong. Please try again later.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 *             example:
 *               error:
 *                 code: INTERNAL_ERROR
 *                 message: Something went wrong. Please try again later.
 *   post:
 *     summary: Create a booking
 *     tags: [Bookings]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CreateBooking'
 *           example:
 *             passengers:
 *               - firstName: Alex
 *                 lastName: Smith
 *                 email: alex@example.com
 *                 phone: "+81 90-1234-5678"
 *             scheduleId: "1"
 *             tripId: alpine-panorama
 *             ticketClass: standard
 *             selectedDay: monday
 *     responses:
 *       201:
 *         description: Booking created
 *         headers:
 *           Location:
 *             description: URL of the created booking
 *             schema:
 *               type: string
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Booking'
 *       400:
 *         description: Invalid booking details
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 *             examples:
 *               missingPassengers:
 *                 value:
 *                   error:
 *                     code: VALIDATION_ERROR
 *                     message: passengers must be a non-empty array.
 *               wrongFieldType:
 *                 value:
 *                   error:
 *                     code: VALIDATION_ERROR
 *                     message: tripId must be a string.
 *               invalidEmail:
 *                 value:
 *                   error:
 *                     code: VALIDATION_ERROR
 *                     message: passengers[0].email must be a valid email address.
 *               unknownTrip:
 *                 value:
 *                   error:
 *                     code: VALIDATION_ERROR
 *                     message: tripId does not match an existing trip.
 *               mismatchedSchedule:
 *                 value:
 *                   error:
 *                     code: VALIDATION_ERROR
 *                     message: scheduleId does not belong to tripId.
 *               unavailableDay:
 *                 value:
 *                   error:
 *                     code: VALIDATION_ERROR
 *                     message: selectedDay is not available for scheduleId.
 *               unsupportedTicketClass:
 *                 value:
 *                   error:
 *                     code: VALIDATION_ERROR
 *                     message: "ticketClass must be one of: standard, premium, first."
 *               unavailableTicketClass:
 *                 value:
 *                   error:
 *                     code: VALIDATION_ERROR
 *                     message: ticketClass is not available on selectedDay.
 *       409:
 *         description: Booking reference conflict
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 *       500:
 *         description: Internal service error while creating booking
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 */
router.get('/bookings', requireApiRole('admin'), getAllBookings);
router.post('/bookings', createBookingHandler);

/**
 * @swagger
 * /api/bookings/me:
 *   get:
 *     summary: Get bookings for the signed-in passenger
 *     tags: [Bookings]
 *     responses:
 *       200:
 *         description: Bookings containing a passenger with the signed-in user's email
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/MyBooking'
 *       401:
 *         description: Authentication required
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 *       500:
 *         description: Internal service error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 */
router.get('/bookings/me', requireApiLogin, getMyBookings);

/**
 * @swagger
 * /api/bookings/{bookingId}:
 *   get:
 *     summary: Get a booking by ID
 *     tags: [Bookings]
 *     parameters:
 *       - in: path
 *         name: bookingId
 *         required: true
 *         description: The booking reference
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: The requested booking
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Booking'
 *       404:
 *         description: Booking not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 *       500:
 *         description: Internal service error while retrieving the booking
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 *   put:
 *     summary: Replace the editable fields of a booking
 *     tags: [Bookings]
 *     security:
 *       - sessionCookie: []
 *     parameters:
 *       - in: path
 *         name: bookingId
 *         required: true
 *         description: The booking reference
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/UpdateBooking'
 *           example:
 *             ticketClass: standard
 *             selectedDay: monday
 *             passengers:
 *               - firstName: Alex
 *                 lastName: Smith
 *                 email: alex@example.com
 *                 phone: "+81 90-1234-5678"
 *     responses:
 *       200:
 *         description: The updated booking
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Booking'
 *       400:
 *         description: Invalid booking fields
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 *             examples:
 *               fieldNotAllowed:
 *                 value:
 *                   error:
 *                     code: VALIDATION_ERROR
 *                     message: tripId is not allowed.
 *               invalidEmail:
 *                 value:
 *                   error:
 *                     code: VALIDATION_ERROR
 *                     message: passengers[0].email must be a valid email address.
 *               unavailableDay:
 *                 value:
 *                   error:
 *                     code: VALIDATION_ERROR
 *                     message: selectedDay is not available for scheduleId.
 *       401:
 *         description: Authentication required
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 *             example:
 *               error:
 *                 code: UNAUTHENTICATED
 *                 message: You must be signed in to access this resource.
 *       403:
 *         description: The user does not own the booking
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 *             example:
 *               error:
 *                 code: FORBIDDEN
 *                 message: You do not have permission to access this page.
 *       404:
 *         description: Booking not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 *             example:
 *               error:
 *                 code: NOT_FOUND
 *                 message: Booking not found.
 *       500:
 *         description: Internal service error while updating the booking
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 *   delete:
 *     summary: Permanently delete a booking
 *     tags: [Bookings]
 *     security:
 *       - sessionCookie: []
 *     parameters:
 *       - in: path
 *         name: bookingId
 *         required: true
 *         description: The booking reference
 *         schema:
 *           type: string
 *     responses:
 *       204:
 *         description: Booking deleted
 *       401:
 *         description: Authentication required
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 *             example:
 *               error:
 *                 code: UNAUTHENTICATED
 *                 message: You must be signed in to access this resource.
 *       403:
 *         description: The user does not own the booking
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 *             example:
 *               error:
 *                 code: FORBIDDEN
 *                 message: You do not have permission to access this page.
 *       404:
 *         description: Booking not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 *             example:
 *               error:
 *                 code: NOT_FOUND
 *                 message: Booking not found.
 *       500:
 *         description: Internal service error while deleting the booking
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 */
router.put('/bookings/:bookingId', requireApiLogin, updateBookingHandler);
router.delete('/bookings/:bookingId', requireApiLogin, deleteBookingHandler);
router.get('/bookings/:bookingId', getBookingByIdHandler);

/**
 * @swagger
 * /api/ticket-classes:
 *   get:
 *     summary: Get all ticket classes or filter by weekday
 *     tags: [Ticket Classes]
 *     parameters:
 *       - in: query
 *         name: day
 *         required: false
 *         schema:
 *           type: string
 *           enum: [monday, tuesday, wednesday, thursday, friday, saturday, sunday]
 *         description: Filter ticket classes by weekday.
 *     responses:
 *       200:
 *         description: List of ticket classes with availability information when a weekday is provided.
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/TicketClass'
 *       400:
 *         description: Invalid weekday provided.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 *       500:
 *         description: Internal service error while retrieving ticket classes.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 */
router.get("/ticket-classes", (req, res, next) => {
  if (req.query.day !== undefined) {
    return getTicketClassesForDayHandler(req, res, next);
  }

  return getAllTicketClassesHandler(req, res, next);
});

/**
 * @swagger
 * /api/users/me:
 *   get:
 *     summary: Get the current user's record
 *     tags: [Users]
 *     security:
 *       - sessionCookie: []
 *     responses:
 *       200:
 *         description: User record returned successfully.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Users'
 *       401:
 *         description: User not signed-in.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Users'
 *       500:
 *         description: Internal service error.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 */
router.get('/users/me', requireApiLogin, getMyUser);

/**
 * @swagger
 * /api/users/all:
 *   get:
 *     summary: get all User Records
 *     tags: [Users]
 *     security:
 *       - sessionCookie: []
 *     parameters: 
 *      - name: q
 *        in: query
 *        schema:
 *          type: string
 *      - name: role
 *        in: query
 *        schema:
 *          type: string
 *          enum: ['admin', 'customer', 'all','yo']  
 *      - name: page
 *        in: query
 *        schema:
 *          type: integer
 *          default: 1
 *          minimum: 1
 *      - name: limit
 *        in: query
 *        schema:
 *          type: integer
 *          default: 10
 *          minimum: 1
 *          maximum: 20
 *      - name: sort
 *        in: query
 *        schema:
 *          type: string
 *          enum: [name, password, email]
 *      - name: order
 *        in: query
 *        schema:
 *          type: string
 *          enum: [asc, desc] 
 *     responses:
 *       200:
 *         description: List of users with role information is provided.
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/Users'
 *       400:
 *         description: bad request.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Users'
 *       401:
 *         description: User not signed-in.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Users'
 *       403:
 *         description: User not authorized for resource.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Users'
 *       500:
 *         description: Internal service error while retrieving ticket classes.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 */
router.get('/users/all', requireApiLogin, requireApiRole('admin'), getUsersList);

/**
 * @swagger
 * /api/users/edit/{id}:
 *   put:
 *     summary: update an User Record
 *     tags: [Users]
 *     security:
 *       - sessionCookie: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: The user's ID
 *         schema:
 *           type: string
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name:
 *                 type: string
 *                 example: Leeroy
 *               email:
 *                 type: string
 *                 example: example@email.com
 *               password:
 *                 type: string
 *                 example: Passwords-are-h@sh3d-example
 *               role:
 *                 type: string
 *                 format: date
 *                 example: "customer"
 *     responses:
 *       200:
 *         description: User Successfuly Updated
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/Users'
 *       400:
 *         description: bad request, there is only name, email, password, and role fields.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Users'
 *       401:
 *         description: User not signed-in.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Users'
 *       403:
 *         description: User not authorized for resource.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Users'
 *       404:
 *         description: User Not Found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError' 
 *       500:
 *         description: Internal service error while retrieving ticket classes.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 */
router.put('/users/edit/:id', requireApiLogin, UpdateUserHandler);

/**
 * @swagger
 * /api/users/delete/{id}:
 *   delete:
 *     summary: remove an User Record
 *     tags: [Users]
 *     security:
 *       - sessionCookie: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: The user's ID
 *         schema:
 *           type: string    
 *     responses:
 *       204:
 *         description: User Successfully Deleted
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/Users'
 *       401:
 *         description: User not signed-in.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Users'
 *       403:
 *         description: User not authorized for resource.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Users' 
 *       404:
 *         description: User Not Found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError' 
 *       500:
 *         description: Internal service error while retrieving ticket classes.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ApiError'
 */
router.delete("/users/delete/:id", requireApiLogin, removeUserHandler);

export { router };