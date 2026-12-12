# Places and chat answers

Shane, 12 Dec 2026 (from Rome, by voice through chief-of-staff): the ChatGPT experience is good for non-work
things he would use the ring for, such as "help me navigate Rome, open up directions, where should I eat". What
makes it work is that the answer arrives in a chat thread with rich components. sth-pocket covers this as well
as agent status.

## What the app needs

- A chat thread view: a ring question (or typed one) and the answers in one conversation, where each answer is a
  view tree, not only text.
- Components:
  - `placeCard`: name, photo, category, rating, distance from where Shane is now, open-now, address, and embedded
    directions: a small map with the walking route and its time, drawn on the phone with MapKit's
    `MKDirections` (no key). Tapping it opens Google Maps, not Apple Maps:
    `comgooglemaps://?daddr=<lat>,<lng>&directionsmode=walking` when Google Maps is installed (needs
    `comgooglemaps` in `LSApplicationQueriesSchemes`), else
    `https://www.google.com/maps/dir/?api=1&destination=<lat>,<lng>&travelmode=walking`.
  - `map`: a small MapKit map with pins for one or more places, tappable to open the place.
  - `placeList`: rows of places with photo thumbnail, rating, distance, open-now chip; tapping opens the card.
  - `followUps`: tappable suggestion chips ("closer to the Pantheon", "somewhere cheaper", "open late") that send
    the chip's text back into the same conversation as Shane's next message.

## Context: itinerary and location

Shane gives ChatGPT his travel itinerary and then asks where to eat. sth-pocket keeps that context itself, so
answers can say "open now, 200 m away" and "near your 15:00 Vatican slot":

- **Itinerary:** a per-user trip record on the server (days, stays, bookings, times, places), added by pasting or
  forwarding it into the chat or by an agent. The server hands it to whatever answers a question, alongside the
  conversation.
- **Location:** with permission (when in use, plus significant-change updates while a trip is active), the app
  attaches the current location to each question it sends and refreshes it when the chat opens. Distances and
  open-now are worked out against it. Location never leaves Shane's own server.
- The chat header shows the context in use ("Rome, day 2 · near the Pantheon"), and Shane can turn either off.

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
  app can resolve a place the server names to a real `MKMapItem`, and draws the embedded walking route with it.
- **Apple Maps Server API:** the same data from the server; needs the paid Apple developer membership (a MapKit
  key), which is also what APNs needs.
- **Google Places API (New):** ratings, photos, opening hours, price level, reviews. Needs a Google Cloud project
  with billing and an API key (a small monthly free credit). The best data for "where to eat".
- **Foursquare Places API:** ratings, photos, hours, tips. Free tier with an API key.
- **OpenStreetMap (Overpass / Nominatim):** free, hours often present, no ratings or photos.

Plan: the server tool behind the components takes a provider as a service (`Places` with `search` and `details`),
starts on MapKit-from-the-phone plus OSM, and adds Google or Foursquare when Shane supplies a key. The key goes in
OpenBao under `shared/places/`. This is one of the items for Shane's list at the end.
