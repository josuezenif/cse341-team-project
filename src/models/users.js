import { User } from "./schemas/users.js";
import { Role } from "./schemas/roles.js";
import bcrypt from "bcrypt";

const createUser = async (name, email, password) => {
    const customer = await Role.findOne({ name: 'customer' });
    if (!customer) {
        throw new Error('Default role not found!');
    }
    // console.log(password);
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

const getAllUsers = async() => {
    const user = User.find({}).populate('role').lean();
    return user;
}

const findUserByEmail = async (email) => {
    const user = User.findOne({ email: email }).populate('role');
    return user;
};

const updateUser = async (name, email, role, password) => {
    const {originUserId, originName, originEmail, originPasswordHash, originRole} = findUserByEmail(email);

    console.log(originUserId);
    console.log(originName);
    console.log(originEmail);
    console.log(originPasswordHash);
    console.log(originRole);

    // console.log(password);
    const saltRounds = await bcrypt.genSalt(12);
    const passwordHash = await bcrypt.hash(password, saltRounds);

    if(name === originName || ''){ name = originName}

    if(email === originEmail || ''){ email = originEmail}

    if(passwordHash === originPasswordHash || ''){passwordHash = originPasswordHash}

    if(role === originRole || ''){role = originRole}

    const user = await User.findByIdAndUpdate(originUserId, {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        passwordHash,
        role: customer._id
    })

    return user;
};

const removeUser = async (id) => User.findByIdAndDelete(id);

const findUserById = async (id) => User.findById(id).populate('role');

const verifyPassword = async (password, passwordHash) => {
    const passwordMatched = bcrypt.compare(password, passwordHash);
    return passwordMatched;
}

export { createUser, getAllUsers, findUserByEmail, findUserById, updateUser, removeUser, verifyPassword };