import { Array as Arr, DateTime, Order } from "effect"
import type * as ViewTree from "./ViewTree.ts"

type Opening = { readonly opens: number; readonly closes: number }

export type Place = {
  readonly id: string
  readonly name: string
  readonly category: string
  readonly address: string
  readonly rating: number
  readonly price: 1 | 2 | 3
  readonly at: ViewTree.Coordinate
  readonly hours: ReadonlyArray<Opening>
}

const hm = (hours: number, minutes = 0) => hours * 60 + minutes

export const places: ReadonlyArray<Place> = [
  {
    id: "armando",
    name: "Armando al Pantheon",
    category: "Roman trattoria",
    address: "Salita de' Crescenzi 31",
    rating: 4.6,
    price: 2,
    at: { lat: 41.89914, lng: 12.47596 },
    hours: [{ opens: hm(12, 30), closes: hm(15) }, { opens: hm(19), closes: hm(23) }]
  },
  {
    id: "ciambella",
    name: "La Ciambella",
    category: "Wine bar and kitchen",
    address: "Via dell'Arco della Ciambella 20",
    rating: 4.5,
    price: 2,
    at: { lat: 41.89758, lng: 12.47498 },
    hours: [{ opens: hm(8), closes: hm(23, 30) }]
  },
  {
    id: "sostegno",
    name: "Osteria del Sostegno",
    category: "Osteria",
    address: "Via delle Colonnelle 5",
    rating: 4.4,
    price: 3,
    at: { lat: 41.90002, lng: 12.47781 },
    hours: [{ opens: hm(12, 30), closes: hm(15) }, { opens: hm(19, 30), closes: hm(23, 59) }]
  },
  {
    id: "supplizio",
    name: "Supplizio",
    category: "Supplì and street food",
    address: "Via dei Banchi Vecchi 143",
    rating: 4.6,
    price: 1,
    at: { lat: 41.8982, lng: 12.4683 },
    hours: [{ opens: hm(11, 30), closes: hm(22) }]
  }
]

const landmarks: ReadonlyArray<{ readonly name: string; readonly at: ViewTree.Coordinate }> = [
  { name: "the Pantheon", at: { lat: 41.8986, lng: 12.4769 } },
  { name: "Trevi Fountain", at: { lat: 41.9009, lng: 12.4833 } },
  { name: "Campo de' Fiori", at: { lat: 41.8956, lng: 12.4722 } },
  { name: "the Vatican", at: { lat: 41.9065, lng: 12.4536 } }
]

export const itinerary = {
  city: "Rome",
  firstDay: "2026-12-11",
  stay: "Hotel near Campo de' Fiori",
  bookings: [{ day: "2026-12-12", time: "15:00", what: "Vatican Museums" }]
} as const

const radians = (degrees: number) => (degrees * Math.PI) / 180

export const metersBetween = (from: ViewTree.Coordinate, to: ViewTree.Coordinate) => {
  const dLat = radians(to.lat - from.lat)
  const dLng = radians(to.lng - from.lng)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(radians(from.lat)) * Math.cos(radians(to.lat)) * Math.sin(dLng / 2) ** 2

  return Math.round(6_371_000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)))
}

const romeMinutes = (now: DateTime.Utc) => {
  const parts = DateTime.toParts(DateTime.setZoneNamedUnsafe(now, "Europe/Rome"))

  return hm(parts.hour, parts.minute)
}

const isOpen = (place: Place, minutes: number) => place.hours.some((slot) => minutes >= slot.opens && minutes < slot.closes)

const clock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`

export const hoursText = (place: Place) => place.hours.map((slot) => `${clock(slot.opens)}–${clock(slot.closes)}`).join(", ")

export const summary =
  (options: { readonly from: ViewTree.Coordinate; readonly now: DateTime.Utc; readonly publicUrl: string }) =>
  (place: Place): typeof ViewTree.PlaceSummary.Type => ({
    id: place.id,
    name: place.name,
    photoUrl: `${options.publicUrl}/places/${place.id}.png`,
    rating: place.rating,
    distanceMeters: metersBetween(options.from, place.at),
    openNow: isOpen(place, romeMinutes(options.now)),
    at: place.at
  })

export const latestClose = (place: Place) => Math.max(...place.hours.map((slot) => slot.closes))

export const byDistanceFrom = (from: ViewTree.Coordinate) =>
  Order.mapInput(Order.Number, (place: Place) => metersBetween(from, place.at))

export const nearestLandmark = (from: ViewTree.Coordinate) =>
  Arr.sort(landmarks, Order.mapInput(Order.Number, (landmark: (typeof landmarks)[number]) => metersBetween(from, landmark.at)))[0]

const nearbyText = (from: ViewTree.Coordinate | null) => {
  if (from === null) return ""
  const near = nearestLandmark(from)
  if (near === undefined) return ""
  if (metersBetween(from, near.at) > 800) return ""

  return ` · near ${near.name}`
}

export const tripDay = (now: DateTime.Utc) =>
  Math.floor((DateTime.toEpochMillis(now) - DateTime.toEpochMillis(DateTime.makeUnsafe(itinerary.firstDay))) / 86_400_000) + 1

export const contextHeader = (options: { readonly from: ViewTree.Coordinate | null; readonly now: DateTime.Utc }) =>
  `${itinerary.city}, day ${tripDay(options.now)}${nearbyText(options.from)}`
