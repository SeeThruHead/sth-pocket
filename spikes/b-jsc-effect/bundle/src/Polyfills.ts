type Listener = (event: { readonly type: string }) => void

const utf8Encode = (text: string): Uint8Array =>
  Uint8Array.from(unescape(encodeURIComponent(text)), (char) => char.charCodeAt(0))

const utf8Decode = (bytes: Uint8Array): string =>
  decodeURIComponent(escape(Array.from(bytes, (byte) => String.fromCharCode(byte)).join("")))

class PocketTextEncoder {
  readonly encoding = "utf-8"
  encode(text = ""): Uint8Array {
    return utf8Encode(text)
  }
}

class PocketTextDecoder {
  readonly encoding = "utf-8"
  decode(input?: ArrayBufferView | ArrayBuffer): string {
    if (input === undefined) return ""
    if (input instanceof ArrayBuffer) return utf8Decode(new Uint8Array(input))
    return utf8Decode(new Uint8Array(input.buffer, input.byteOffset, input.byteLength))
  }
}

class PocketAbortSignal {
  aborted = false
  reason: unknown = undefined
  onabort: Listener | null = null
  readonly listeners = new Set<Listener>()
  addEventListener(_type: string, listener: Listener): void {
    this.listeners.add(listener)
  }
  removeEventListener(_type: string, listener: Listener): void {
    this.listeners.delete(listener)
  }
  throwIfAborted(): void {
    if (this.aborted) throw this.reason
  }
}

class PocketAbortController {
  readonly signal = new PocketAbortSignal()
  abort(reason?: unknown): void {
    if (this.signal.aborted) return
    this.signal.aborted = true
    this.signal.reason = reason ?? new Error("Aborted")
    const event = { type: "abort" }
    this.signal.onabort?.(event)
    this.signal.listeners.forEach((listener) => listener(event))
  }
}

const missing = (name: string): boolean => !(name in globalThis)

export const install = (): void => {
  const polyfills: ReadonlyArray<readonly [string, unknown]> = [
    ["TextEncoder", PocketTextEncoder],
    ["TextDecoder", PocketTextDecoder],
    ["AbortController", PocketAbortController],
    ["AbortSignal", PocketAbortSignal]
  ]
  polyfills.filter(([name]) => missing(name)).forEach(([name, value]) => Object.assign(globalThis, { [name]: value }))
}
