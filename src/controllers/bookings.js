import { getDb } from '../db/connect.js';
import { generateBookingId } from '../includes/helpers.js';
import {
    createBooking,
    updateBooking,
    deleteBooking,
    getBookingsPage,
    getBookingById,
    bookingBelongsToPassenger,
    getBookingsByPassengerEmail
} from '../models/bookings.js';
import { getTicketClassesForDay } from '../models/ticket-classes.js';
import { BOOKING_TICKET_CLASSES } from '../models/booking-constants.js';
import { isAdmin } from '../middleware/auth.js';

const PASSENGER_FIELDS = new Set(['firstName', 'lastName', 'email', 'phone']);
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

class BookingValidationError extends Error {
    constructor(message) {
        super(message);
        this.name = 'BookingValidationError';
        this.code = 'VALIDATION_ERROR';
    }
}

const failBookingValidation = (message) => {
    throw new BookingValidationError(message);
};

const isPlainObject = (value) => (
    value !== null && typeof value === 'object' && !Array.isArray(value)
);

const requiredString = (source, field, errorField = field) => {
    if (!Object.prototype.hasOwnProperty.call(source, field)
        || source[field] === null
        || source[field] === undefined) {
        return failBookingValidation(`${errorField} is required.`);
    }
    if (typeof source[field] !== 'string') {
        return failBookingValidation(`${errorField} must be a string.`);
    }

    const value = source[field].trim();
    if (!value) {
        return failBookingValidation(`${errorField} is required.`);
    }
    return value;
};

const validateBookingPayload = async (
    payload,
    { booking = null, rejectUnknownFields = false } = {}
) => {
    if (!isPlainObject(payload)) {
        return failBookingValidation('booking body must be an object.');
    }

    if (rejectUnknownFields) {
        for (const field of Object.keys(payload)) {
            if (!['ticketClass', 'selectedDay', 'passengers'].includes(field)) {
                return failBookingValidation(`${field} is not allowed.`);
            }
        }
    }

    const tripId = booking
        ? requiredString(booking, 'tripId')
        : requiredString(payload, 'tripId');
    const scheduleId = booking
        ? requiredString(booking, 'scheduleId')
        : requiredString(payload, 'scheduleId');
    const ticketClass = requiredString(payload, 'ticketClass').toLowerCase();
    const selectedDay = requiredString(payload, 'selectedDay').toLowerCase();

    if (!Array.isArray(payload.passengers) || payload.passengers.length === 0) {
        return failBookingValidation('passengers must be a non-empty array.');
    }

    const passengers = payload.passengers.map((passenger, index) => {
        const fieldPrefix = `passengers[${index}]`;
        if (!isPlainObject(passenger)) {
            return failBookingValidation(`${fieldPrefix} must be an object.`);
        }

        if (rejectUnknownFields) {
            for (const field of Object.keys(passenger)) {
                if (!PASSENGER_FIELDS.has(field)) {
                    return failBookingValidation(`${fieldPrefix}.${field} is not allowed.`);
                }
            }
        }

        const firstName = requiredString(
            passenger,
            'firstName',
            `${fieldPrefix}.firstName`
        );
        const lastName = requiredString(
            passenger,
            'lastName',
            `${fieldPrefix}.lastName`
        );
        const email = requiredString(
            passenger,
            'email',
            `${fieldPrefix}.email`
        ).toLowerCase();
        const phone = requiredString(
            passenger,
            'phone',
            `${fieldPrefix}.phone`
        );
        if (!EMAIL_PATTERN.test(email)) {
            return failBookingValidation(`${fieldPrefix}.email must be a valid email address.`);
        }

        return { firstName, lastName, email, phone };
    });

    const db = getDb();
    const trip = await db.collection('trips').findOne({ id: tripId });
    if (!trip) {
        return failBookingValidation('tripId does not match an existing trip.');
    }

    const numericScheduleId = Number(scheduleId);
    const schedule = Number.isSafeInteger(numericScheduleId)
        ? await db.collection('schedules').findOne({ id: numericScheduleId })
        : null;
    if (!schedule || schedule.tripId !== tripId) {
        return failBookingValidation('scheduleId does not belong to tripId.');
    }

    if (!Array.isArray(schedule.daysOfWeek)
        || !schedule.daysOfWeek.includes(selectedDay)) {
        return failBookingValidation('selectedDay is not available for scheduleId.');
    }

    if (!BOOKING_TICKET_CLASSES.includes(ticketClass)) {
        return failBookingValidation(
            `ticketClass must be one of: ${BOOKING_TICKET_CLASSES.join(', ')}.`
        );
    }

    const ticketClasses = await getTicketClassesForDay(selectedDay);
    const selectedClass = ticketClasses.find((ticket) => ticket.class === ticketClass);
    if (!selectedClass?.available) {
        return failBookingValidation('ticketClass is not available on selectedDay.');
    }

    return {
        tripId,
        scheduleId,
        ticketClass,
        selectedDay,
        passengers
    };
};

const createValidatedBooking = async (payload) => {
    const bookingData = await validateBookingPayload(payload);
    return createBooking({
        ...bookingData,
        id: generateBookingId()
    });
};

const sendApiError = (res, status, code, message) => res.status(status).json({
    error: { code, message }
});

const sendBookingValidationError = (res, error) => sendApiError(
    res,
    400,
    'VALIDATION_ERROR',
    error.code === 'VALIDATION_ERROR' ? error.message : 'The booking details are invalid.'
);

const sendInternalBookingError = (res) => sendApiError(
    res,
    500,
    'INTERNAL_ERROR',
    'Something went wrong. Please try again later.'
);

const findMutableBooking = async (req, res) => {
    const { bookingId } = req.params;
    if (typeof bookingId !== 'string') {
        sendApiError(res, 400, 'VALIDATION_ERROR', 'bookingId must be a string.');
        return null;
    }

    const booking = await getBookingById(bookingId);
    if (!booking) {
        sendApiError(res, 404, 'NOT_FOUND', 'Booking not found.');
        return null;
    }

    if (!isAdmin(req.user)
        && !await bookingBelongsToPassenger(bookingId, req.user.email)) {
        sendApiError(res, 403, 'FORBIDDEN', 'You do not have permission to access this page.');
        return null;
    }

    return booking;
};

const queryParameterIsRepeatedOrNested = (req, name) => (
    (req.query[name] !== null && typeof req.query[name] === 'object')
    || Object.keys(req.query).some((key) => key.startsWith(`${name}[`))
);

const parseCalendarDate = (value) => {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return null;
    }
    const date = new Date(`${value}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
        return null;
    }
    return date;
};

const getAllBookings = async (req, res) => {
    for (const name of ['page', 'limit', 'ticketClass', 'startDate', 'endDate']) {
        if (queryParameterIsRepeatedOrNested(req, name)) {
            const message = name === 'ticketClass'
                ? `ticketClass must be one of: ${BOOKING_TICKET_CLASSES.join(', ')}.`
                : name === 'startDate' || name === 'endDate'
                    ? 'startDate and endDate must be valid dates in YYYY-MM-DD format.'
                    : name === 'page'
                        ? 'page must be a whole number of 1 or more.'
                        : 'limit must be a whole number between 1 and 50.';
            return res.status(400).json({
                error: { code: 'VALIDATION_ERROR', message }
            });
        }
    }

    const pageValue = req.query.page === undefined ? '1' : req.query.page;
    const limitValue = req.query.limit === undefined ? '10' : req.query.limit;
    const page = typeof pageValue === 'string' && /^\d+$/.test(pageValue)
        ? Number(pageValue)
        : NaN;
    const limit = typeof limitValue === 'string' && /^\d+$/.test(limitValue)
        ? Number(limitValue)
        : NaN;

    if (!Number.isSafeInteger(page) || page < 1) {
        return res.status(400).json({
            error: {
                code: 'VALIDATION_ERROR',
                message: 'page must be a whole number of 1 or more.'
            }
        });
    }

    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 50) {
        return res.status(400).json({
            error: {
                code: 'VALIDATION_ERROR',
                message: 'limit must be a whole number between 1 and 50.'
            }
        });
    }

    const ticketClassValue = req.query.ticketClass;
    const ticketClass = ticketClassValue === undefined
        ? undefined
        : BOOKING_TICKET_CLASSES.find(
            (value) => value.toLowerCase() === ticketClassValue.toLowerCase()
        );
    if (ticketClassValue !== undefined && !ticketClass) {
        return res.status(400).json({
            error: {
                code: 'VALIDATION_ERROR',
                message: `ticketClass must be one of: ${BOOKING_TICKET_CLASSES.join(', ')}.`
            }
        });
    }

    const startDateValue = req.query.startDate;
    const endDateValue = req.query.endDate;
    const startDate = startDateValue === undefined ? undefined : parseCalendarDate(startDateValue);
    const endDate = endDateValue === undefined ? undefined : parseCalendarDate(endDateValue);
    if ((startDateValue !== undefined && !startDate)
        || (endDateValue !== undefined && !endDate)) {
        return res.status(400).json({
            error: {
                code: 'VALIDATION_ERROR',
                message: 'startDate and endDate must be valid dates in YYYY-MM-DD format.'
            }
        });
    }
    if (startDate && endDate && startDate > endDate) {
        return res.status(400).json({
            error: {
                code: 'VALIDATION_ERROR',
                message: 'startDate must not be later than endDate.'
            }
        });
    }

    try {
        const { bookings, totalItems } = await getBookingsPage({
            page,
            limit,
            ticketClass,
            startDate,
            endDate
        });
        return res.status(200).json({
            data: bookings,
            pagination: {
                page,
                limit,
                totalItems,
                totalPages: Math.ceil(totalItems / limit)
            }
        });
    } catch (error) {
        console.error('Error fetching bookings:', error);
        return res.status(500).json({
            error: {
                code: 'INTERNAL_ERROR',
                message: 'Something went wrong. Please try again later.'
            }
        });
    }
};

const getBookingByIdHandler = async (req, res) => {
    try {
        const booking = await getBookingById(req.params.bookingId);
        if (!booking) {
            return res.status(404).json({
                error: { code: 'NOT_FOUND', message: 'Booking not found.' }
            });
        }

        return res.status(200).json(booking);
    } catch (error) {
        console.error('Error fetching booking:', error);
        return res.status(500).json({
            error: {
                code: 'INTERNAL_ERROR',
                message: 'Something went wrong. Please try again later.'
            }
        });
    }
};

const createBookingHandler = async (req, res) => {
    try {
        const booking = await createValidatedBooking(req.body);

        return res
            .status(201)
            .location(`/api/bookings/${booking.id}`)
            .json(booking);
    } catch (error) {
        console.error('Error creating booking:', error);
        if (error.code === 'VALIDATION_ERROR' || error.name === 'ValidationError') {
            return sendBookingValidationError(res, error);
        }
        if (error.code === 11000) {
            return sendApiError(
                res,
                409,
                'CONFLICT',
                'A booking with this reference already exists.'
            );
        }
        return sendInternalBookingError(res);
    }
};

const updateBookingHandler = async (req, res) => {
    try {
        const booking = await findMutableBooking(req, res);
        if (!booking) {
            return undefined;
        }

        const changes = await validateBookingPayload(req.body, {
            booking,
            rejectUnknownFields: true
        });
        const updatedBooking = await updateBooking(booking.id, {
            ticketClass: changes.ticketClass,
            selectedDay: changes.selectedDay,
            passengers: changes.passengers
        });

        if (!updatedBooking) {
            return sendApiError(res, 404, 'NOT_FOUND', 'Booking not found.');
        }
        return res.status(200).json(updatedBooking);
    } catch (error) {
        console.error('Error updating booking:', error);
        if (error.code === 'VALIDATION_ERROR' || error.name === 'ValidationError') {
            return sendBookingValidationError(res, error);
        }
        return sendInternalBookingError(res);
    }
};

const deleteBookingHandler = async (req, res) => {
    try {
        const booking = await findMutableBooking(req, res);
        if (!booking) {
            return undefined;
        }

        const deleted = await deleteBooking(booking.id);
        if (!deleted) {
            return sendApiError(res, 404, 'NOT_FOUND', 'Booking not found.');
        }
        return res.status(204).end();
    } catch (error) {
        console.error('Error deleting booking:', error);
        return sendInternalBookingError(res);
    }
};

const bookingFormPage = async (req, res) => {
    try {
        const db = getDb();
        const scheduleId = req.params.scheduleId || req.query.scheduleId;

        if (!scheduleId) {
            const schedules = await db.collection('schedules')
                .find({ status: true })
                .sort({ id: 1 })
                .toArray();
            const tripIds = [...new Set(schedules.map((schedule) => schedule.tripId))];
            const trips = await db.collection('trips')
                .find({ id: { $in: tripIds } })
                .toArray();
            const tripsById = new Map(trips.map((trip) => [trip.id, trip]));

            return res.render('bookings/new', {
                title: 'New Booking',
                schedules: schedules.map((schedule) => ({
                    ...schedule,
                    tripName: tripsById.get(schedule.tripId)?.name || schedule.tripId
                }))
            });
        }

        const schedule = await db.collection('schedules').findOne({ id: Number(scheduleId) });

        if (!schedule) {
            return res.status(404).render('errors/404', { title: 'Schedule Not Found' });
        }

        const trip = await db.collection('trips').findOne({ id: schedule.tripId });
        if (!trip) {
            return res.status(404).render('errors/404', { title: 'Trip Not Found' });
        }

        const ticketClasses = await db.collection('ticketClasses').find({}).toArray();
        const ticketOptions = ticketClasses.map((ticketClass) => ({
            class: ticketClass.class,
            name: ticketClass.name,
            price: trip.distance * ticketClass.pricePerKm,
            amenities: ticketClass.amenities,
            description: ticketClass.description
        }));

        return res.render('trips/book', {
            title: 'Book Trip',
            schedule,
            ticketOptions
        });
    } catch (error) {
        console.error('Error loading booking form:', error);
        return res.status(500).render('errors/500', {
            title: 'Unable to Load Booking',
            error: 'Unable to load the booking form.',
            stack: ''
        });
    }
};

const processBookingRequest = async (req, res) => {
    try {
        const db = getDb();
        const body = isPlainObject(req.body) ? req.body : {};
        const scheduleIdValue = typeof body.scheduleId === 'string'
            ? body.scheduleId.trim()
            : '';
        const numericScheduleId = Number(scheduleIdValue);

        const schedule = Number.isSafeInteger(numericScheduleId)
            ? await db.collection('schedules').findOne({ id: numericScheduleId })
            : null;

        if (!schedule || !schedule.status) {
            return res.status(400).type('text').send(
                'The selected schedule is unavailable.'
            );
        }

        const selectedDay = typeof body.selectedDay === 'string'
            ? body.selectedDay.trim().toLowerCase()
            : '';

        if (!schedule.daysOfWeek.includes(selectedDay)) {
            return res.status(400).type('text').send(
                'The selected day is not available for this schedule.'
            );
        }

        const ticketClasses = await getTicketClassesForDay(selectedDay);

        const selectedClass = ticketClasses.find(
            (ticket) => ticket.class === body.ticketClass
        );

        if (!selectedClass || !selectedClass.available) {
            return res.status(400).type('text').send(
                'The selected ticket class is unavailable for this day.'
            );
        }

        const booking = await createValidatedBooking(body);

        return res.redirect(`/trips/confirmation/${booking.id}`);
    } catch (error) {
        console.error('Error creating booking:', error);
        const isValidationError = error.code === 'VALIDATION_ERROR'
            || error.name === 'ValidationError';
        const status = isValidationError ? 400 : error.code === 11000 ? 409 : 500;
        const message = isValidationError
            ? 'The booking details are invalid. Please check the passenger and trip information.'
            : status === 409
                ? 'A booking with this reference already exists. Please submit again.'
                : 'Unable to save your booking right now. Please try again later.';

        return res.status(status).type('text').send(message);
    }
};

const bookingPage = async (req, res) => {
    try {
        const { bookingId } = req.params;
        const booking = await getBookingById(bookingId);

        if (!booking) {
            return res.status(404).render('errors/404', { title: 'Booking Not Found' });
        }

        return res.render('trips/confirm', {
            title: 'Trip Booking',
            booking
        });
    } catch (error) {
        console.error('Error fetching booking:', error);
        return res.status(500).render('errors/500', {
            title: 'Unable to Load Booking',
            error: 'Unable to retrieve this booking.',
            stack: ''
        });
    }
};

const bookingsAdminPage = (req, res) => {
    return res.render('bookings', {
        title: 'Bookings Admin',
        ticketClasses: BOOKING_TICKET_CLASSES
    });
};

const getMyBookings = async (req, res) => {
    try {
        const bookings = await getBookingsByPassengerEmail(req.user.email);
        return res.status(200).json(bookings);
    } catch (error) {
        console.error('Error fetching my bookings:', error);
        return res.status(500).json({
            error: {
                code: 'INTERNAL_ERROR',
                message: 'Something went wrong. Please try again later.'
            }
        });
    }
};

export {
    bookingPage,
    bookingFormPage,
    bookingsAdminPage,
    createBookingHandler,
    updateBookingHandler,
    deleteBookingHandler,
    getBookingByIdHandler,
    getAllBookings,
    processBookingRequest,
    getMyBookings
};
