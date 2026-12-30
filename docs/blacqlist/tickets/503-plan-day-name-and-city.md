# 503: Plan Your Day Shares a Name and City, Not a Street Address

**Founder, December 30, 2026:** "yes, build the receipt advice and take out the street addresses"

## Why
Since December 21 the calendar file from Plan Your Day has carried each stop's street address, and so has the Google Maps route link. Some home-based sellers may have picked a storefront type, so their home address could end up in other people's calendars. Marketing raised it on December 26.

## Change
- **Calendar file:** the location reads "Kiln Café, Atlanta, GA". No street or zip.
- **Google Maps route:** every stop goes by its name and city. An event goes by its venue and city.
- **Reminder email (not switched on):** each stop shows its city, and shopping stops still lead with "In Person".
- **A place whose Page shows no address** stays out of the route and gets no calendar location. Before this, the route used its exact map pin.
- A place with no city saved in its details uses the city its Page is filed under.

## What Stays
- The planner's own screen still shows the street, as the public Page does.
- Each stop's own Directions button still goes to the exact address, as the public Page's does.

## Known Limit
Google Maps may pick the wrong branch of a place with several locations in one city. The stop's own Directions button is exact.

## Release
Code only. No database change, no setting to switch. The founder sees it, then OKs the merge. Calendar files already downloaded don't change.

## Undo
Go back to the previous deployment.
