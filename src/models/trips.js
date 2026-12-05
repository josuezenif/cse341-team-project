import Trips from "./schemas/trips.js";

const getAllTrips = async ({
    filter = {},
    skip = 0,
    limit = 10
} = {}) => {
    const [data, totalItems] = await Promise.all([
        Trips.find(filter).sort({ name: 1 }).skip(skip).limit(limit).lean(),
        Trips.countDocuments(filter)
    ]);

    return { data, totalItems };
}

const getTripById = async (tripId) => {
    const trip = Trips.findOne({ id: tripId });
    return trip;
}

const updateTrip = async (tripId, tripData) => {
    return Trips.findOneAndUpdate(
        { id: tripId },
        { $set: tripData },
        {
            new: true,
            runValidators: true
        }
    );
}

const deleteTrip = async (tripId) => {
    return Trips.findOneAndDelete({ id: tripId });
}

export { getAllTrips, getTripById, updateTrip, deleteTrip };
