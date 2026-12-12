import { deflateSync } from "node:zlib"

const width = 480

const height = 300

const crcTable = Array.from({ length: 256 }, (_, n) =>
  Array.from({ length: 8 }).reduce<number>((c) => (c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1), n)
)

const crc32 = (bytes: Uint8Array): number =>
  (bytes.reduce((crc, byte) => (crcTable[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0

const uint32 = (value: number): Uint8Array => new Uint8Array([value >>> 24, value >>> 16, value >>> 8, value].map((b) => b & 0xff))

const chunk = (type: string, data: Uint8Array): Uint8Array => {
  const typed = new Uint8Array([...new TextEncoder().encode(type), ...data])

  return new Uint8Array([...uint32(data.length), ...typed, ...uint32(crc32(typed))])
}

const hue = (name: string): number => [...name].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 360, 7)

const rgb = (h: number, lightness: number): readonly [number, number, number] => {
  const a = 0.45 * Math.min(lightness, 1 - lightness)
  const channel = (n: number) => {
    const k = (n + h / 30) % 12

    return Math.round(255 * (lightness - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))))
  }

  return [channel(0), channel(8), channel(4)]
}

const pixels = (name: string): Uint8Array => {
  const base = hue(name)
  const rowBytes = width * 3 + 1

  return Uint8Array.from({ length: rowBytes * height }, (_, index) => {
    const y = Math.floor(index / rowBytes)
    const offset = index % rowBytes
    if (offset === 0) return 0
    const x = Math.floor((offset - 1) / 3)
    const wave = Math.sin(x / 37 + y / 23) * 0.06
    const colour = rgb((base + x / 8) % 360, 0.42 + (y / height) * 0.3 + wave)

    return colour[(offset - 1) % 3] ?? 0
  })
}

export const photoPng = (name: string): Uint8Array => {
  const header = new Uint8Array([...uint32(width), ...uint32(height), 8, 2, 0, 0, 0])

  return new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ...chunk("IHDR", header),
    ...chunk("IDAT", deflateSync(pixels(name))),
    ...chunk("IEND", new Uint8Array())
  ])
}
