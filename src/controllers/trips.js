import { deleteTrip, getAllTrips, getTripById, updateTrip } from "../models/trips.js";
import { getDb } from "../db/connect.js";

const getAllTripsHandler = async (req, res) => {
    try {
        const pageValue = req.query.page || '1';
        const limitValue = req.query.limit || '10';
        const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
        const region = typeof req.query.region === 'string' ? req.query.region.trim() : '';
        const season = typeof req.query.season === 'string' ? req.query.season.trim() : '';
        const sortValue = req.query.sort ?? 'name';
        const allowedSortFields = new Set(['name', 'region', 'bestSeason']);
      
        if (!/^\d+$/.test(pageValue) || Number(pageValue) < 1) {
            return res.status(400).json({ error: 'The page parameter must be a positive integer.' });
        }
        if (!/^\d+$/.test(limitValue) || Number(limitValue) < 1 || Number(limitValue) > 100) {
            return res.status(400).json({ error: 'The limit parameter must be an integer from 1 to 100.' });
        }
        if (!allowedSortFields.has(sortValue)) {
            return res.status(400).json({ error: 'The sort parameter must be name, region, or bestSeason.' });
        }
        if (req.query.order && !['asc', 'desc'].includes(req.query.order)) {
            return res.status(400).json({ error: 'The order parameter must be either asc or desc.' });
        }

        const page = Number(pageValue);
        const limit = Number(limitValue);
        const skip = (page - 1) * limit;
        const filter = {};
      
        if (region && region !== 'all') filter.region = region;
        if (season && season !== 'all') filter.bestSeason = season;
        if (q) {
            const escapedQuery = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const pattern = new RegExp(escapedQuery, 'i');
            filter.$or = [{ name: pattern }, { description: pattern }];
        }
        const direction = req.query.order === 'desc' ? -1 : 1;
        const result = await getAllTrips({
            filter,
            skip,
            limit,
            sort: { [sortValue]: direction }
        });
        const totalPages = Math.ceil(result.totalItems / limit);

        return res.status(200).json({
            data: result.data,
            pagination: {
                totalItems: result.totalItems,
                totalPages,
                currentPage: page,
                limit,
                search: q,
                region: region || 'all',
                season: season || 'all',
                sort: sortValue,
                order: req.query.order === 'desc' ? 'desc' : 'asc'
            }
        });
    }

    catch (error) {
        return res.status(500).json({ message: "Internal service error! Couldn't retrieve trips!" });
    }
}

const getTripByIdHandler = async (req, res) => {
    try {
        const id = req.params._id;
        const trip = await getTripById(id);

        if (!trip) {
            return res.status(404).json({ message: "Trip not found given id!" });
        }

        return res.status(200).json(trip);
    }

    catch (error) {
        return res.status(500).json({ message: "Internal service error! Couldn't retrieve specified trip!" });
    }
}

async function getTripDetails(req, res, next) {
    try {
        const tripId = req.params.id;
        const trip = await getTripById(tripId);

        if (!trip) {
            return res.status(404).render('errors/404', {
                title: 'Page Not Found',
                error: 'Trip not found'
            });
        }

        const details = typeof trip.toObject === 'function' ? trip.toObject() : trip;
        details.schedules = await getDb().collection('schedules').find({ tripId }).toArray();

        return res.render('trips/details', {
            title: 'Trip Details',
            details
        });
    } catch (error) {
        console.error('Error rendering trip details:', error);
        return next(error);
    }
};

async function getTripsList(req, res) {
    const db = await getDb();
    const [regions, seasons] = await Promise.all([
        db.collection('trips').distinct('region'),
        db.collection('trips').distinct('bestSeason')
    ]);
    res.render('trips/list', {
        title: 'Scenic Train Trips',
        regions,
        seasons
    });
};

async function tripsAdminPage (req, res) {
    return res.render('trips/admin', {
        title: 'Trip Admin'
    });
}


async function updateTripHandler(req, res) {
    try {
        const tripId = req.params.id;

        const allowedFields = [
            'name',
            'description',
            'imageUrl',
            'region',
            'duration',
            'distance',
            'bestSeason',
            'startStation',
            'endStation',
            'highlights',
            'operatingMonths'
        ];

        const tripData = {};

        for (const field of allowedFields) {
            if (req.body[field] !== undefined) {
                tripData[field] = req.body[field];
            }
        }

        const { scheduleIds } = req.body;

        if (scheduleIds !== undefined && !Array.isArray(scheduleIds)) {
            return res.status(400).json({
                message: 'Schedule IDs must be an array.'
            });
        }

        if (Object.keys(tripData).length === 0 && scheduleIds === undefined) {
            return res.status(400).json({
                message: 'No valid fields provided for update.'
            });
        }

        const existingTrip = await getTripById(tripId);

        if (!existingTrip) {
            return res.status(404).json({
                message: 'Trip not found.'
            });
        }

        const db = await getDb();

        if (scheduleIds !== undefined) {
            const numericScheduleIds = scheduleIds.map(Number);

            if (
                numericScheduleIds.some((id) => !Number.isInteger(id)) ||
                new Set(numericScheduleIds).size !== numericScheduleIds.length
            ) {
                return res.status(400).json({
                    message: 'Invalid or duplicate schedule IDs.'
                });
            }

            const scheduleCollection = db.collection('schedules');
            const bookingCollection = db.collection('bookings');

            const [selectedSchedules, currentSchedules] = await Promise.all([
                scheduleCollection.find({
                    id: { $in: numericScheduleIds }
                }).toArray(),

                scheduleCollection.find({
                    tripId
                }).toArray()
            ]);

            if (selectedSchedules.length !== numericScheduleIds.length) {
                return res.status(400).json({
                    message: 'One or more selected schedules do not exist.'
                });
            }

            const selectedIds = new Set(numericScheduleIds);

            const changedSchedules = [
                ...currentSchedules.filter(
                    (schedule) => !selectedIds.has(schedule.id)
                ),
                ...selectedSchedules.filter(
                    (schedule) => schedule.tripId !== tripId
                )
            ];

            const changedScheduleIds = [
                ...new Set(changedSchedules.map(
                    (schedule) => String(schedule.id)
                ))
            ];

            if (changedScheduleIds.length > 0) {
                const existingBooking = await bookingCollection.findOne({
                    scheduleId: { $in: changedScheduleIds }
                });

                if (existingBooking) {
                    return res.status(409).json({
                        message: 'Cannot change schedule associations because one or more schedules have existing bookings.'
                    });
                }
            }
        }

        if (Object.keys(tripData).length > 0) {
            await updateTrip(tripId, tripData);
        }

        if (scheduleIds !== undefined) {
            const numericScheduleIds = scheduleIds.map(Number);
            const scheduleCollection = db.collection('schedules');

            await scheduleCollection.updateMany(
                {
                    tripId,
                    id: { $nin: numericScheduleIds }
                },
                {
                    $unset: { tripId: '' }
                }
            );

            if (numericScheduleIds.length > 0) {
                await scheduleCollection.updateMany(
                    {
                        id: { $in: numericScheduleIds }
                    },
                    {
                        $set: { tripId }
                    }
                );
            }
        }

        const updatedTrip = await getTripById(tripId);

        return res.status(200).json({
            message: 'Trip updated successfully.',
            trip: updatedTrip
        });

    } catch (error) {
        console.error('Error updating trip:', error);

        return res.status(500).json({
            message: 'Could not update trip.'
        });
    }
}


async function deleteTripHandler(req, res) {
    try {
        const tripId = req.params.id;
        const db = await getDb();

        const [existingTrip, existingSchedule, existingBooking] = await Promise.all([
            getTripById(tripId),
            db.collection('schedules').findOne({ tripId }),
            db.collection('bookings').findOne({ tripId })
        ]);

        if (!existingTrip) {
            return res.status(404).json({
                message: 'Trip not found.'
            });
        }

        if (existingSchedule || existingBooking) {
            return res.status(409).json({
                message: 'Cannot delete a trip with associated schedules or bookings.'
            });
        }

        await deleteTrip(tripId);

        return res.status(200).json({
            message: 'Trip deleted successfully.'
        });

    } catch (error) {
        console.error('Error deleting trip:', error);

        return res.status(500).json({
            message: 'Could not delete trip.'
        });
    }
}


async function getAllSchedulesHandler(req, res) {
    try {
        const db = await getDb();
        const schedules = await db.collection('schedules')
            .find({})
            .sort({ id: 1 })
            .toArray();

        return res.status(200).json(schedules);
    } catch (error) {
        console.error('Error fetching schedules:', error);

        return res.status(500).json({
            message: 'Could not retrieve schedules.'
        });
    }
}



export { getAllTripsHandler, getTripByIdHandler, getTripDetails, getTripsList, tripsAdminPage, updateTripHandler, deleteTripHandler, getAllSchedulesHandler }
;