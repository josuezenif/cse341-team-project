### Week05 Feature 4 Trains filtering PR 2

## Goal
Create a filter dropdown select in `trains.ejs` so the user can select to filter by powerSource. Render the trains with the new `/api/trains?powerSource=...` and return only the selected trains.

## Data Model

# Functions
- `getPowerSourceFromURL` || function that takes `powerSource` from the URLSearchParams and returns its value
- `fetchTrains` || fetches new url with given `powerSource` params and displayed the returned information. Make sure to call the `getPowerSourceFromURL` to retrieve the powerSource value and store it in a variable.
- `hookPowerSourceSorter` || add an eventListener to the `select` HTML and when the user selects a powerSource from the dropdown, set the powerSource URL to `/trips?powerSource=value` and then call the function `fetchTrains` to display the train information for the returned train Objects

## Testing
- The dropdown select exists in `trains.ejs` and allows the user to successfully select a powerSource
- The URL changes to the powerSource when the user selects one
- The new returned trains information is displayed with the new `/api/trains?powerSource=value` API link
- The app works locally and rendered on the app.