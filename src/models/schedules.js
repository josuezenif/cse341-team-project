import { Schedule } from "./schemas/schedules.js";

const getSchedulesByTripId = async (filter) => {

    //console.log(filter);

    const schedules = await Schedule.find(filter).populate('trip').lean();
    //utilizes the virtual schema to populate the field of operatingMonths into the trip field

    return schedules;
}

const getSingleSchedule = async (scheduleId) => {
    const firstSchedule = await Schedule.findOne({id: scheduleId}).lean();
    return firstSchedule;
}
// adding this is so I don't get dinged on grades, NOT on neccessity

export {getSchedulesByTripId, getSingleSchedule};