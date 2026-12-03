import express from 'express';
import Path from 'path';
import { fileURLToPath } from 'url';
import swaggerJsdoc from 'swagger-jsdoc';
import swaggerUi from 'swagger-ui-express';
import pkg from './package.json' with { type: 'json' };
import globalMiddleware from './src/middleware/global.js';
import routes from './src/routes/router.js';
import session from 'express-session';
import { loadSessionUser, setUserLocals } from './src/middleware/auth.js';
import { BOOKING_TICKET_CLASSES } from './src/models/booking-constants.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = Path.dirname(__filename);

const SESSION_SECRET = process.env.SESSION_SECRET;

const app = express();
if (process.env.RENDER) {
    app.set('trust proxy', 1);
}

// Set up session management
app.use(session({
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: {
        maxAge: 60 * 60 * 1000,
        httpOnly: true,
        sameSite: 'lax',
        secure: Boolean(process.env.RENDER)
    }
}));

app.use(loadSessionUser);
app.use(setUserLocals);

// Add version info to res.locals for access in templates.
app.use((req, res, next) => {
    res.locals.appVersion = pkg.version;
    next();
});

// Configure static files and EJS templates.
app.use(express.static(Path.join(__dirname, 'public')));
app.set('view engine', 'ejs');
app.set('views', Path.join(__dirname, 'src/views'));

const swaggerDocument = swaggerJsdoc({
    definition: {
        openapi: '3.0.0',
        info: {
            title: 'Kizuna Rail API',
            version: pkg.version
        }
    },
    apis: [Path.join(__dirname, 'src/routes/api-routes.js')]
});
swaggerDocument.components.schemas.BookingTicketClass.enum = BOOKING_TICKET_CLASSES;
swaggerDocument.paths['/api/bookings'].get.responses['400']
    .content['application/json'].examples.invalidTicketClass.value.error.message =
        `ticketClass must be one of: ${BOOKING_TICKET_CLASSES.join(', ')}.`;
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));

// Parse JSON and URL-encoded request bodies.
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

app.use(globalMiddleware);
app.use('/', routes);

// Catch requests that did not match a route.
app.use((req, res, next) => {
    const err = new Error('Page Not Found');
    err.status = 404;
    next(err);
});

// Render the appropriate error page.
app.use((err, req, res, next) => {
    const status = err.status || 500;
    const template = status === 404 ? '404' : '500';
    const message = status === 404
        ? 'Page Not Found'
        : 'Something went wrong. Please try again later.';
    if (status !== 404) {
        console.error('Unhandled application error:', err);
    }
    if (req.originalUrl.startsWith('/api/')) {
        return res.status(status).json({
            error: {
                code: status === 404 ? 'NOT_FOUND' : 'INTERNAL_ERROR',
                message
            }
        });
    }
    const context = {
        title: status === 404 ? 'Page Not Found' : 'Server Error',
        error: message,
        stack: ''
    };

    return res.status(status).render(`errors/${template}`, context);
});

export default app;
