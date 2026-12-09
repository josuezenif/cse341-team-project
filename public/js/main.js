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

const hookTrainsCatalog = () => {
    const paginationEl = document.getElementById('trains-pagination');
    const previousButton = document.getElementById('trains-prev');
    const nextButton = document.getElementById('trains-next');
    const pageNumbersEl = document.getElementById('trains-page-numbers');

    if (!paginationEl || !previousButton || !nextButton || !pageNumbersEl) {
        return;
    }

    previousButton.addEventListener('click', () => {
        if (currentTrainPage > 1) {
            fetchTrains(currentTrainPage - 1, true);
        }
    });

    nextButton.addEventListener('click', () => {
        if (currentTrainPage < totalTrainPages) {
            fetchTrains(currentTrainPage + 1, true);
        }
    });

    window.addEventListener('popstate', () => {
        fetchTrains(getPageFromURL());
        
        const searchInput = document.getElementById('train-search');
        const powerSourceSelect = document.getElementById('powerSource');
        const sortSelect = document.getElementById('train-sort');
        const orderSelect = document.getElementById('train-order');
        
        if (searchInput) {
            searchInput.value = getTrainSearchFromURL();
        }
    
        if (powerSourceSelect) {
            powerSourceSelect.value = getPowerSourceFromURL();
        }
    
        if (sortSelect) {
            sortSelect.value = getTrainSortFromURL();
        }
    
        if (orderSelect) {
            orderSelect.value = getTrainOrderFromURL();
        }
    });

    fetchTrains(getPageFromURL());
};

// Stores the current pagination state.
let currentTrainPage = 1;
let totalTrainPages = 0;

function getPowerSourceFromURL() {
    const params = new URLSearchParams(window.location.search);
    return params.get('powerSource') || '';
}

function getTrainSearchFromURL() {
    const params = new URLSearchParams(window.location.search);
    return params.get('search') || '';
}

function getTrainSortFromURL() {
    const params = new URLSearchParams(window.location.search);
    return params.get('sort') || 'name';
}

function getTrainOrderFromURL() {
    const params = new URLSearchParams(window.location.search);
    return params.get('order') || 'asc';
}

function getPageFromURL() {
    const params = new URLSearchParams(window.location.search);
    const page = Number(params.get('page'));

    return Number.isInteger(page) && page > 0 ? page : 1;
}

// Changing URL when filtering trains.
const hookPowerSourceSorter = () => {
    const searchInput = document.getElementById('train-search');
    const powerSourceSelect = document.getElementById('powerSource');
    const sortSelect = document.getElementById('train-sort');
    const orderSelect = document.getElementById('train-order');

    if (!searchInput || !powerSourceSelect || !sortSelect || !orderSelect) {
        return;
    }
    searchInput.value = getTrainSearchFromURL();
    powerSourceSelect.value = getPowerSourceFromURL();
    sortSelect.value = getTrainSortFromURL();
    orderSelect.value = getTrainOrderFromURL();

    const updateFilters = () => {
        const params = new URLSearchParams(window.location.search);

        const search = searchInput.value.trim();
        const powerSource = powerSourceSelect.value;
        const sort = sortSelect.value;
        const order = orderSelect.value;

        if (search) {
            params.set('search', search);
        } else {
            params.delete('search');
        }

        if (powerSource) {
            params.set('powerSource', powerSource);
        } else {
            params.delete('powerSource');
        }

        params.set('sort', sort);
        params.set('order', order);

        // Reset pagination when changing filters or sorting.
        params.set('page', '1');

        const newURL = `${window.location.pathname}?${params.toString()}`;
        window.history.pushState({}, '', newURL);

        fetchTrains(1);
    };

    searchInput.addEventListener('change', updateFilters);
    powerSourceSelect.addEventListener('change', updateFilters);
    sortSelect.addEventListener('change', updateFilters);
    orderSelect.addEventListener('change', updateFilters);
};

async function fetchTrains(page = 1, updateHistory = false) {
    const listEl = document.getElementById('trains-list');
    const powerSourceSelect = document.getElementById('powerSource');
    const templateEl = document.getElementById('train-card-template');
    const loadingEl = document.getElementById('trains-loading');
    const errorEl = document.getElementById('trains-error');
    const paginationEl = document.getElementById('trains-pagination');
    const previousButton = document.getElementById('trains-prev');
    const nextButton = document.getElementById('trains-next');
    const pageNumbersEl = document.getElementById('trains-page-numbers');

    if (!listEl || !templateEl || !paginationEl) {
        return;
    }

    const powerSource = getPowerSourceFromURL();
    const search = getTrainSearchFromURL();
    const sort = getTrainSortFromURL();
    const order = getTrainOrderFromURL();
    
    if (powerSourceSelect) {
        powerSourceSelect.value = powerSource;
    }
    
    const params = new URLSearchParams(window.location.search);
    
    params.set('page', String(page));
    params.set('limit', '10');
    
    if (search) {
        params.set('search', search);
    } else {
        params.delete('search');
    }
    
    if (powerSource) {
        params.set('powerSource', powerSource);
    } else {
        params.delete('powerSource');
    }
    
    params.set('sort', sort);
    params.set('order', order);
    
    if (updateHistory) {
        const newURL = `${window.location.pathname}?${params.toString()}`;
        window.history.pushState({}, '', newURL);
    }

    if (loadingEl) {
        loadingEl.hidden = false;
    }

    if (errorEl) {
        errorEl.hidden = true;
    }

    paginationEl.hidden = true;

    try {
        const response = await fetch(`/api/trains?${params}`);

        if (!response.ok) {
            throw new Error(`Failed to load trains (${response.status})`);
        }

        const payload = await response.json();

        if (!Array.isArray(payload.data) || !payload.pagination) {
            throw new Error('Invalid trains API response.');
        }

        const { pagination } = payload;

        currentTrainPage = pagination.page;
        totalTrainPages = pagination.totalPages;

        const fragment = document.createDocumentFragment();

        payload.data.forEach((train) => {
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

        previousButton.disabled = currentTrainPage <= 1;
        nextButton.disabled = currentTrainPage >= totalTrainPages;

        pageNumbersEl.replaceChildren();

        for (let pageNumber = 1; pageNumber <= totalTrainPages; pageNumber += 1) {
            const button = document.createElement('button');

            button.type = 'button';
            button.textContent = String(pageNumber);
            button.disabled = pageNumber === currentTrainPage;
            button.setAttribute(
                'aria-label',
                `Go to page ${pageNumber}`
            );

            if (pageNumber === currentTrainPage) {
                button.setAttribute('aria-current', 'page');
            }

            button.addEventListener('click', () => {
                fetchTrains(pageNumber, true);
            });

            pageNumbersEl.appendChild(button);
        }

        paginationEl.hidden = totalTrainPages <= 1;

        if (loadingEl) {
            loadingEl.hidden = true;
        }
    } catch (error) {
        console.error('Unable to retrieve trains:', error);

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

    if (!tripsList || !template || !regionSelect || !seasonSelect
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
        pageStatus.textContent = payload.pagination.totalItems === 0
            ? 'No results'
            : `Page ${payload.pagination.currentPage} of ${payload.pagination.totalPages}`;
        previousButton.disabled = payload.pagination.currentPage <= 1;
        nextButton.disabled = payload.pagination.currentPage >= payload.pagination.totalPages;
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
    const filterForm = document.getElementById('bookings-filters');
    const ticketClassEl = document.getElementById('bookings-ticket-class');
    const startDateEl = document.getElementById('bookings-start-date');
    const endDateEl = document.getElementById('bookings-end-date');
    const loadingEl = document.getElementById('bookings-loading');
    const emptyEl = document.getElementById('bookings-empty');
    const emptyMessageEl = document.getElementById('bookings-empty-message');
    const emptyClearEl = document.getElementById('bookings-empty-clear');
    const errorEl = document.getElementById('bookings-error');
    const paginationEl = document.getElementById('bookings-pagination');
    const previousEl = document.getElementById('bookings-previous');
    const nextEl = document.getElementById('bookings-next');
    const pageEl = document.getElementById('bookings-page');
    const summaryEl = document.getElementById('bookings-summary');
    const clearEl = document.getElementById('bookings-clear');

    if (!listEl || !templateEl || !filterForm || !ticketClassEl || !startDateEl
        || !endDateEl || !paginationEl || !previousEl || !nextEl) {
        return;
    }

    let activeRequest = 0;
    let currentPagination = null;
    let currentFilters = { ticketClass: '', startDate: '', endDate: '' };
    const allowedTicketClasses = Array.from(ticketClassEl.options)
        .map((option) => option.value)
        .filter(Boolean);

    const updateUrl = (page, filters, mode) => {
        const url = new URL(window.location.href);
        ['ticketClass', 'startDate', 'endDate', 'page'].forEach((name) => {
            url.searchParams.delete(name);
        });
        if (filters.ticketClass) {
            url.searchParams.set('ticketClass', filters.ticketClass);
        }
        if (filters.startDate) {
            url.searchParams.set('startDate', filters.startDate);
        }
        if (filters.endDate) {
            url.searchParams.set('endDate', filters.endDate);
        }
        url.searchParams.set('page', page);
        window.history[mode === 'push' ? 'pushState' : 'replaceState']({}, '', url);
    };

    const isValidDate = (value) => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
            return false;
        }
        const date = new Date(`${value}T00:00:00.000Z`);
        return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
    };

    const singleUrlValue = (url, name) => {
        const values = url.searchParams.getAll(name);
        return values.length === 1 ? values[0] : '';
    };

    const readUrlState = () => {
        const url = new URL(window.location.href);
        const ticketClassValue = singleUrlValue(url, 'ticketClass');
        const ticketClass = allowedTicketClasses.find(
            (value) => value.toLowerCase() === ticketClassValue.toLowerCase()
        ) || '';
        const startDateValue = singleUrlValue(url, 'startDate');
        const endDateValue = singleUrlValue(url, 'endDate');
        const pageValue = singleUrlValue(url, 'page');
        const parsedPage = /^\d+$/.test(pageValue) ? Number(pageValue) : NaN;

        return {
            page: Number.isSafeInteger(parsedPage) && parsedPage >= 1 ? parsedPage : 1,
            filters: {
                ticketClass,
                startDate: isValidDate(startDateValue) ? startDateValue : '',
                endDate: isValidDate(endDateValue) ? endDateValue : ''
            }
        };
    };

    const setFormFilters = (filters) => {
        ticketClassEl.value = filters.ticketClass;
        startDateEl.value = filters.startDate;
        endDateEl.value = filters.endDate;
    };

    const filtersHaveValues = (filters) => Boolean(
        filters.ticketClass || filters.startDate || filters.endDate
    );

    const setControlsDisabled = (disabled) => {
        Array.from(filterForm.elements).forEach((element) => {
            element.disabled = disabled;
        });
        previousEl.disabled = disabled || !currentPagination || currentPagination.page <= 1;
        nextEl.disabled = disabled || !currentPagination
            || currentPagination.page >= currentPagination.totalPages;
        if (emptyClearEl) {
            emptyClearEl.disabled = disabled;
        }
    };

    const showDateRangeError = () => {
        activeRequest += 1;
        currentPagination = null;
        loadingEl.hidden = true;
        emptyEl.hidden = true;
        listEl.replaceChildren();
        paginationEl.hidden = true;
        errorEl.hidden = false;
        errorEl.textContent = 'Start date must be on or before end date.';
        setControlsDisabled(false);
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

    const loadPage = async (page, filters) => {
        if (filters.startDate && filters.endDate && filters.startDate > filters.endDate) {
            showDateRangeError();
            return;
        }

        currentFilters = filters;
        const requestId = ++activeRequest;
        loadingEl.hidden = false;
        emptyEl.hidden = true;
        errorEl.hidden = true;
        paginationEl.hidden = true;
        setControlsDisabled(true);

        try {
            const query = new URLSearchParams({ page, limit: 4 });
            Object.entries(filters).forEach(([name, value]) => {
                if (value) {
                    query.set(name, value);
                }
            });
            const response = await fetch(`/api/bookings?${query}`);
            if (!response.ok) {
                if (response.status === 400) {
                    const payload = await response.json();
                    const error = new Error(payload.error?.message);
                    error.isValidationError = true;
                    throw error;
                }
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
                updateUrl(pagination.totalPages, filters, 'replace');
                loadPage(pagination.totalPages, filters);
                return;
            }

            currentPagination = pagination;
            updateUrl(pagination.page, filters, 'replace');
            loadingEl.hidden = true;
            listEl.replaceChildren();

            if (pagination.totalPages === 0) {
                emptyMessageEl.textContent = filtersHaveValues(filters)
                    ? 'No bookings match your filters.'
                    : 'No bookings found.';
                emptyClearEl.hidden = !filtersHaveValues(filters);
                emptyEl.hidden = false;
                setControlsDisabled(false);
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
            setControlsDisabled(false);
        } catch (error) {
            if (requestId !== activeRequest) {
                return;
            }
            console.error('Unable to retrieve bookings:', error);
            loadingEl.hidden = true;
            errorEl.hidden = false;
            errorEl.textContent = error.isValidationError && error.message
                ? error.message
                : "We couldn't load the bookings. Please try again.";
            if (currentPagination) {
                paginationEl.hidden = false;
            }
            setControlsDisabled(false);
        }
    };

    const readFormFilters = () => ({
        ticketClass: ticketClassEl.value,
        startDate: startDateEl.value,
        endDate: endDateEl.value
    });

    const handleUrlChange = () => {
        const { page, filters } = readUrlState();
        setFormFilters(filters);
        loadPage(page, filters);
    };

    filterForm.addEventListener('submit', (event) => {
        event.preventDefault();
        const filters = readFormFilters();
        if (filters.startDate && !isValidDate(filters.startDate)
            || filters.endDate && !isValidDate(filters.endDate)) {
            errorEl.hidden = false;
            errorEl.textContent = 'startDate and endDate must be valid dates in YYYY-MM-DD format.';
            return;
        }
        if (filters.startDate && filters.endDate && filters.startDate > filters.endDate) {
            showDateRangeError();
            return;
        }
        updateUrl(1, filters, 'push');
        loadPage(1, filters);
    });
    const clearFilters = () => {
        const filters = { ticketClass: '', startDate: '', endDate: '' };
        setFormFilters(filters);
        updateUrl(1, filters, 'push');
        loadPage(1, filters);
    };
    if (clearEl) {
        clearEl.addEventListener('click', clearFilters);
    }
    if (emptyClearEl) {
        emptyClearEl.addEventListener('click', clearFilters);
    }
    previousEl.addEventListener('click', () => {
        if (currentPagination && currentPagination.page > 1) {
            const page = currentPagination.page - 1;
            updateUrl(page, currentFilters, 'push');
            loadPage(page, currentFilters);
        }
    });
    nextEl.addEventListener('click', () => {
        if (currentPagination && currentPagination.page < currentPagination.totalPages) {
            const page = currentPagination.page + 1;
            updateUrl(page, currentFilters, 'push');
            loadPage(page, currentFilters);
        }
    });
    window.addEventListener('popstate', handleUrlChange);

    handleUrlChange();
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