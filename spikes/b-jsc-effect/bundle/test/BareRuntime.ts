import * as vm from "node:vm"

export type Frame = { readonly version: string; readonly tree: WireNode }

export type WireNode = {
  readonly id: number
  readonly tag: string
  readonly props: Record<string, unknown>
  readonly text?: string
  readonly children?: ReadonlyArray<WireNode>
}

export type BareRuntime = {
  readonly load: (source: string) => void
  readonly pocket: () => any
  readonly frames: () => ReadonlyArray<Frame>
  readonly requests: () => ReadonlyArray<string>
  readonly logs: () => ReadonlyArray<string>
  readonly settle: () => Promise<void>
}

export const make = (answer: (body: string) => { status: number; body: string }): BareRuntime => {
  const frames: Array<Frame> = []
  const requests: Array<string> = []
  const logs: Array<string> = []
  const timers = new Map<number, ReturnType<typeof setTimeout>>()
  const context = vm.createContext({})
  const call = (name: string, ...args: ReadonlyArray<unknown>) => (context as any).__pocket[name](...args)
  ;(context as any).__native = {
    render: (tree: string) => frames.push(JSON.parse(tree)),
    schedule: (id: number, millis: number) => timers.set(id, setTimeout(() => { timers.delete(id); call("fire", id) }, millis)),
    cancel: (id: number) => { clearTimeout(timers.get(id)); timers.delete(id) },
    request: (id: number, body: string) => {
      requests.push(body)
      const reply = answer(body)
      setTimeout(() => call("resolve", id, true, JSON.stringify(reply)), 1)
    },
    log: (level: string, line: string) => logs.push(`${level}: ${line}`),
    now: () => performance.now(),
    uuid: () => crypto.randomUUID()
  }
  return {
    load: (source) => vm.runInContext(source, context),
    pocket: () => (context as any).__pocket,
    frames: () => frames,
    requests: () => requests,
    logs: () => logs,
    settle: () => new Promise((done) => setTimeout(done, 30))
  }
}

export const find = (node: WireNode, matches: (node: WireNode) => boolean): WireNode | undefined =>
  matches(node) ? node : (node.children ?? []).map((child) => find(child, matches)).find((found) => found !== undefined)
