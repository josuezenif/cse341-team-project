import Trips from "./schemas/trips.js";

const getAllTrips = async () => {
    const allTrips = Trips.find({}).lean();
    return allTrips;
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
