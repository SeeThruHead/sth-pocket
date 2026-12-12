export type NativeBridge = {
  readonly render: (tree: string) => void
  readonly schedule: (id: number, millis: number) => void
  readonly cancel: (id: number) => void
  readonly request: (id: number, body: string) => void
  readonly log: (level: string, line: string) => void
  readonly now: () => number
  readonly uuid: () => string
}

export type PocketExports = {
  readonly start: (props: string, snapshot: string | null) => void
  readonly dispatch: (node: number, event: string, payload: string) => boolean
  readonly snapshot: () => string | null
  readonly stop: () => void
  readonly fire: (id: number) => void
  readonly resolve: (id: number, ok: boolean, body: string) => void
  readonly version: string
}

type NativeGlobals = {
  __native: NativeBridge
  __pocket: PocketExports
}

const globals = globalThis as unknown as NativeGlobals & Record<string, unknown>

export const native = (): NativeBridge => globals.__native

export const publish = (exports: PocketExports): void => {
  globals.__pocket = exports
}
