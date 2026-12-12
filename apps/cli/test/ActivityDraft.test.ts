import { describe, expect, it } from "@effect/vitest"
import { Activity, Ids } from "@sth-pocket/protocol"
import { Option, Result } from "effect"
import * as ActivityDraft from "../src/ActivityDraft.ts"
import * as Moment from "../src/Moment.ts"

const none: ActivityDraft.Flags = {
  kind: Option.none(),
  title: Option.none(),
  subtitle: Option.none(),
  step: Option.none(),
  status: Option.none(),
  progress: Option.none(),
  indeterminate: false,
  eta: Option.none(),
  target: Option.none()
}

const deploying = Activity.ProgressState.make({
  title: "Deploy sth-encode",
  subtitle: "STHDEV",
  progress: Activity.KnownProgress.make({ value: 0.1 }),
  step: "build",
  status: "running"
})

const now = Ids.EpochMillis.make(1_765_540_800_000)

describe("activity drafts", () => {
  it("an update keeps the last state's title and subtitle and takes the new progress and step", () => {
    const drafted = ActivityDraft.stateInput({
      base: Option.some(deploying),
      flags: { ...none, progress: Option.some(0.6), step: Option.some("test") },
      verb: "update"
    })

    expect(drafted).toEqual(Result.succeed({
      _tag: "progress",
      title: "Deploy sth-encode",
      subtitle: "STHDEV",
      progress: { _tag: "fraction", value: 0.6 },
      step: "test",
      status: "running"
    }))
  })

  it("ending a progress activity marks it done and full unless told otherwise", () => {
    const drafted = ActivityDraft.stateInput({ base: Option.some(deploying), flags: none, verb: "end" })

    expect(drafted).toEqual(Result.succeed({
      _tag: "progress",
      title: "Deploy sth-encode",
      subtitle: "STHDEV",
      progress: { _tag: "fraction", value: 1 },
      step: "build",
      status: "done"
    }))
  })

  it("a start with no kind and nothing to go on asks for --kind", () => {
    const drafted = ActivityDraft.stateInput({ base: Option.none(), flags: none, verb: "start" })

    expect(Result.isFailure(drafted)).toBe(true)
  })

  it("a countdown needs a target", () => {
    const drafted = ActivityDraft.stateInput({
      base: Option.none(),
      flags: { ...none, kind: Option.some("countdown"), title: Option.some("Pizza") },
      verb: "start"
    })

    expect(Result.isFailure(drafted)).toBe(true)
  })
})

describe("moments", () => {
  it.each([
    ["+10m", Option.some(now + 600_000)],
    ["+2h", Option.some(now + 7_200_000)],
    ["1765540900000", Option.some(1_765_540_900_000)],
    ["2026-12-12T12:00:00Z", Option.some(Date.UTC(2026, 11, 12, 12))],
    ["soon", Option.none()]
  ])("%s", (text, expected) => {
    expect(Moment.at({ text, now })).toEqual(expected)
  })
})
