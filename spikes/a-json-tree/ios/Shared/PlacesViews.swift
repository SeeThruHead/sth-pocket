import MapKit
import SwiftUI

extension Coordinate {
  var location: CLLocationCoordinate2D { CLLocationCoordinate2D(latitude: lat, longitude: lng) }
}

enum Directions {
  static func googleApp(_ to: Coordinate) -> URL {
    URL(string: "comgooglemaps://?daddr=\(to.lat),\(to.lng)&directionsmode=walking")!
  }

  static func googleWeb(_ to: Coordinate) -> URL {
    URL(string: "https://www.google.com/maps/dir/?api=1&destination=\(to.lat),\(to.lng)&travelmode=walking")!
  }
}

private func distanceText(_ meters: Double) -> String {
  meters < 1000 ? "\(Int(meters)) m" : String(format: "%.1f km", meters / 1000)
}

struct OpenChip: View {
  let open: Bool

  var body: some View {
    Text(open ? "open now" : "closed")
      .font(.caption2.weight(.semibold))
      .padding(.horizontal, 8)
      .padding(.vertical, 3)
      .background((open ? Color.green : Color.gray).opacity(0.18), in: Capsule())
      .foregroundStyle(open ? Color.green : Color.secondary)
  }
}

struct Photo: View {
  let url: String

  var body: some View {
    AsyncImage(url: URL(string: url)) { image in
      image.resizable().scaledToFill()
    } placeholder: {
      Rectangle().fill(.quaternary)
    }
  }
}

struct PlaceCardView: View {
  let place: PlaceSummary
  let category: String
  let address: String
  let hours: String
  let context: TreeContext

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      Photo(url: place.photoUrl).frame(height: 140).clipped()
      VStack(alignment: .leading, spacing: 6) {
        HStack {
          Text(place.name).font(.headline)
          Spacer()
          OpenChip(open: place.openNow)
        }
        Text("\(category) · ★ \(place.rating, specifier: "%.1f") · \(distanceText(place.distanceMeters))")
          .font(.subheadline)
          .foregroundStyle(.secondary)
        Text("\(address) · \(hours)").font(.caption).foregroundStyle(.secondary)
        WalkingRoute(to: place.at, name: place.name, origin: context.origin)
          .frame(height: 150)
          .clipShape(RoundedRectangle(cornerRadius: 10))
          .onTapGesture { context.openDirections(place.at) }
        Button {
          context.openDirections(place.at)
        } label: {
          Label("Directions in Google Maps", systemImage: "figure.walk")
        }
        .buttonStyle(.borderedProminent)
      }
      .padding(.horizontal, 12)
      .padding(.bottom, 12)
    }
    .background(.background.secondary, in: RoundedRectangle(cornerRadius: 14))
    .clipShape(RoundedRectangle(cornerRadius: 14))
  }
}

@MainActor
@Observable
final class RouteModel {
  var route: MKRoute?
  var failed = false
}

struct WalkingRoute: View {
  let to: Coordinate
  let name: String
  let origin: Coordinate?
  @State private var model = RouteModel()

  var body: some View {
    ZStack(alignment: .bottomLeading) {
      Map(initialPosition: .automatic, interactionModes: []) {
        Marker(name, coordinate: to.location)
        if let origin { Marker("You", systemImage: "person.fill", coordinate: origin.location).tint(.blue) }
        if let route = model.route { MapPolyline(route.polyline).stroke(.blue, lineWidth: 4) }
      }
      Text(caption)
        .font(.caption.weight(.semibold))
        .padding(6)
        .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 6))
        .padding(6)
    }
    .task(id: to) { await load() }
  }

  private var caption: String {
    if let route = model.route { return "\(Int((route.expectedTravelTime / 60).rounded())) min walk" }
    return model.failed ? "walking route unavailable" : "finding walking route…"
  }

  private func load() async {
    guard let origin else { model.failed = true; return }
    let request = MKDirections.Request()
    request.source = MKMapItem(location: CLLocation(latitude: origin.lat, longitude: origin.lng), address: nil)
    request.destination = MKMapItem(location: CLLocation(latitude: to.lat, longitude: to.lng), address: nil)
    request.transportType = .walking
    do {
      model.route = try await MKDirections(request: request).calculate().routes.first
    } catch {
      model.failed = true
    }
  }
}

struct PinsMap: View {
  let pins: [MapPin]
  let origin: Coordinate?
  let context: TreeContext

  var body: some View {
    Map(initialPosition: .automatic) {
      ForEach(pins, id: \.id) { pin in
        Annotation(pin.name, coordinate: pin.at.location) {
          Image(systemName: "fork.knife.circle.fill")
            .font(.title2)
            .foregroundStyle(.white, .red)
            .onTapGesture { context.onAction(.say(text: "Tell me about \(pin.name)")) }
        }
      }
      if let origin { Marker("You", systemImage: "person.fill", coordinate: origin.location).tint(.blue) }
    }
  }
}

struct PlaceListView: View {
  let places: [PlaceSummary]
  let context: TreeContext

  var body: some View {
    VStack(spacing: 0) {
      ForEach(places, id: \.id) { place in
        Button {
          context.onAction(.say(text: "Tell me about \(place.name)"))
        } label: {
          HStack(spacing: 10) {
            Photo(url: place.photoUrl).frame(width: 52, height: 52).clipShape(RoundedRectangle(cornerRadius: 8))
            VStack(alignment: .leading, spacing: 2) {
              Text(place.name).font(.subheadline.weight(.semibold)).foregroundStyle(.primary)
              Text("★ \(place.rating, specifier: "%.1f") · \(distanceText(place.distanceMeters))")
                .font(.caption)
                .foregroundStyle(.secondary)
            }
            Spacer()
            OpenChip(open: place.openNow)
          }
          .padding(.vertical, 6)
        }
        .buttonStyle(.plain)
        if place.id != places.last?.id { Divider() }
      }
    }
  }
}

struct FollowUpsView: View {
  let items: [String]
  let context: TreeContext

  var body: some View {
    ScrollView(.horizontal, showsIndicators: false) {
      HStack {
        ForEach(items, id: \.self) { item in
          Button(item) { context.onAction(.say(text: item)) }
            .buttonStyle(.bordered)
            .buttonBorderShape(.capsule)
            .font(.subheadline)
        }
      }
    }
  }
}
