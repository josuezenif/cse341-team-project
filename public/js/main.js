const hookRegionSorter = () => {
    const regionSelect = document.getElementById('region-filter');
    if (regionSelect) {
        regionSelect.dataset.hooked = 'true';
    }
};

const hookSeasonSorter = () => {
    const seasonSelect = document.getElementById('season-filter');
    if (seasonSelect) {
        seasonSelect.dataset.hooked = 'true';
    }
};

const hookTrainsCatalog = async () => {
    const listEl = document.getElementById('trains-list');
    const templateEl = document.getElementById('train-card-template');
    const loadingEl = document.getElementById('trains-loading');
    const errorEl = document.getElementById('trains-error');

    if (!listEl || !templateEl) {
        return;
    }

    try {
        const response = await fetch('/api/trains');
        if (!response.ok) {
            throw new Error(`Failed to load trains (${response.status})`);
        }

        const payload = await response.json();
        const trains = payload.data || [];
        const fragment = document.createDocumentFragment();

        trains.forEach((train) => {
            const card = templateEl.content.cloneNode(true);
            const imageEl = card.querySelector('[data-field="image"]');

            imageEl.src = train.imageUrl;
            imageEl.alt = train.imageAlt || `${train.name} train`;

            card.querySelector('[data-field="name"]').textContent = train.name;
            card.querySelector('[data-field="operator"]').textContent = train.operator;
            card.querySelector('[data-field="type"]').textContent = train.type;
            card.querySelector('[data-field="speed"]').textContent = `${train.maxSpeedKmh} km/h`;
            card.querySelector('[data-field="seats"]').textContent = `${train.capacity} seats`;
            card.querySelector('[data-field="power"]').textContent = train.powerSource;
            card.querySelector('[data-field="description"]').textContent = train.description;
            card.querySelector('[data-field="best-for"]').textContent = train.bestFor;

            fragment.appendChild(card);
        });

        listEl.replaceChildren(fragment);
        if (loadingEl) {
            loadingEl.hidden = true;
        }
    } catch (error) {
        if (loadingEl) {
            loadingEl.hidden = true;
        }
        if (errorEl) {
            errorEl.hidden = false;
            errorEl.textContent = 'Unable to load trains right now. Please try again in a moment.';
        }
    }
};

function getPowerSourceFromURL() {
    const params = new URLSearchParams(window.location.search);

    return params.get("powerSource") || "";
}

// Changing URL for trains filtering
const hookPowerSourceSorter = async () => {
    const powerSourceSelect = document.getElementById('powerSource');

    powerSourceSelect.addEventListener("change", () => {

        const params = new URLSearchParams(window.location.search);
        const powerSource = powerSourceSelect.value;

        if (powerSource) {
            params.set("powerSource", powerSource);
        }

        else {
            params.delete("powerSource");
        }

        const newURL = `${window.location.pathname}?${params.toString()}`;

        window.history.pushState({}, "", newURL);

        fetchTrains();
    });
}

async function fetchTrains() {

    // Rendering trains after calling new url search
    const listEl = document.getElementById('trains-list');
    const powerSourceSelect = document.getElementById('powerSource');
    const templateEl = document.getElementById('train-card-template');
    const loadingEl = document.getElementById('trains-loading');
    const errorEl = document.getElementById('trains-error');

    powerSourceSelect.value = getPowerSourceFromURL();

    const powerSource = powerSourceSelect.value;

    const params = new URLSearchParams();

    if (powerSource) {
        params.set('powerSource', powerSource);
    }

    try {
        const response = await fetch(`/api/trains?${params}`);

        if (!response.ok) {
            throw new Error(`Failed to load trains (${response.status})`);
        }

        const payload = await response.json();
        const trains = payload.data || [];
        const fragment = document.createDocumentFragment();

        trains.forEach((train) => {
            const card = templateEl.content.cloneNode(true);
            const imageEl = card.querySelector('[data-field="image"]');

            imageEl.src = train.imageUrl;
            imageEl.alt = train.imageAlt || `${train.name} train`;

            card.querySelector('[data-field="name"]').textContent = train.name;
            card.querySelector('[data-field="operator"]').textContent = train.operator;
            card.querySelector('[data-field="type"]').textContent = train.type;
            card.querySelector('[data-field="speed"]').textContent = `${train.maxSpeedKmh} km/h`;
            card.querySelector('[data-field="seats"]').textContent = `${train.capacity} seats`;
            card.querySelector('[data-field="power"]').textContent = train.powerSource;
            card.querySelector('[data-field="description"]').textContent = train.description;
            card.querySelector('[data-field="best-for"]').textContent = train.bestFor;

            fragment.appendChild(card);
        });

        listEl.replaceChildren(fragment);
        if (loadingEl) {
            loadingEl.hidden = true;
        }
    }

    catch (error) {
        if (loadingEl) {
            loadingEl.hidden = true;
        }
        if (errorEl) {
            errorEl.hidden = false;
            errorEl.textContent = 'Unable to load trains right now. Please try again in a moment.';
        }
    }
}

const hookTripsCatalog = async () => {
    const tripsList = document.getElementById('trips-list');
    const template = document.querySelector('.trips-card-template');
    const searchInput = document.getElementById('trip-search');
    const regionSelect = document.getElementById('region-filter');
    const seasonSelect = document.getElementById('season-filter');
    const previousButton = document.getElementById('trips-prev');
    const nextButton = document.getElementById('trips-next');
    const pageStatus = document.getElementById('trips-page-status');

    if (!tripsList || !template || !searchInput || !regionSelect || !seasonSelect
        || !previousButton || !nextButton || !pageStatus) {
        return;
    }

    let currentPage = 1;
    let searchTimer;
    const loadTrips = async () => {
        const fragment = document.createDocumentFragment();
        const params = new URLSearchParams({
            page: String(currentPage),
            limit: '10',
            q: searchInput.value.trim(),
            region: regionSelect.value,
            season: seasonSelect.value,
            sort: 'name',
            order: 'asc'
        });
        const response = await fetch(`/api/trips?${params}`);
        if (!response.ok) {
            throw new Error(`Failed to retrieve trips from API!: ${response.status}`);
        }
        const payload = await response.json();
        const trips = payload.data || [];

        trips.forEach(trip => {
            const tripCard = template.content.cloneNode(true);
            tripCard.querySelector('.imageUrl').setAttribute('src', trip.imageUrl);
            tripCard.querySelector('.imageUrl').setAttribute('alt', trip.name);
            tripCard.querySelector('.tripName').textContent = trip.name;
            tripCard.querySelector('.trip-description').textContent = trip.description;
            tripCard.querySelector('.duration').textContent = `${trip.duration}`;
            tripCard.querySelector('.distance').textContent = `${trip.distance} km`;
            tripCard.querySelector('.bestSeason').textContent = `Best season: ${trip.bestSeason}`;
            tripCard.querySelector('.specific-trip').setAttribute('href', `/trips/${trip.id}`);

            fragment.append(tripCard);
        });

        tripsList.replaceChildren(fragment);
        pageStatus.textContent = payload.metadata.totalItems === 0
            ? 'No results'
            : `Page ${payload.metadata.currentPage} of ${payload.metadata.totalPages}`;
        previousButton.disabled = payload.metadata.currentPage <= 1;
        nextButton.disabled = payload.metadata.currentPage >= payload.metadata.totalPages;
    };

    try {
        const query = new URLSearchParams(window.location.search);
        if ([...regionSelect.options].some(option => option.value === (query.get('region') || 'all'))) {
            regionSelect.value = query.get('region') || 'all';
        }
        if ([...seasonSelect.options].some(option => option.value === (query.get('season') || 'all'))) {
            seasonSelect.value = query.get('season') || 'all';
        }
        searchInput.value = query.get('q') || '';
        await loadTrips();
        regionSelect.addEventListener('change', async () => {
            currentPage = 1;
            await loadTrips();
        });
        seasonSelect.addEventListener('change', async () => {
            currentPage = 1;
            await loadTrips();
        });
        searchInput.addEventListener('input', () => {
            window.clearTimeout(searchTimer);
            searchTimer = window.setTimeout(async () => {
                currentPage = 1;
                await loadTrips();
            }, 300);
        });
        previousButton.addEventListener('click', async () => {
            currentPage -= 1;
            await loadTrips();
        });
        nextButton.addEventListener('click', async () => {
            currentPage += 1;
            await loadTrips();
        });
    }

    catch (error) {
        console.error('Unable to retrieve trips api!', error);
    }
}

const stationDetailsCache = new Map();

const renderStationDetails = (container, station) => {
    const details = document.createElement('dl');
    const fields = [
        ['Prefecture', station.prefecture],
        ['Region', station.region],
        ['Description', station.description],
        ['Facilities', Array.isArray(station.facilities) ? station.facilities.join(', ') : '']
    ];

    fields.forEach(([label, value]) => {
        const term = document.createElement('dt');
        const description = document.createElement('dd');
        term.textContent = label;
        description.textContent = value || 'Not available';
        details.append(term, description);
    });

    container.replaceChildren(details);
};

const hookStationDetails = () => {
    document.querySelectorAll('.station-details-toggle').forEach((button) => {
        button.addEventListener('click', async () => {
            const container = document.getElementById(button.getAttribute('aria-controls'));
            const isExpanded = button.getAttribute('aria-expanded') === 'true';

            button.setAttribute('aria-expanded', String(!isExpanded));
            container.hidden = isExpanded;

            if (isExpanded || container.dataset.loaded === 'true') {
                return;
            }

            const stationId = button.dataset.stationId;
            container.textContent = 'Loading station details...';

            try {
                let station = stationDetailsCache.get(stationId);
                if (!station) {
                    const response = await fetch(`/api/stations/${encodeURIComponent(stationId)}`);
                    if (!response.ok) {
                        throw new Error(`Station request failed with status ${response.status}`);
                    }

                    station = await response.json();
                    stationDetailsCache.set(stationId, station);
                }

                renderStationDetails(container, station);
                container.dataset.loaded = 'true';
            } catch (error) {
                console.error('Unable to retrieve station details:', error);
                container.textContent = 'Unable to load station details. Please try again.';
            }
        });
    });
};

const hookBookingsCatalog = () => {
    const listEl = document.getElementById('bookings-list');
    const templateEl = document.getElementById('booking-card-template');
    const loadingEl = document.getElementById('bookings-loading');
    const emptyEl = document.getElementById('bookings-empty');
    const errorEl = document.getElementById('bookings-error');
    const paginationEl = document.getElementById('bookings-pagination');
    const previousEl = document.getElementById('bookings-previous');
    const nextEl = document.getElementById('bookings-next');
    const pageEl = document.getElementById('bookings-page');
    const summaryEl = document.getElementById('bookings-summary');

    if (!listEl || !templateEl || !paginationEl || !previousEl || !nextEl) {
        return;
    }

    let activeRequest = 0;
    let currentPagination = null;

    const updatePageUrl = (page, mode) => {
        const url = new URL(window.location.href);
        url.searchParams.set('page', page);
        window.history[mode === 'push' ? 'pushState' : 'replaceState']({}, '', url);
    };

    const renderBookings = (bookings) => {
        const fragment = document.createDocumentFragment();
        bookings.forEach((booking) => {
            const card = templateEl.content.cloneNode(true);
            card.querySelector('[data-field="link"]').href =
                `/bookings/${encodeURIComponent(booking.id)}`;
            card.querySelector('[data-field="id"]').textContent = booking.id;
            card.querySelector('[data-field="trip"]').textContent = booking.tripId;
            card.querySelector('[data-field="schedule"]').textContent = booking.scheduleId;
            card.querySelector('[data-field="ticket"]').textContent = booking.ticketClass;
            card.querySelector('[data-field="day"]').textContent = booking.selectedDay;
            card.querySelector('[data-field="created"]').textContent = booking.createdAt
                ? new Date(booking.createdAt).toLocaleString()
                : 'Unknown';

            const passengersEl = card.querySelector('[data-field="passengers"]');
            (booking.passengers || []).forEach((passenger) => {
                const item = document.createElement('li');
                item.textContent = `${passenger.firstName} ${passenger.lastName} - ${passenger.email} - ${passenger.phone}`;
                passengersEl.appendChild(item);
            });

            fragment.appendChild(card);
        });

        listEl.replaceChildren(fragment);
    };

    const loadPage = async (page) => {
        const requestId = ++activeRequest;
        loadingEl.hidden = false;
        emptyEl.hidden = true;
        errorEl.hidden = true;
        previousEl.disabled = true;
        nextEl.disabled = true;
        paginationEl.hidden = true;

        try {
            const response = await fetch(`/api/bookings?page=${page}&limit=10`);
            if (!response.ok) {
                throw new Error(`Failed to load bookings (${response.status})`);
            }

            const payload = await response.json();
            if (!Array.isArray(payload.data) || !payload.pagination) {
                throw new Error('The bookings response was invalid.');
            }
            if (requestId !== activeRequest) {
                return;
            }

            const { pagination } = payload;
            if (pagination.totalPages >= 1 && page > pagination.totalPages) {
                updatePageUrl(pagination.totalPages, 'replace');
                loadPage(pagination.totalPages);
                return;
            }

            currentPagination = pagination;
            updatePageUrl(pagination.page, 'replace');
            loadingEl.hidden = true;
            listEl.replaceChildren();

            if (pagination.totalPages === 0) {
                emptyEl.hidden = false;
                return;
            }

            renderBookings(payload.data);
            pageEl.textContent = `Page ${pagination.page} of ${pagination.totalPages}`;
            const firstItem = (pagination.page - 1) * pagination.limit + 1;
            const lastItem = Math.min(
                pagination.page * pagination.limit,
                pagination.totalItems
            );
            summaryEl.textContent =
                `Showing ${firstItem}-${lastItem} of ${pagination.totalItems}`;
            paginationEl.hidden = false;
            previousEl.disabled = pagination.page <= 1;
            nextEl.disabled = pagination.page >= pagination.totalPages;
        } catch (error) {
            if (requestId !== activeRequest) {
                return;
            }
            console.error('Unable to retrieve bookings:', error);
            loadingEl.hidden = true;
            errorEl.hidden = false;
            errorEl.textContent = "We couldn't load the bookings. Please try again.";
            if (currentPagination) {
                paginationEl.hidden = false;
                previousEl.disabled = currentPagination.page <= 1;
                nextEl.disabled = currentPagination.page >= currentPagination.totalPages;
            }
        }
    };

    const getPageFromUrl = () => {
        const pages = new URL(window.location.href).searchParams.getAll('page');
        if (pages.length !== 1 || !/^\d+$/.test(pages[0])) {
            return 1;
        }
        const page = Number(pages[0]);
        return Number.isSafeInteger(page) && page >= 1 ? page : 1;
    };

    previousEl.addEventListener('click', () => {
        if (currentPagination && currentPagination.page > 1) {
            const page = currentPagination.page - 1;
            updatePageUrl(page, 'push');
            loadPage(page);
        }
    });
    nextEl.addEventListener('click', () => {
        if (currentPagination && currentPagination.page < currentPagination.totalPages) {
            const page = currentPagination.page + 1;
            updatePageUrl(page, 'push');
            loadPage(page);
        }
    });
    window.addEventListener('popstate', () => loadPage(getPageFromUrl()));

    loadPage(getPageFromUrl());
};

document.addEventListener('DOMContentLoaded', () => {
    hookRegionSorter();
    hookSeasonSorter();
    hookTrainsCatalog();
    hookPowerSourceSorter();
    hookTripsCatalog();
    hookStationDetails();
    hookBookingsCatalog();
});