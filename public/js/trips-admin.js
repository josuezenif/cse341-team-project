
const tripsList = document.querySelector('#admin-trips-list');
const tripTemplate = document.querySelector('#admin-trip-template');

const editSection = document.querySelector('#edit-trip-section');
const editForm = document.querySelector('#edit-trip-form');

const startStationSelect = document.querySelector('#edit-trip-start-station');
const endStationSelect = document.querySelector('#edit-trip-end-station');
const schedulesSelect = document.querySelector('#edit-trip-schedules');

const toastContainer = document.querySelector('#toast-container');

const deleteModal = document.querySelector('#delete-modal');
const deleteModalMessage = document.querySelector('#delete-modal-message');
const cancelDeleteButton = document.querySelector('#cancel-delete');
const confirmDeleteButton = document.querySelector('#confirm-delete');

let trips = [];
let stations = [];
let schedules = [];
let tripToDelete = null;

function showToast(message, type = 'success') {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;

    toastContainer.appendChild(toast);

    setTimeout(() => {
        toast.remove();
    }, 4000);
}

async function loadTrips() {
    try {
        const response = await fetch('/api/trips?limit=100');

        if (!response.ok) throw new Error('Could not load trips.');

        const result = await response.json();
        trips = result.data;
        renderTrips();
    } catch (error) {
        console.error('Error loading trips:', error);
        tripsList.textContent = 'Could not load trips.';
    }
}

function renderTrips() {
    tripsList.innerHTML = '';

    trips.forEach((trip) => {
        const tripElement = tripTemplate.content.cloneNode(true);
        const image = tripElement.querySelector('.imageUrl');

        image.src = trip.imageUrl;
        image.alt = trip.name;

        tripElement.querySelector('.tripName').textContent = trip.name;
        tripElement.querySelector('.trip-description').textContent = trip.description;
        tripElement.querySelector('.duration').textContent =
            `Duration: ${trip.duration ?? trip.durationHours}`;
        tripElement.querySelector('.distance').textContent =
            `Distance: ${trip.distance ?? trip.distanceKm} km`;
        tripElement.querySelector('.bestSeason').textContent =
            `Best season: ${trip.bestSeason}`;

        const editButton = tripElement.querySelector('.edit-trip');
        const deleteButton = tripElement.querySelector('.delete-trip');

        editButton.addEventListener('click', () => openEditForm(trip));
        deleteButton.addEventListener('click', () => openDeleteModal(trip));

        tripsList.appendChild(tripElement);
    });
}

async function loadStations() {
    try {
        const response = await fetch('/api/stations');

        if (!response.ok) throw new Error('Could not load stations.');

        stations = await response.json();

        populateStationSelect(startStationSelect, stations);
        populateStationSelect(endStationSelect, stations);
    } catch (error) {
        console.error('Error loading stations:', error);
    }
}

function populateStationSelect(select, stations) {
    select.innerHTML = '<option value="">Select a station</option>';

    stations.forEach((station) => {
        const option = document.createElement('option');
        option.value = station.id;
        option.textContent = station.name;
        select.appendChild(option);
    });
}

async function loadSchedules() {
    try {
        const response = await fetch('/api/schedules');

        if (!response.ok) throw new Error('Could not load schedules.');

        schedules = await response.json();
        schedulesSelect.innerHTML = '';

        schedules.forEach((schedule) => {
            const option = document.createElement('option');
            option.value = schedule.id;
            option.textContent =
                `Schedule ${schedule.id} - ${schedule.departureTime} to ${schedule.arrivalTime}`;

            schedulesSelect.appendChild(option);
        });
    } catch (error) {
        console.error('Error loading schedules:', error);
    }
}

function openEditForm(trip) {
    document.querySelector('#edit-trip-id').value = trip.id;
    document.querySelector('#edit-trip-name').value = trip.name;
    document.querySelector('#edit-trip-description').value = trip.description;
    document.querySelector('#edit-trip-image').value = trip.imageUrl;
    document.querySelector('#edit-trip-region').value = trip.region;
    document.querySelector('#edit-trip-duration').value =
        trip.duration ?? trip.durationHours;
    document.querySelector('#edit-trip-distance').value =
        trip.distance ?? trip.distanceKm;
    document.querySelector('#edit-trip-season').value = trip.bestSeason;

    startStationSelect.value = trip.startStation;
    endStationSelect.value = trip.endStation;

    const tripSchedules = schedules
        .filter((schedule) => schedule.tripId === trip.id)
        .map((schedule) => String(schedule.id));

    Array.from(schedulesSelect.options).forEach((option) => {
        option.selected = tripSchedules.includes(option.value);
    });

    editSection.hidden = false;
    editSection.scrollIntoView({ behavior: 'smooth' });
}

editForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    const tripId = document.querySelector('#edit-trip-id').value;
    const scheduleIds = Array.from(schedulesSelect.selectedOptions)
        .map((option) => Number(option.value));

    const tripData = {
        name: document.querySelector('#edit-trip-name').value.trim(),
        description: document.querySelector('#edit-trip-description').value.trim(),
        imageUrl: document.querySelector('#edit-trip-image').value.trim(),
        region: document.querySelector('#edit-trip-region').value.trim(),
        duration: document.querySelector('#edit-trip-duration').value.trim(),
        distance: Number(document.querySelector('#edit-trip-distance').value),
        bestSeason: document.querySelector('#edit-trip-season').value.trim(),
        startStation: startStationSelect.value,
        endStation: endStationSelect.value,
        scheduleIds
    };

    try {
        const response = await fetch(`/api/trips/${tripId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(tripData)
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.message || 'Could not update trip.');
        }

        trips = trips.map((trip) =>
            trip.id === tripId ? result.trip : trip
        );

        schedules.forEach((schedule) => {
            if (schedule.tripId === tripId) delete schedule.tripId;
            if (scheduleIds.includes(schedule.id)) schedule.tripId = tripId;
        });

        renderTrips();
        editSection.hidden = true;
        editForm.reset();

        showToast('Trip updated successfully.');
    } catch (error) {
        console.error('Error updating trip:', error);
        showToast(error.message, 'error');
    }
});

function openDeleteModal(trip) {
    tripToDelete = trip;
    deleteModalMessage.textContent =
        `Are you sure you want to delete "${trip.name}"?`;

    deleteModal.hidden = false;
    confirmDeleteButton.focus();
}

function closeDeleteModal() {
    deleteModal.hidden = true;
    tripToDelete = null;
}

cancelDeleteButton.addEventListener('click', closeDeleteModal);

deleteModal.addEventListener('click', (event) => {
    if (event.target === deleteModal) {
        closeDeleteModal();
    }
});

confirmDeleteButton.addEventListener('click', async () => {
    if (!tripToDelete) return;

    const trip = tripToDelete;
    confirmDeleteButton.disabled = true;

    try {
        const response = await fetch(`/api/trips/${trip.id}`, {
            method: 'DELETE'
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.message || 'Could not delete trip.');
        }

        trips = trips.filter((item) => item.id !== trip.id);
        renderTrips();

        closeDeleteModal();
        showToast('Trip deleted successfully.');
    } catch (error) {
        console.error('Error deleting trip:', error);
        closeDeleteModal();
        showToast(error.message, 'error');
    } finally {
        confirmDeleteButton.disabled = false;
    }
});

document.querySelector('#cancel-edit-trip').addEventListener('click', () => {
    editForm.reset();
    editSection.hidden = true;
});

loadTrips();
loadStations();
loadSchedules();
