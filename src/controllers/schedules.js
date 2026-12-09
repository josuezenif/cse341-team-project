import {getSchedulesByTripId} from "../models/schedules.js";


const getSchedulesForTrip = async(req,res) =>{
    try {
        const tripId = req.params.id;

        //console.log(tripId);

        const allSchedules = await getSchedulesByTripId(tripId);

        if (!allSchedules) {
            return res.status(404).json({
            error: "Schedules not found",
            });
        }

        return res.status(200).json(allSchedules);
    } catch (error) {
        console.error("Error fetching schedules:", error);

        return res.status(500).json({
        error: "Failed to fetch schedules",
    });
    }
};

const getSchedulesForTripAndMonth = async(req,res) =>{
    try {
        const allowedMonthFields = [ 1,2,3,4,5,6,7,8,9,10,11,12 ];

        const tripId = req.params.id;
        const month = Number(req.query.month);

        const filter = {tripId:tripId}

        if (month && !allowedMonthFields.includes(month)) {
          return res.status(400).json({ // makes sure that other than allowed sort options means bad request
            errors: [{ field: 'sort', message: 'role option is not supported.' }]
          });
        }

        if(month && month !== null){
            filter.operatingMonths = month;
        }

        const monthSchedules = await getSchedulesByTripId(filter);

        if (!monthSchedules) {
            return res.status(404).json({
            error: "Schedules not found",
            });
        }

        return res.status(200).json(monthSchedules);        
    } catch (error) {
        console.error("Error fetching schedules:", error);

        return res.status(500).json({
        error: "Failed to fetch schedules",
    });
    }
};

export {getSchedulesForTrip, getSchedulesForTripAndMonth};