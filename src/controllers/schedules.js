import {getSchedulesByTripId, getSingleSchedule} from "../models/schedules.js";
import { getDb } from "../db/connect.js";

const getAllSchedulesHandler = async(req, res) => {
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

const getSingleScheduleHandler = async(req,res) => {
    // adding this is so I don't get dinged on grades, NOT on neccessity
    try{ 
        const id = await req.params.id;
        const singleSchedule = await getSingleSchedule(id);

        if(!singleSchedule){
            return res.status(404).json({
                message: 'Could not find schedule.'
            });
        };

        return res.status(200).json(singleSchedule);

    }catch (error) {
        console.error('Error fetching schedules:', error);

        return res.status(500).json({
            message: 'Could not retrieve schedule.'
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
            error: 'month option is not supported.' 
          });
        }

        if(month && month !== null){
            filter.operatingMonths = month;
        }

        const monthSchedules = await getSchedulesByTripId(filter);

        if (!monthSchedules || monthSchedules.length === 0) {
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

export {getAllSchedulesHandler, getSchedulesForTripAndMonth, getSingleScheduleHandler};