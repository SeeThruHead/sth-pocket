# Places and chat answers

Shane, 12 Dec 2026 (from Rome, by voice through chief-of-staff): the ChatGPT experience is good for non-work
things he would use the ring for, such as "help me navigate Rome, open up directions, where should I eat". What
makes it work is that the answer arrives in a chat thread with rich components. sth-pocket covers this as well
as agent status.

## What the app needs

- A chat thread view: a ring question (or typed one) and the answers in one conversation, where each answer is a
  view tree, not only text.
- Components:
  - `placeCard`: name, photo, category, rating, distance, open-now, address, with a Directions button that opens
    Apple Maps (`maps://?daddr=<lat>,<lng>&dirflg=w`, or `MKMapItem.openInMaps` with walking as default).
  - `map`: a small MapKit map with pins for one or more places, tappable to open the place.
  - `placeList`: rows of places with photo thumbnail, rating, distance, open-now chip; tapping opens the card.
  - `followUps`: tappable suggestion chips ("closer to the Pantheon", "somewhere cheaper", "open late") that send
    the chip's text back into the same conversation as Shane's next message.

## Data on hand (checked 12 Dec 2026)

| Source | What it gives | Good for places? |
| --- | --- | --- |
| router `ingest search` (SearXNG) | web titles, URLs, snippets | no structured data; fine for "is X good" context |
| router `ingest read_page` | a page's text in the homelab Chrome | could scrape a review site; brittle |
| router `trivago` | hotels near a point, prices, ratings | hotels only |
| OpenBao | no Google, Foursquare, Yelp or Mapbox key | none |

## What a places provider would need

- **On the phone, free, no key: MapKit `MKLocalSearch` / `MKLocalPointsOfInterestRequest`.** Names, categories,
  coordinates, address, phone, website, and directions. No ratings, no photos, no open-now in the public API. The
  app can resolve a place the server names to a real `MKMapItem`, so Directions always opens the right pin.
- **Apple Maps Server API:** the same data from the server; needs the paid Apple developer membership (a MapKit
  key), which is also what APNs needs.
- **Google Places API (New):** ratings, photos, opening hours, price level, reviews. Needs a Google Cloud project
  with billing and an API key (a small monthly free credit). The best data for "where to eat".
- **Foursquare Places API:** ratings, photos, hours, tips. Free tier with an API key.
- **OpenStreetMap (Overpass / Nominatim):** free, hours often present, no ratings or photos.

Plan: the server tool behind the components takes a provider as a service (`Places` with `search` and `details`),
starts on MapKit-from-the-phone plus OSM, and adds Google or Foursquare when Shane supplies a key. The key goes in
OpenBao under `shared/places/`. This is one of the items for Shane's list at the end.
