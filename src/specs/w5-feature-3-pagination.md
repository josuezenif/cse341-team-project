# Week05 Feature Set 3, Pull Request 1: Paginated Booking List

### GOAL:
Add pagination to `GET /api/bookings` and to the booking admin page (`/bookings-admin`) so admins step through bookings 10 at a time, sorted by booking date by default. The list is populated and updated by client-side JavaScript that calls the API; EJS never loops over bookings. `GET /api/bookings/me` (user dashboard) is not changed.

### Data Model:
**Schemas**
- No new fields. "Booking date" is `createdAt` (use your booking date field if it is different).
- Add an index on the booking date (descending) so sorting and paging do not scan the collection.

**Model functions** (`src/models/bookings.js`)
- `getBookingsPage({ page, limit })`: returns `{ bookings, totalItems }`. Sorts by booking date descending (newest first), then by `_id` descending as a tie-breaker so bookings with the same date never repeat or disappear between pages. Skips `(page - 1) * limit`, returns at most `limit` bookings, and gets `totalItems` with `countDocuments`.

**Controller functions**
- `getAllBookings` (API, `src/controllers/bookings.js`, updated): validates the query parameters, calls the model, and returns the response below.

| Query parameter | Rule | Default |
|---|---|---|
| `page` | whole number, 1 or more | 1 |
| `limit` | whole number, 1 to 50 | 10 |

Response `200`:
```json
{
  "data": [ { "id": "bk1", "...": "..." } ],
  "pagination": { "page": 2, "limit": 10, "totalItems": 53, "totalPages": 6 }
}
```
`totalPages` is `ceil(totalItems / limit)` and `0` when there are no bookings. A page past the last one returns `200` with `"data": []`.

**Admin page script** (`src/views/bookings.ejs`)
- Reads `?page=` from the URL (default 1) and calls `GET /api/bookings?page=N&limit=10`.
- Builds the rows with `textContent` (not `innerHTML`).
- Shows "Previous" and "Next" buttons, "Page X of Y", and "Showing 11-20 of 53". Previous is disabled on page 1 and Next is disabled on the last page.
- Clicking a button updates the list without reloading the page and updates the URL (`?page=N`), so refresh and the back button keep the position.
- Disables the controls while loading and ignores responses that arrive out of order.
- If the requested page is past the last page, it loads the last page.

**Middleware**
- No new middleware. `requireAuth` and `requireAdmin` stay on the route.

### Errors and Messages
API errors use `{ "error": { "code": "...", "message": "..." } }`.

| Status | Code | Message | Where shown |
|---|---|---|---|
| 400 | `VALIDATION_ERROR` | page must be a whole number of 1 or more. | API JSON |
| 400 | `VALIDATION_ERROR` | limit must be a whole number between 1 and 50. | API JSON |
| 401 | `UNAUTHENTICATED` | You must be signed in to access this resource. | API JSON; the page redirects to `/login` with "Your session has expired. Please sign in again." |
| 403 | `FORBIDDEN` | You do not have permission to access this page. | API JSON or error page |
| 500 | `INTERNAL_ERROR` | Something went wrong. Please try again later. | API JSON (no stack traces) |

Page messages: loading "Loading bookings..."; none found "No bookings found."; request failed "We couldn't load the bookings. Please try again."

### Test Plan
- [ ] `GET /api/bookings` as an admin returns `200`, 10 bookings, and a `pagination` object whose `totalItems` matches the document count in Atlas
- [ ] Bookings come newest first by booking date; with bookings sharing the same date, no booking repeats or is missing across pages
- [ ] `?page=2` returns the next 10 bookings; a page past the last returns `200` with an empty `data` array
- [ ] `page=0`, `page=abc`, `limit=0`, and `limit=51` each return `400` with the message above
- [ ] Signed out returns `401` and a standard user returns `403`
- [ ] `/bookings-admin` shows the first 10 bookings with "Page 1 of N" and "Showing 1-10 of N"; Previous is disabled on page 1 and Next on the last page
- [ ] Next and Previous change the list without a full reload (Network tab shows `/api/bookings?page=...`; View Source shows no booking rows), update the URL, and a refresh keeps the page
- [ ] With no bookings the page shows "No bookings found."; when the request fails it shows the error message
- [ ] Swagger documents `page`, `limit`, and the new response shape; Atlas Indexes tab shows the booking date index
- [ ] Everything works on the deployed Render site, and the pull request is linked to the issue and merged