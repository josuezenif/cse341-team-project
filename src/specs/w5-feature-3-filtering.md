# Week05 Feature Set 3, Pull Request 2: Booking Filters

### GOAL:
Add filtering by ticket class and booking date range to `GET /api/bookings` and to the booking admin page (`/bookings-admin`). Filtered results use the pagination from PR 1 (10 per page, newest first). This pull request starts from PR 1 once it is merged.

### Data Model:
**Schemas**
- No new fields. `ticketClass` is a string limited to the allowed values. Define the list once in a shared constant used by the schema, the API validation, and the page's dropdown.
- If ticket class is stored on each passenger instead of the booking, a booking matches when any passenger has that class (`passengers.ticketClass`).
- Add an index on `{ ticketClass: 1, createdAt: -1 }` (keep the PR 1 booking date index).

**Model functions** (`src/models/bookings.js`)
- `getBookingsPage({ page, limit, ticketClass, startDate, endDate })` (updated): builds the filter only from validated values. `startDate` is inclusive from 00:00:00.000 UTC, and `endDate` is inclusive through the end of that day (before the start of the next UTC day). Filters combine with AND, and either date can be used alone. The sort is unchanged, and `totalItems` counts only the matching bookings.

**Controller functions**
- `getAllBookings` (API, updated): validates the new parameters before querying. Values that are not plain strings (for example `ticketClass[$ne]=x`, which arrives as an object) are rejected with `400`, never passed to the query.

| Query parameter | Rule | Default |
|---|---|---|
| `ticketClass` | optional, one of the allowed values (input is lowercased first) | no filter |
| `startDate` | optional, valid calendar date in `YYYY-MM-DD` | no lower bound |
| `endDate` | optional, valid calendar date in `YYYY-MM-DD`, not before `startDate` | no upper bound |

Response `200` keeps the PR 1 shape. `pagination.totalItems` and `totalPages` reflect the filtered results. Dates are interpreted as UTC calendar days.

**Admin page script** (`src/views/bookings.ejs`)
- A filter form above the list: a ticket class dropdown ("All classes" plus the allowed values), a start date input, an end date input (`type="date"`), and Apply and Clear buttons.
- Apply loads page 1 with the filters. Previous and Next keep the filters. Clear removes all filters and returns to page 1.
- Filters and page are kept in the URL (`?ticketClass=business&startDate=2026-01-01&endDate=2026-01-31&page=2`), so refresh and the back button keep the same view, and the form fields are filled from the URL on load.
- If the start date is after the end date, the page shows the message below and sends no request.
- With no matches it shows "No bookings match your filters." with a Clear filters button. Loading, error, and out-of-order handling from PR 1 remain.

**Middleware**
- No new middleware. Admin-only access is unchanged.

### Errors and Messages
All PR 1 errors remain, plus:

| Status | Code | Message | Where shown |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | ticketClass must be one of: economy, business, first. (list the real values) | API JSON |
| 400 | `VALIDATION_ERROR` | startDate and endDate must be valid dates in YYYY-MM-DD format. | API JSON |
| 400 | `VALIDATION_ERROR` | startDate must not be later than endDate. | API JSON |

Page messages: client-side "Start date must be on or before end date."; no results "No bookings match your filters."

### Test Plan
- [ ] `?ticketClass=business` returns only business bookings, and `totalItems` matches the count of those documents in Atlas
- [ ] The date range is inclusive: bookings made on `startDate` and on `endDate` are included, and bookings the day before and after are not
- [ ] Using only `startDate` or only `endDate` works
- [ ] Class and date range together return only bookings matching both, paginated 10 at a time and newest first; Next keeps the filters
- [ ] `ticketClass=vip`, `startDate=2026-02-31`, `startDate` later than `endDate`, and `ticketClass[$ne]=x` each return `400` with the matching message and no results
- [ ] With filters that match nothing, the API returns `200` with an empty `data` array and the page shows "No bookings match your filters."
- [ ] Apply returns to page 1; Next and Previous keep the filters; Clear restores the full list; the URL reflects the filters and a refresh keeps them
- [ ] A start date after the end date shows the client-side message and sends no request (Network tab)
- [ ] Swagger documents the new parameters; the Atlas Indexes tab shows the `ticketClass` and booking date index; signed out still returns `401` and a standard user `403`
- [ ] Everything works on the deployed Render site, and the pull request is linked to the issue and merged