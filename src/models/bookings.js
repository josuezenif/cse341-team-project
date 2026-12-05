import bookings from './schemas/bookings.js';

const createBooking = async (bookingData) => {
    const normalizedBooking = {
        ...bookingData,
        passengers: Array.isArray(bookingData.passengers)
            ? bookingData.passengers.map((passenger) => ({
                ...passenger,
                email: typeof passenger.email === 'string'
                    ? passenger.email.trim().toLowerCase()
                    : passenger.email
            }))
            : bookingData.passengers
    };
    const booking = new bookings(normalizedBooking);
    return booking.save();
};

const updateBooking = async (id, changes) => bookings
    .findOneAndUpdate(
        { id },
        { $set: changes },
        { returnDocument: 'after', runValidators: true }
    )
    .select('-_id')
    .lean();

const deleteBooking = async (id) => {
    const deletedBooking = await bookings.findOneAndDelete({ id }).select('_id').lean();
    return Boolean(deletedBooking);
};

const getAllBookings = async () => bookings.find({}).select('-_id').lean();

const getBookingsPage = async ({ page, limit, ticketClass, startDate, endDate }) => {
    const filter = {};
    if (ticketClass) {
        filter.ticketClass = ticketClass;
    }
    if (startDate || endDate) {
        filter.createdAt = {};
        if (startDate) {
            filter.createdAt.$gte = startDate;
        }
        if (endDate) {
            filter.createdAt.$lt = new Date(endDate.getTime() + 24 * 60 * 60 * 1000);
        }
    }

    const [bookingPage, totalItems] = await Promise.all([
        bookings.find(filter)
            .select('-_id')
            .sort({ createdAt: -1, _id: -1 })
            .skip((page - 1) * limit)
            .limit(limit)
            .lean(),
        bookings.countDocuments(filter)
    ]);

    return { bookings: bookingPage, totalItems };
};

const getBookingById = async (id) => bookings.findOne({ id }).select('-_id').lean();

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const passengerEmailRegex = (email) => (
    new RegExp(`^\\s*${escapeRegex(email.trim().toLowerCase())}\\s*$`, 'i')
);

const bookingBelongsToPassenger = async (id, email) => {
    if (typeof email !== 'string') {
        return false;
    }

    return Boolean(await bookings.exists({
        id,
        'passengers.email': passengerEmailRegex(email)
    }));
};

const getBookingsByPassengerEmail = async (email) => bookings
    .find({
        'passengers.email': passengerEmailRegex(email)
    })
    .select({
        _id: 0,
        id: 1,
        'passengers.firstName': 1,
        'passengers.lastName': 1,
        'passengers.email': 1,
        scheduleId: 1,
        tripId: 1,
        ticketClass: 1,
        selectedDay: 1,
        createdAt: 1
    })
    .sort({ createdAt: -1 })
    .lean();

export {
    createBooking,
    updateBooking,
    deleteBooking,
    getAllBookings,
    getBookingsPage,
    getBookingById,
    bookingBelongsToPassenger,
    getBookingsByPassengerEmail
};
