import MapKit
import SwiftUI

extension Coordinate {
  var location: CLLocationCoordinate2D { CLLocationCoordinate2D(latitude: lat, longitude: lng) }
}

enum PlaceText {
  static func distance(_ metres: Double) -> String {
    metres < 1000 ? "\(Int(metres.rounded())) m" : String(format: "%.1f km", metres / 1000)
  }

  static func facts(_ place: Place) -> String {
    [
      place.category.isEmpty ? nil : place.category,
      place.rating.map { String(format: "★ %.1f", $0) },
      place.distanceMetres.map(distance)
    ].compactMap { $0 }.joined(separator: " · ")
  }

  static func minutes(_ seconds: Double) -> String { "\(max(1, Int((seconds / 60).rounded()))) min walk" }
}

struct OpenChip: View {
  let open: Bool

  var body: some View {
    Text(open ? "open now" : "closed")
      .font(.caption2.weight(.semibold))
      .padding(.horizontal, 8)
      .padding(.vertical, 3)
      .background((open ? Color.green : Color.gray).opacity(0.16), in: Capsule())
      .foregroundStyle(open ? Color.green : Color.secondary)
  }
}

struct PlaceCardView: View {
  let card: PlaceCardNode
  let context: RenderContext

  private var place: Place { card.place }

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      if let photo = place.photoUrl {
        AsyncImage(url: URL(string: photo.rawValue)) { $0.resizable().scaledToFill() } placeholder: { Rectangle().fill(Color.secondary.opacity(0.12)) }
          .frame(height: context.compact ? 90 : 130)
          .frame(maxWidth: .infinity)
          .clipped()
      }
      VStack(alignment: .leading, spacing: 6) {
        HStack(alignment: .firstTextBaseline) {
          Text(place.name).font(.headline)
          Spacer(minLength: 8)
          if let open = place.openNow { OpenChip(open: open) }
        }
        Text(PlaceText.facts(place)).font(.subheadline).foregroundStyle(.secondary)
        if !place.address.isEmpty {
          Text(place.address).font(.caption).foregroundStyle(.secondary)
        }
        WalkingRoute(place: place, preview: card.route, origin: context.origin)
          .frame(height: context.compact ? 110 : 150)
          .clipShape(RoundedRectangle(cornerRadius: 10))
          .onTapGesture { context.send(.directions(place.at)) }
        HStack {
          Button { context.send(.directions(place.at)) } label: {
            Label("Directions in Google Maps", systemImage: "figure.walk")
          }
          .buttonStyle(.borderedProminent)
          if let action = card.action {
            Button("More") { context.send(.action(card.id, action, input: nil)) }.buttonStyle(.bordered)
          }
        }
      }
      .padding(12)
    }
    .background(Color.secondary.opacity(0.08), in: RoundedRectangle(cornerRadius: 14))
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
  let place: Place
  let preview: RoutePreview?
  let origin: Coordinate?
  @State private var model = RouteModel()

  var body: some View {
    ZStack(alignment: .bottomLeading) {
      Map(initialPosition: .automatic, interactionModes: []) {
        Marker(place.name, coordinate: place.at.location)
        if let origin { Marker("You", systemImage: "person.fill", coordinate: origin.location).tint(.blue) }
        if let route = model.route {
          MapPolyline(route.polyline).stroke(.blue, lineWidth: 4)
        } else if let path = preview?.path, path.count > 1 {
          MapPolyline(coordinates: path.map(\.location)).stroke(.blue, lineWidth: 4)
        }
      }
      Text(caption)
        .font(.caption.weight(.semibold))
        .padding(6)
        .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 6))
        .padding(6)
    }
    .task(id: [origin, Optional(place.at)]) { await load() }
  }

  private var caption: String {
    if let route = model.route { return PlaceText.minutes(route.expectedTravelTime) }
    if let seconds = preview?.durationSeconds { return PlaceText.minutes(Double(seconds)) }
    return model.failed ? "walking route unavailable" : "finding walking route…"
  }

  private func load() async {
    guard let origin else { return }
    let request = MKDirections.Request()
    request.source = MKMapItem(location: CLLocation(latitude: origin.lat, longitude: origin.lng), address: nil)
    request.destination = MKMapItem(location: CLLocation(latitude: place.at.lat, longitude: place.at.lng), address: nil)
    request.transportType = .walking
    let routes = try? await MKDirections(request: request).calculate().routes
    model.route = routes?.first
    model.failed = routes?.first == nil
  }
}

struct PinsMap: View {
  let pins: [MapPin]
  let origin: Coordinate?
  let context: RenderContext
  let nodeId: NodeId

  var body: some View {
    Map(initialPosition: .automatic) {
      ForEach(Array(pins.enumerated()), id: \.offset) { _, pin in
        Annotation(pin.label, coordinate: pin.at.location) {
          Image(systemName: "mappin.circle.fill")
            .font(.title2)
            .foregroundStyle(.white, .red)
            .onTapGesture { tap(pin) }
        }
      }
      if let origin { Marker("You", systemImage: "person.fill", coordinate: origin.location).tint(.blue) }
    }
  }

  private func tap(_ pin: MapPin) {
    guard let action = pin.action else { return context.send(.directions(pin.at)) }
    context.send(.action(nodeId, action, input: nil))
  }
}

struct PlaceListView: View {
  let places: [Place]
  let context: RenderContext
  let nodeId: NodeId

  var body: some View {
    VStack(spacing: 0) {
      ForEach(Array(places.enumerated()), id: \.offset) { index, place in
        Button { context.send(.action(nodeId, .sendTurn(SendTurnAction(text: "Tell me about \(place.name)")), input: nil)) } label: {
          row(place)
        }
        .buttonStyle(.plain)
        if index < places.count - 1 { Divider() }
      }
    }
  }

  private func row(_ place: Place) -> some View {
    HStack(spacing: 10) {
      AsyncImage(url: place.photoUrl.flatMap { URL(string: $0.rawValue) }) { $0.resizable().scaledToFill() } placeholder: { Rectangle().fill(Color.secondary.opacity(0.12)) }
        .frame(width: 48, height: 48)
        .clipShape(RoundedRectangle(cornerRadius: 8))
      VStack(alignment: .leading, spacing: 2) {
        Text(place.name).font(.subheadline.weight(.semibold))
        Text(PlaceText.facts(place)).font(.caption).foregroundStyle(.secondary)
      }
      Spacer(minLength: 4)
      if let open = place.openNow { OpenChip(open: open) }
    }
    .padding(.vertical, 6)
    .contentShape(Rectangle())
  }
}
