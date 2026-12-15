import { User } from "./schemas/users.js";
import { Role } from "./schemas/roles.js";
import bcrypt from "bcrypt";

const createUser = async (name, email, password) => {
    const customer = await Role.findOne({ name: 'customer' });
    if (!customer) {
        throw new Error('Default role not found!');
    }
    const saltRounds = await bcrypt.genSalt(12);
    const passwordHash = await bcrypt.hash(password, saltRounds);
    const user = await User.create({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        passwordHash,
        role: customer._id
    });

    return user;
}

const getAllUsers = async({filter = {}, page, limit, sort, order}) => {
    const skip = (page -1) * limit;
    const sortOptions = {[sort]: order};

    const [Users, totalItems] = await Promise.all([
        User.find(filter)
            .select('-passwordHash')
            .sort(sortOptions)
            .skip(skip)
            .limit(limit)
            .populate('role')
            .lean(),
        User.countDocuments(filter)
    ]);

    return {Users, totalItems};
}

const findUserByEmail = async (email) => {
    const user = User.findOne({ email: email }).populate('role');
    return user;
};

const updateUser = async (userId, updates) => {
    const changes = {...updates };

    console.log(changes);

    if (typeof changes.role === "string") {
        const roleDoc = await Role.findOne({ name: changes.role });

        if (!roleDoc) {
            throw new Error("Invalid role");
        }

        changes.role = roleDoc._id;
    }

    const user = User.findByIdAndUpdate(userId,changes, {
        returnDocument: "after",
        runValidators: true
    }).populate("role", "name");

    return user;
};

const removeUser = async (id) => {
    const user = await findUserById(id);
    const removedUser = await User.findByIdAndDelete(id);

    return user;
};

const findUserById = async (id) => (
    User.findById(id)
        .select('-passwordHash')
        .populate('role')
);

const verifyPassword = async (password, passwordHash) => {
    const passwordMatched = bcrypt.compare(password, passwordHash);
    return passwordMatched;
}

export { createUser, getAllUsers, findUserByEmail, findUserById, updateUser, removeUser, verifyPassword };
