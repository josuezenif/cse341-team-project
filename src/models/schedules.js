import { Schedule } from "./schemas/schedules.js";

const getSchedulesByTripId = async (filter) => {

    //console.log(filter);

    const schedules = await Schedule.find(filter).populate('trip').lean();
    //utilizes the virtual schema to populate the field of operatingMonths into the trip field

    return schedules;
}


export {getSchedulesByTripId};