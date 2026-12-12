import { Activity, Ids } from "@sth-pocket/protocol"

const pantheon = { lat: 41.8986, lng: 12.4769 }

const colosseum = { lat: 41.8902, lng: 12.4922 }

const routeState = (fields: {
  readonly remainingMetres: number
  readonly progress: number
  readonly etaAt: Ids.EpochMillis
  readonly nextStep: string
  readonly mapSnapshot?: Ids.MapSnapshotRef
}): Activity.RouteState =>
  Activity.RouteState.make({
    destination: { name: "Colosseum", at: colosseum },
    mode: "walk",
    remainingMetres: fields.remainingMetres,
    eta: fields.etaAt,
    progress: fields.progress,
    nextStep: fields.nextStep,
    ...(fields.mapSnapshot === undefined ? {} : { mapSnapshot: fields.mapSnapshot })
  })

const deployState = (fields: {
  readonly fraction?: number
  readonly step: string
  readonly status: Activity.Status
  readonly eta?: Ids.EpochMillis
}): Activity.ProgressState =>
  Activity.ProgressState.make({
    title: "Deploy sth-encode 2.3",
    subtitle: "STHBAZZ · build 412",
    progress:
      fields.fraction === undefined
        ? Activity.Indeterminate.make({})
        : Activity.KnownProgress.make({ value: fields.fraction }),
    step: fields.step,
    status: fields.status,
    ...(fields.eta === undefined ? {} : { eta: fields.eta })
  })

export const Trip = { pantheon, colosseum, routeState, deployState }
