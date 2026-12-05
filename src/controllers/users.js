import { createUser, findUserByEmail, findUserById, getAllUsers, updateUser, removeUser, verifyPassword } from '../models/users.js';
import { userDashboardUrl, isAdmin } from '../middleware/auth.js';

const passwordMeetsRequirements = (password) => (
    typeof password === 'string'
    && password.length >= 8
    && /[a-z]/.test(password)
    && /[A-Z]/.test(password)
    && /\d/.test(password)
);

const parsePositiveInteger = (value, defaultValue) => {
  if (value === undefined) {
    return defaultValue;
  }
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) { //checks if the page number is negative or NaN
    return null; // if so, return null/nadda/zlich/nothing
  }
  return parsed;
};

const parsePage = (inputPage,inputLimit,inputSort,inputOrder) => {
    //console.log(sortingFields);

    const page = parsePositiveInteger(inputPage, 1); // 1 is default value
    const requestedLimit = parsePositiveInteger(inputLimit, 10); // 10 is default value

    const limit = requestedLimit; // this is set for brevity of pagination message
    
    const sort = inputSort || 'name'; 
    // since above if statement didn't flash, this gets the sort query parameter
    const order = inputOrder === 'desc' ? -1 : 1;
    // this gets the same, but for the order value, if desc set -1; else set 1 [asc]

    return {page, limit, sort, order};
};

const renderRegisterPage = (req, res) => {
    if (req.user) {
        return res.redirect(userDashboardUrl(req.user));
    }
    return res.render('register', {
        title: 'Register to create an account!',
        error: null,
        formData: { name: '', email: '' }
    });
};

const renderLoginPage = (req, res) => {
    if (req.user) {
        return res.redirect(userDashboardUrl(req.user));
    }
    return res.render('login', {
        title: 'Login to account',
        message: req.query.message,
        error: null
    });
};

const register = async (req, res) => {
    const body = req.body || {};
    const formData = {
        name: typeof body.name === 'string' ? body.name.trim() : '',
        email: typeof body.email === 'string' ? body.email.trim() : ''
    };
    const password = typeof body.password === 'string' ? body.password : '';

    if (!formData.name || !formData.email || !password) {
        return res.status(400).render('register', {
            title: 'Register to create an account!',
            error: 'Name, email, and password are required.',
            formData
        });
    }

    if (!passwordMeetsRequirements(password)) {
        return res.status(400).render('register', {
            title: 'Register to create an account!',
            error: 'Password must be at least 8 characters and include an uppercase letter, a lowercase letter, and a number.',
            formData
        });
    }

    try {
        await createUser(formData.name, formData.email, password);
        return res.redirect('/login?message=Account%20created%20successfully.%20Please%20sign%20in.');
    } catch (error) {
        console.error('There was an error registering a user:', error);
        return res.status(400).render('register', {
            title: 'Register to create an account!',
            error: error.code === 11000
                ? 'An account with that email already exists.'
                : 'Unable to create your account. Please check your details and try again.',
            formData
        });
    }
};

const login = async (req, res, next) => {
    const body = req.body || {};
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!email || !password) {
        return res.status(400).render('login', {
            title: 'Login to account',
            message: null,
            error: 'Email and password are required.'
        });
    }

    try {
        const user = await findUserByEmail(email);
        const passwordMatches = user
            ? await verifyPassword(password, user.passwordHash)
            : false;

        if (!passwordMatches) {
            return res.status(401).render('login', {
                title: 'Login to account',
                message: null,
                error: 'Invalid email or password.'
            });
        }

        return req.session.regenerate((error) => {
            if (error) {
                return next(error);
            }
            req.session.user = { id: user._id.toString() };
            return req.session.save((saveError) => {
                if (saveError) {
                    return next(saveError);
                }
                return res.redirect(userDashboardUrl({ role: user.role.name }));
            });
        });
    } catch (error) {
        return next(error);
    }
};

const logout = (req, res, next) => {
    if (!req.session) {
        return res.redirect('/login');
    }
    return req.session.destroy((error) => {
        if (error) {
            return next(error);
        }
        res.clearCookie('connect.sid');
        return res.redirect('/login');
    });
};

const renderAdminDashboard = (req, res) => {
    return res.render('admin-dashboard', {
        title: 'Admin Dashboard',
        displayName: req.user.displayName?.trim() || req.user.email
    });
};

const userDashboardPage = (req, res) => {
    if (isAdmin(req.user)) {
        return res.redirect('/admin-dashboard');
    }
    return res.render('dashboard', {
        title: 'Dashboard',
        displayName: req.user.displayName?.trim() || req.user.email,
    });
};

const usersAdminPage = (req, res) => {
    return res.render('users-admin', {
        title: 'User Admin',
        displayName: req.user.displayName?.trim(),
        email: req.user.email,
        role: req.user.role
    });
};

const getMyUser = async (req, res) => {
    try {
        const userId = req.user.id;
        const user = await findUserById(userId);
        return res.status(200).json(user);
    } catch (error) {
        console.error('Error fetching my user details:', error);
        return res.status(500).json({
            error: {
                code: 'INTERNAL_ERROR',
                message: 'Something went wrong. Please try again later.'
            }
        });
    }
};

const searchTerm = (userDetails,query,role) => {
    const allowedFilterFields = ['admin','customer'];

    const filterOption = role.trim().toLowerCase();
    const searchText = query.trim().toLowerCase();

    console.log(searchText);
    
    if (filterOption && !allowedFilterFields.includes(filterOption)) {
        return res.status(400).json({ // makes sure that other than allowed sort options means bad request
          errors: [{ field: 'role', message: 'role option is not supported.' }]
        })
    };
    
    const outputFilter = filterOption;

    if (!searchText || searchText.length > 50) {
        return res.status(400).json({
          errors: [{ field: 'q', message: 'Search text must be between 1 and 50 characters.' }]
        });
    }

    const filteredQuery = searchText.toLowerCase().includes(outputfilter);

    //return tempValue;
};

const getSearch = async(req,res) => {
    const values = req.query;
    const qValue = req.query.q;
    const role = req.query.role;

    console.log(qValue);
    console.log(role);
    
    const queriedPage = req.query.page;
    const queriedLimit = req.query.limit; 
    const queriedSort = req.query.sort;
    const queriedOrder = req.query.order; 
    const {page,limit,sort,order} = parsePage(queriedPage,queriedLimit,queriedSort,queriedOrder);

    const {Users, totalItems} = await getAllUsers({filter: {}, page, limit, sort, order});

    const totalPaged = Math.ceil(totalItems / limit);

    return res.status(200).json({
          data: values,
          pagination: {
            page,
            limit,
            totalItems, 
            totalPages: Math.ceil(totalItems / limit), // finds the amount of pages available
            hasNextPage: page * limit < totalItems, // figures out index of next page, and provides true/false
            hasPreviousPage: page > 1 // figures out if there is a page before, and provides true/false
          }
});

};

const getUsersList = async (req, res) => {
    try {
        const allowedSortFields = [ 'name', 'email', 'role' ];

        const queriedPage = req.query.page;
        const queriedLimit = req.query.limit; 
        const queriedSort = req.query.sort;
        const queriedOrder = req.query.order; 

        const {page,limit,sort,order} = parsePage(queriedPage,queriedLimit,queriedSort,queriedOrder);

        if (!page || !limit || limit > 20) { 
                // if no page or limit, or the limit/page is more than 20
                return res.status(400).json({ // bad request
                errors: [{ field: 'pagination', message: 'page and limit must be valid positive numbers. Maximum limit is 20.' }]
            });
        }

        if (sort && !allowedSortFields.includes(sort)) {
          return res.status(400).json({ // makes sure that other than allowed sort options means bad request
            errors: [{ field: 'sort', message: 'sort option is not supported.' }]
          });
        }

        const {Users, totalItems} = await getAllUsers({filter: {}, page, limit, sort, order});

        const totalPaged = Math.ceil(totalItems / limit);

        if(page > totalPaged){
          return res.status(400).json({ // bad request
            errors: [{ field: 'pagination', message: `page must be valid page numbers. Maximum limit is ${totalPaged}` }]
          });  
        }

        return res.status(200).json({
          data: Users,
          pagination: {
            page,
            limit,
            totalItems, 
            totalPages: Math.ceil(totalItems / limit), // finds the amount of pages available
            hasNextPage: page * limit < totalItems, // figures out index of next page, and provides true/false
            hasPreviousPage: page > 1 // figures out if there is a page before, and provides true/false
          }
        });
    } catch (error) {
        console.error('Error fetching my user details:', error);
        return res.status(500).json({
            error: {
                code: 'INTERNAL_ERROR',
                message: 'Something went wrong. Please try again later.'
            }
        });
    }
};

const UpdateUserHandler = async (req, res) => {
    try {
        let id = '';

        if (req.user.role !== 'admin') {
            id = req.user.id;
            console.log(`User update: ${id}`);
        } else {
            id = req.params.id;
            console.log(`Admin update: ${id}`)
        }
        
        const userIds = await findUserById(id);
        const _id = userIds._id;

        // console.log(_id.toString()); // used for testing if the User id collection worked or not

        if (!id === _id.toString()) {// if no id is present in current users, error 404 is sent
            return res.status(404).json({ error: "User not found." });
        }

        const body = req.body ?? {};
        const updates = {};

        if (typeof body.name === "string" && body.name.trim()) {
            updates.name = body.name.trim();
        }

        if (typeof body.email === "string" && body.email.trim()) {
            updates.email = body.email.trim().toLowerCase();
        }

        if (typeof body.role === "string" && body.role.trim()) {
            if (req.user.role !== 'admin' && body.role.trim() === 'admin') {
                return res.status(403).json({
                    error: "User is not authorized for this action.",
                });
            }
            else { updates.role = body.role.trim(); }// forces customers to require admin to change their role
        }

        if (typeof body.password === "string" && body.password.trim()) {
            if (!passwordMeetsRequirements(body.password)) {
                return res.status(400).json({
                    error: "Password must be at least 8 characters and include an uppercase letter, a lowercase letter, and a number.",
                });
            }
            updates.password = body.password;
        }

        if (Object.keys(updates).length === 0) {
            return res.status(400).json({ error: "No changes provided." });
        }

        // Add your authorization check here: verify req.user can edit this user ID.
        const user = await updateUser(_id, updates);

        return res.status(200).json({ user });

    } catch (error) {
        console.error("Error updating user:", error);

        if (error.code === 11000) {
            return res.status(409).json({ error: "That email is already in use." });
        }

        return res.status(400).json({ error: "Unable to update user." });
    }
};

const removeUserHandler = async (req, res) => {
    let id = '';

    if (req.user.role !== 'admin') {
        id = req.user.id;
        console.log(`User delete: ${id}`);
    } else {
        id = req.params.id;
        console.log(`Admin delete: ${id}`)
    }

    const userIds = await findUserById(id);
    const _id = userIds._id;

    // console.log(_id.toString()); // used for testing if the User id collection worked or not
    
    if (!id === _id.toString()) {// if no id is present in current users, error 404 is sent
        return res.status(404).json({ error: "User not found." });
    }

    const deletedUser = await removeUser(id);

    return res.status(204).json(deletedUser);

};

export {
    renderRegisterPage,
    renderLoginPage,
    renderAdminDashboard,
    userDashboardPage,
    usersAdminPage,
    register,
    login,
    logout,
    getMyUser,
    getUsersList,
    UpdateUserHandler,
    removeUserHandler,
    getSearch
};
