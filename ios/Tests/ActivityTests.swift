import Foundation
import Testing

@Suite("Live Activity state machine")
struct ActivityReducerTests {
  private func changed(_ state: AppState, _ changes: ServerActivityChange...) -> Step {
    Reducer.reduce(state, .rpc(generation: state.generation, .activityChanged(changes)))
  }

  private func tripStarted(_ state: AppState = Samples.live()) -> AppState {
    changed(state, .start(Samples.tripId, title: "To the Colosseum", state: Samples.route(), staleAt: nil)).0
  }

  @Test func aSocketStartStartsTheActivity() {
    let (state, effects) = changed(Samples.live(), .start(Samples.deployId, title: "Deploy", state: Samples.deploy(0.1), staleAt: EpochMillis(9)))

    #expect(state.activities[Samples.deployId]?.state == Samples.deploy(0.1))
    #expect(effects == [.startActivity(.of(Samples.deployId, title: "Deploy"), Samples.deploy(0.1), staleAt: EpochMillis(9))])
  }

  @Test func aStartForAKnownIdActsAsAnUpdate() {
    let (started, _) = changed(Samples.live(), .start(Samples.deployId, title: "Deploy", state: Samples.deploy(0.1), staleAt: nil))
    let (state, effects) = changed(started, .start(Samples.deployId, title: "Deploy", state: Samples.deploy(0.5), staleAt: nil))

    #expect(state.activities.count == 1)
    #expect(effects == [.updateActivity(Samples.deployId, Samples.deploy(0.5), staleAt: nil)])
  }

  @Test func anUpdateChangesTheState() {
    let (started, _) = changed(Samples.live(), .start(Samples.deployId, title: "Deploy", state: Samples.deploy(0.1), staleAt: nil))
    let (state, effects) = changed(started, .update(Samples.deployId, state: Samples.deploy(0.6), staleAt: EpochMillis(5)))

    #expect(state.activities[Samples.deployId]?.state == Samples.deploy(0.6))
    #expect(effects == [.updateActivity(Samples.deployId, Samples.deploy(0.6), staleAt: EpochMillis(5))])
  }

  @Test func anEndRemovesItAndEndsItWithItsDismissal() {
    let (started, _) = changed(Samples.live(), .start(Samples.deployId, title: "Deploy", state: Samples.deploy(0.1), staleAt: nil))
    let (state, effects) = changed(started, .end(Samples.deployId, state: Samples.deploy(1, status: .done), dismissal: .after(seconds: 1800)))

    #expect(state.activities.isEmpty)
    #expect(effects == [.endActivity(Samples.deployId, Samples.deploy(1, status: .done), .after(seconds: 1800))])
  }

  @Test func updatesAndEndsForUnknownIdsAreIgnored() {
    let live = Samples.live()
    let (updated, updating) = changed(live, .update(Samples.deployId, state: Samples.deploy(0.6), staleAt: nil))
    let (ended, ending) = changed(live, .end(Samples.deployId, state: Samples.deploy(1), dismissal: .immediate))

    #expect(updated == live)
    #expect(updating.isEmpty)
    #expect(ended.activities.isEmpty)
    #expect(ending.isEmpty)
  }

  @Test func anActivityStartedByPushIsFollowedWithoutStartingItAgain() {
    let (state, effects) = Reducer.reduce(Samples.live(), .activityAppeared(Samples.deployId, title: "Deploy", Samples.deploy(0.2)))
    let (again, repeated) = Reducer.reduce(state, .activityAppeared(Samples.deployId, title: "Deploy", Samples.deploy(0.2)))

    #expect(state.activities[Samples.deployId] != nil)
    #expect(effects.isEmpty)
    #expect(again == state)
    #expect(repeated.isEmpty)
  }

  @Test func aPushedUpdateIsRecordedWithoutBeingShownAgain() {
    let (appeared, _) = Reducer.reduce(Samples.live(), .activityAppeared(Samples.deployId, title: "Deploy", Samples.deploy(0.2)))
    let (state, effects) = Reducer.reduce(appeared, .activityPushed(Samples.deployId, Samples.deploy(0.8)))

    #expect(state.activities[Samples.deployId]?.state == Samples.deploy(0.8))
    #expect(effects.isEmpty)
  }

  @Test func aRouteStartWithAKnownPositionAsksForDirectionsAMapAndTracking() {
    let located = with(Samples.live()) { $0.location = Samples.location(Samples.pantheon, 10_000) }
    let (_, effects) = changed(located, .start(Samples.tripId, title: "To the Colosseum", state: Samples.route(), staleAt: nil))

    #expect(effects.contains(.findDirections(DirectionsRequest(id: Samples.tripId, from: Samples.pantheon, to: Samples.colosseum, mode: .walk))))
    #expect(effects.contains(.renderSnapshot(SnapshotRequest(id: Samples.tripId, ref: MapSnapshotRef("trip-colosseum-1"), from: Samples.pantheon, to: Samples.colosseum, path: []))))
    #expect(effects.last == .trackRoute(true))
  }

  @Test func movingAlongShrinksTheDistanceAndRaisesProgress() {
    let started = tripStarted()
    let (first, _) = Reducer.reduce(started, .locationUpdated(Samples.location(Samples.pantheon, 10_000), Samples.stamp(1, at: 10_000)))
    let (moved, effects) = Reducer.reduce(first, .locationUpdated(Samples.location(Samples.piazzaVenezia, 200_000), Samples.stamp(2, at: 200_000)))
    let before = first.activities[Samples.tripId]?.route
    let after = moved.activities[Samples.tripId]?.route

    #expect((after?.remainingMetres ?? 0) < (before?.remainingMetres ?? 0))
    #expect((after?.progress ?? 0) > 0.3)
    #expect((after?.progress ?? 1) < 1)
    #expect(effects.contains { if case .updateActivity(Samples.tripId, _, _) = $0 { true } else { false } })
  }

  @Test func directionsSetTheEtaAndNextStep() {
    let started = tripStarted(with(Samples.live()) { $0.location = Samples.location(Samples.pantheon, 10_000) })
    let directions = RouteDirections(from: Samples.pantheon, travel: Travel(seconds: 1200, metres: 2000, steps: [RouteStep(instruction: "Start on Via della Rotonda", metresToGo: 2000), RouteStep(instruction: "Turn right onto Via del Seminario", metresToGo: 1880)]), path: [Samples.pantheon, Samples.colosseum])
    let (state, effects) = Reducer.reduce(started, .directionsFound(Samples.tripId, directions, Samples.stamp(3, at: 10_000)))
    let route = state.activities[Samples.tripId]?.route

    #expect(route?.nextStep == "Turn right onto Via del Seminario")
    #expect(abs((route?.remainingMetres ?? 0) - 2000) < 1)
    #expect(route?.eta == EpochMillis(10_000 + 1_200_000))
    #expect(effects.contains { if case .renderSnapshot = $0 { true } else { false } })
  }

  @Test func arrivingEndsWithAnArrivedStateAndReportsIt() {
    let started = tripStarted()
    let stamp = Samples.stamp(4, at: 900_000)
    let (state, effects) = Reducer.reduce(started, .locationUpdated(Samples.location(Samples.colosseum, 900_000), stamp))
    let arrived = ActivityState.route(RouteActivityState(destination: RouteDestination(name: "Colosseum", at: Samples.colosseum), mode: .walk, remainingMetres: 0, eta: EpochMillis(900_000), progress: 1, nextStep: "Arrived", mapSnapshot: nil))
    let report = ActivityEndedLocally(idempotencyKey: stamp.key, activityId: Samples.tripId, reason: .arrived, state: arrived, endedAt: stamp.at)

    #expect(state.activities.isEmpty)
    #expect(state.outbox == [.activityEnded(report)])
    #expect(effects.contains(.endActivity(Samples.tripId, arrived, .after(seconds: 120))))
    #expect(effects.contains(.send(.reportActivityEnded(report))))
    #expect(effects.last == .trackRoute(false))
  }

  @Test func theUserDismissingItReportsDismissed() {
    let started = tripStarted()
    let stamp = Samples.stamp(5, at: 50_000)
    let (state, effects) = Reducer.reduce(started, .activityLifecycle(Samples.tripId, .dismissed, stamp))

    #expect(state.activities.isEmpty)
    #expect(state.outbox.first?.payload == .activityEnded(ActivityEndedLocally(idempotencyKey: stamp.key, activityId: Samples.tripId, reason: .dismissed, state: Samples.route(), endedAt: stamp.at)))
    #expect(effects.contains(.trackRoute(false)))
  }

  @Test func aDismissalAfterTheAppEndedItReportsNothing() {
    let (ended, _) = changed(tripStarted(), .end(Samples.tripId, state: Samples.route(), dismissal: .immediate))
    let (state, effects) = Reducer.reduce(ended, .activityLifecycle(Samples.tripId, .dismissed, Samples.stamp(6)))

    #expect(state == ended)
    #expect(effects.isEmpty)
  }

  @Test func aPushStartTokenIsRegisteredOnceThroughTheOutbox() {
    let (state, effects) = Reducer.reduce(Samples.live(), .activityStartTokenArrived("start-token", Samples.stamp(7)))
    let (again, repeated) = Reducer.reduce(state, .activityStartTokenArrived("start-token", Samples.stamp(8)))
    let item = OutboxItem.activityStartToken(ActivityStartToken(deviceId: Samples.deviceId, token: "start-token"), Samples.stamp(7))

    #expect(state.outbox == [item])
    #expect(effects == [.saveOutbox(item), .send(.registerActivityStartToken(Samples.stamp(7).key, ActivityStartToken(deviceId: Samples.deviceId, token: "start-token")))])
    #expect(again == state)
    #expect(repeated.isEmpty)
  }

  @Test func anUpdateTokenIsRegisteredOnlyForAKnownActivity() {
    let (unknown, ignored) = Reducer.reduce(Samples.live(), .activityUpdateTokenArrived(Samples.tripId, "update-token", Samples.stamp(9)))
    let (state, _) = Reducer.reduce(tripStarted(), .activityUpdateTokenArrived(Samples.tripId, "update-token", Samples.stamp(9)))

    #expect(unknown.outbox.isEmpty)
    #expect(ignored.isEmpty)
    #expect(state.outbox.first?.payload == .activityUpdateToken(ActivityUpdateToken(deviceId: Samples.deviceId, activityId: Samples.tripId, token: "update-token")))
    #expect(state.activities[Samples.tripId]?.updateToken == "update-token")
  }

  @Test func anAcknowledgedReportLeavesTheOutboxQuietly() {
    let (reported, _) = Reducer.reduce(tripStarted(), .activityLifecycle(Samples.tripId, .dismissed, Samples.stamp(10)))
    let (state, effects) = Reducer.reduce(reported, .rpc(generation: reported.generation, .activitySettled(Samples.stamp(10).key, .rejected("ActivityNotFound"))))

    #expect(state.outbox.isEmpty)
    #expect(state.problem == nil)
    #expect(effects == [.deleteOutbox(Samples.stamp(10).key)])
  }
}

@Suite("Live Activity reconcile")
struct ActivityReconcileTests {
  private let deployStart = AppEffect.startActivity(.of(Samples.deployId, title: "Deploy sth-encode"), Samples.deploy(0.1), staleAt: nil)

  private func startedInBackground(_ staleAt: EpochMillis? = nil) -> Step {
    let change = ServerActivityChange.start(Samples.deployId, title: "Deploy sth-encode", state: Samples.deploy(0.1), staleAt: staleAt)
    let (asked, _) = Reducer.reduce(Samples.live(), .rpc(generation: 1, .activityChanged([change])))
    return Reducer.reduce(asked, .activityStartFailed(Samples.deployId))
  }

  private func appeared(_ state: AppState) -> AppState {
    Reducer.reduce(state, .activityAppeared(Samples.deployId, title: "Deploy sth-encode", Samples.deploy(0.1))).0
  }

  private func snapshot(_ state: AppState, _ live: ServerActivity...) -> Step {
    Reducer.reduce(state, .rpc(generation: state.generation, .activityChanged([.snapshot(live)])))
  }

  private func reconnected(_ state: AppState, at now: Int) -> Step {
    let (closed, _) = Reducer.reduce(state, .socketClosed(generation: state.generation, reason: "gone"))
    let (connecting, _) = Reducer.reduce(closed, .reconnectDue)
    return Reducer.reduce(connecting, .socketOpened(generation: connecting.generation, at: EpochMillis(now)))
  }

  @Test func aStartThatFailsInTheBackgroundWaitsAndSaysSoOnce() {
    let (waiting, effects) = startedInBackground()
    let (again, repeated) = Reducer.reduce(with(waiting) { $0.localActivities[Samples.deployId] = .starting }, .activityStartFailed(Samples.deployId))

    #expect(waiting.activities[Samples.deployId] != nil)
    #expect(waiting.localActivities[Samples.deployId] == .waiting)
    #expect(effects == [.notifyLocally(LocalNotice(id: "activity-waiting-deploy-42", body: "Deploy sth-encode is waiting, open Pocket to show it"))])
    #expect(again.localActivities[Samples.deployId] == .waiting)
    #expect(repeated.isEmpty)
  }

  @Test func becomingActiveStartsAWaitingActivityOnce() {
    let (waiting, _) = startedInBackground()
    let (starting, effects) = Reducer.reduce(waiting, .becameActive(at: EpochMillis(1000)))
    let (_, again) = Reducer.reduce(starting, .becameActive(at: EpochMillis(2000)))
    let (_, afterShown) = Reducer.reduce(appeared(starting), .becameActive(at: EpochMillis(3000)))

    #expect(effects == [deployStart])
    #expect(starting.localActivities[Samples.deployId] == .starting)
    #expect(again.isEmpty)
    #expect(afterShown.isEmpty)
  }

  @Test func showingTheWaitingActivityWithdrawsItsNotice() {
    let (waiting, _) = startedInBackground()
    let (starting, _) = Reducer.reduce(waiting, .becameActive(at: EpochMillis(1000)))
    let (shown, effects) = Reducer.reduce(starting, .activityAppeared(Samples.deployId, title: "Deploy sth-encode", Samples.deploy(0.1)))

    #expect(shown.localActivities[Samples.deployId] == .running)
    #expect(effects == [.withdrawLocalNotice("activity-waiting-deploy-42")])
  }

  @Test func aReconnectStartsAWaitingActivityButNeverAShownOne() {
    let (waiting, _) = startedInBackground()
    let (_, whileWaiting) = reconnected(waiting, at: 1000)
    let (shown, _) = Reducer.reduce(appeared(waiting), .rpc(generation: waiting.generation, .activityChanged([.start(Samples.deployId, title: "Deploy sth-encode", state: Samples.deploy(0.1), staleAt: nil)])))
    let (_, afterShown) = reconnected(shown, at: 2000)

    #expect(whileWaiting.filter(\.isStart) == [deployStart])
    #expect(afterShown.filter(\.isStart).isEmpty)
  }

  @Test func theServerReplayAfterAReconnectDoesNotStartItAgain() {
    let (waiting, _) = startedInBackground()
    let (reconnecting, starting) = reconnected(waiting, at: 1000)
    let replay = ServerActivityChange.snapshot([ServerActivity(id: Samples.deployId, title: "Deploy sth-encode", state: Samples.deploy(0.1), staleAt: nil)])
    let (_, replayed) = Reducer.reduce(reconnecting, .rpc(generation: reconnecting.generation, .activityChanged([replay])))

    #expect(starting.filter(\.isStart) == [deployStart])
    #expect(replayed.filter(\.isStart).isEmpty)
  }

  @Test func aShownActivityMissingFromAFreshSnapshotIsEndedAndDismissedAtOnce() {
    let shown = appeared(startedInBackground().0)
    let (ended, effects) = snapshot(shown)
    let (_, afterwards) = Reducer.reduce(ended, .becameActive(at: EpochMillis(5000)))

    #expect(effects == [.endActivity(Samples.deployId, Samples.deploy(0.1), .immediate)])
    #expect(ended.activities.isEmpty)
    #expect(ended.localActivities.isEmpty)
    #expect(afterwards.isEmpty)
  }

  @Test func aShownActivityInAFreshSnapshotIsKeptWithItsLatestState() {
    let shown = appeared(startedInBackground().0)
    let latest = ServerActivity(id: Samples.deployId, title: "Deploy sth-encode", state: Samples.deploy(0.6), staleAt: nil)
    let (kept, effects) = snapshot(shown, latest)

    #expect(effects == [.updateActivity(Samples.deployId, Samples.deploy(0.6), staleAt: nil)])
    #expect(kept.activities[Samples.deployId]?.state == Samples.deploy(0.6))
    #expect(kept.localActivities[Samples.deployId] == .running)
  }

  @Test func aWaitingActivityMissingFromAFreshSnapshotIsDroppedWithItsNotice() {
    let (waiting, _) = startedInBackground()
    let (dropped, effects) = snapshot(waiting)
    let (_, active) = Reducer.reduce(dropped, .becameActive(at: EpochMillis(5000)))

    #expect(effects == [.withdrawLocalNotice("activity-waiting-deploy-42")])
    #expect(dropped.activities.isEmpty)
    #expect(dropped.localActivities.isEmpty)
    #expect(dropped.waitNoticed.isEmpty)
    #expect(active.isEmpty)
  }

  @Test func anEndFromTheServerEndsTheShownActivity() {
    let (waiting, _) = startedInBackground()
    let shown = appeared(waiting)
    let end = ServerActivityChange.end(Samples.deployId, state: Samples.deploy(1, status: .done), dismissal: .immediate)
    let (ended, effects) = Reducer.reduce(shown, .rpc(generation: shown.generation, .activityChanged([end])))
    let (_, afterwards) = Reducer.reduce(ended, .becameActive(at: EpochMillis(5000)))

    #expect(effects == [.endActivity(Samples.deployId, Samples.deploy(1, status: .done), .immediate)])
    #expect(ended.activities.isEmpty)
    #expect(ended.localActivities.isEmpty)
    #expect(afterwards.isEmpty)
  }

  @Test func anEndWhileWaitingWithdrawsItsNoticeAndStopsItStartingLater() {
    let (waiting, _) = startedInBackground()
    let end = ServerActivityChange.end(Samples.deployId, state: Samples.deploy(1, status: .done), dismissal: .immediate)
    let (ended, effects) = Reducer.reduce(waiting, .rpc(generation: waiting.generation, .activityChanged([end])))
    let (_, active) = Reducer.reduce(ended, .becameActive(at: EpochMillis(5000)))

    #expect(effects == [.withdrawLocalNotice("activity-waiting-deploy-42")])
    #expect(ended.activities.isEmpty)
    #expect(ended.localActivities.isEmpty)
    #expect(ended.waitNoticed.isEmpty)
    #expect(active.isEmpty)
  }

  @Test func anActivityTheServerEndedIsEndedWhenItShowsUpLocally() {
    let end = ServerActivityChange.end(Samples.deployId, state: Samples.deploy(1, status: .done), dismissal: .byDefault)
    let (ended, _) = Reducer.reduce(Samples.live(), .rpc(generation: 1, .activityChanged([end])))
    let (state, effects) = Reducer.reduce(ended, .activityAppeared(Samples.deployId, title: "Deploy sth-encode", Samples.deploy(0.9)))

    #expect(effects == [.endActivity(Samples.deployId, Samples.deploy(1, status: .done), .byDefault)])
    #expect(state.activities.isEmpty)
    #expect(state.localActivities.isEmpty)
  }

  @Test func aStaleActivityIsNotStarted() {
    let (waiting, _) = startedInBackground(EpochMillis(1000))
    let (_, beforeStale) = Reducer.reduce(waiting, .becameActive(at: EpochMillis(999)))
    let (stillWaiting, afterStale) = Reducer.reduce(waiting, .becameActive(at: EpochMillis(1000)))
    let (_, reconnecting) = reconnected(waiting, at: 5000)

    #expect(beforeStale.filter(\.isStart).count == 1)
    #expect(afterStale.isEmpty)
    #expect(stillWaiting.localActivities[Samples.deployId] == .waiting)
    #expect(reconnecting.filter(\.isStart).isEmpty)
  }
}

private extension AppEffect {
  var isStart: Bool {
    guard case .startActivity = self else { return false }
    return true
  }
}

@Suite("Route maths")
struct RouteMathTests {
  @Test func pantheonToColosseumIsAboutOneAndAHalfKilometres() {
    let metres = RouteMath.metres(Samples.pantheon, Samples.colosseum)

    #expect(metres > 1500)
    #expect(metres < 1650)
  }

  @Test func distanceIsSymmetricAndZeroToItself() {
    #expect(abs(RouteMath.metres(Samples.pantheon, Samples.colosseum) - RouteMath.metres(Samples.colosseum, Samples.pantheon)) < 0.001)
    #expect(RouteMath.metres(Samples.pantheon, Samples.pantheon) == 0)
  }

  @Test(arguments: [(2000.0, 2000.0, 0.0), (2000.0, 1000.0, 0.5), (2000.0, 0.0, 1.0), (2000.0, 2500.0, 0.0), (0.0, 10.0, 1.0)])
  func progressIsTheShareCoveredClampedToOne(_ start: Double, _ remaining: Double, _ expected: Double) {
    #expect(abs(RouteMath.progress(startMetres: start, remainingMetres: remaining) - expected) < 0.0001)
  }

  @Test func theStartIsChosenSoTheServersProgressCarriesOn() {
    let start = RouteMath.startMetres(remaining: 1500, progress: 0.25)

    #expect(start == 2000)
    #expect(abs(RouteMath.progress(startMetres: start, remainingMetres: 1500) - 0.25) < 0.0001)
  }

  @Test func theEtaScalesTheRoutesTimeByTheDistanceLeft() {
    let eta = RouteMath.eta(now: EpochMillis(0), travel: Travel(seconds: 600, metres: 1000, steps: []), remainingMetres: 500)

    #expect(eta == EpochMillis(300_000))
  }

  @Test func theNextStepIsTheFirstManoeuvreStillAhead() {
    let steps = Travel.steps([("", 0), ("Start on Via della Rotonda", 120), ("Turn left onto Via del Corso", 600), ("Arrive", 280)], total: 1000)
    let travel = Travel(seconds: 700, metres: 1000, steps: steps)

    #expect(steps.map(\.metresToGo) == [1000, 880, 280])
    #expect(travel.nextStep(remainingMetres: 1000) == "Turn left onto Via del Corso")
    #expect(travel.nextStep(remainingMetres: 500) == "Arrive")
    #expect(travel.nextStep(remainingMetres: 100) == nil)
  }

  @Test func theMapFramesOnlyTheWalkStillAhead() {
    let walked = Coordinate(lat: 41.9010, lng: 12.4740)
    let venezia = Coordinate(lat: 41.8958, lng: 12.4826)
    let request = SnapshotRequest(id: ActivityId(rawValue: "trip"), ref: MapSnapshotRef(rawValue: "trip-1"), from: venezia, to: Samples.colosseum, path: [walked, Samples.pantheon, venezia, Samples.colosseum])

    #expect(request.walkAhead == [venezia, venezia, Samples.colosseum, Samples.colosseum])
    #expect(RouteMath.pathAhead([], from: venezia).isEmpty)
  }

  @Test func aDetourIsNeverShorterThanTheStraightLine() {
    #expect(RouteMath.detour(routeMetres: 100, from: Samples.pantheon, to: Samples.colosseum) == 1)
    #expect(RouteMath.detour(routeMetres: 2000, from: Samples.pantheon, to: Samples.colosseum) > 1.2)
  }

  @Test func arrivalIsWithinTheRadius() {
    #expect(RouteMath.hasArrived(at: Coordinate(lat: 41.89035, lng: 12.4922), Samples.colosseum))
    #expect(!RouteMath.hasArrived(at: Samples.piazzaVenezia, Samples.colosseum))
  }

  @Test(arguments: [(0.0, "0 m"), (344.0, "340 m"), (999.0, "1000 m"), (1840.0, "1.8 km"), (12_400.0, "12.4 km")])
  func distancesReadNaturally(_ metres: Double, _ text: String) {
    #expect(Distance.text(metres) == text)
  }

  @Test(arguments: [("immediate", ActivityDismissal.immediate), ("default", .byDefault), ("after-30m", .after(seconds: 1800)), ("after-2h", .after(seconds: 7200))])
  func dismissalsParse(_ text: String, _ dismissal: ActivityDismissal) {
    #expect(ActivityDismissal.parse(text) == dismissal)
  }
}
