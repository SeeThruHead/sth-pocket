import { native } from "./Native.ts"
import * as Polyfills from "./Polyfills.ts"

type Callback = () => void

const timers = new Map<number, Callback>()
const requests = new Map<number, { readonly ok: (body: string) => void; readonly fail: (body: string) => void }>()
const ids = { next: 1 }

const nextId = (): number => ids.next++

const setTimer = (callback: Callback, millis: number | undefined): number => {
  const id = nextId()
  timers.set(id, callback)
  native().schedule(id, Math.max(0, millis ?? 0))
  return id
}

const clearTimer = (id: number | undefined): void => {
  if (id === undefined || !timers.has(id)) return
  timers.delete(id)
  native().cancel(id)
}

const setRepeating = (callback: Callback, millis: number | undefined): number => {
  const id = nextId()
  const tick = (): void => {
    timers.set(id, tick)
    native().schedule(id, Math.max(1, millis ?? 0))
    callback()
  }
  timers.set(id, tick)
  native().schedule(id, Math.max(1, millis ?? 0))
  return id
}

export const fire = (id: number): void => {
  const callback = timers.get(id)
  if (callback === undefined) return
  timers.delete(id)
  callback()
}

export const request = (body: string): Promise<string> =>
  new Promise((ok, fail) => {
    const id = nextId()
    requests.set(id, { ok, fail })
    native().request(id, body)
  })

export const resolve = (id: number, ok: boolean, body: string): void => {
  const pending = requests.get(id)
  if (pending === undefined) return
  requests.delete(id)
  return ok ? pending.ok(body) : pending.fail(body)
}

const format = (args: ReadonlyArray<unknown>): string =>
  args.map((arg) => (typeof arg === "string" ? arg : safeJson(arg))).join(" ")

const safeJson = (value: unknown): string => {
  try {
    return value instanceof Error ? `${value.name}: ${value.message}\n${value.stack ?? ""}` : JSON.stringify(value)
  } catch {
    return String(value)
  }
}

const fillRandom = <T extends ArrayBufferView>(array: T): T => {
  new Uint8Array(array.buffer, array.byteOffset, array.byteLength).forEach((_, index, bytes) => {
    bytes[index] = Math.floor(Math.random() * 256)
  })
  return array
}

const install = (): void => {
  const g = globalThis as Record<string, unknown>
  const logAt = (level: string) => (...args: ReadonlyArray<unknown>) => native().log(level, format(args))
  Object.assign(g, {
    setTimeout: (callback: Callback, millis?: number) => setTimer(callback, millis),
    clearTimeout: clearTimer,
    setInterval: (callback: Callback, millis?: number) => setRepeating(callback, millis),
    clearInterval: clearTimer,
    queueMicrotask: (callback: Callback) => void Promise.resolve().then(callback),
    console: { log: logAt("info"), info: logAt("info"), debug: logAt("debug"), warn: logAt("warn"), error: logAt("error"), trace: logAt("debug") },
    performance: { now: () => native().now(), timeOrigin: Date.now() - native().now() },
    crypto: { randomUUID: () => native().uuid(), getRandomValues: fillRandom }
  })
}

install()
Polyfills.install()
