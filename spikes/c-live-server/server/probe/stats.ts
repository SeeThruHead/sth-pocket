import { readFileSync } from "node:fs"

const samples = process.argv.slice(2).flatMap((file) =>
  readFileSync(file, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line))
)
const pct = (sorted: Array<number>, p: number) => sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p))] ?? 0
const groups = Object.groupBy(samples, (sample) => `${sample.network} ${sample.kind}`)
Object.entries(groups).forEach(([name, list]) => {
  const ms = (list ?? []).map((sample) => sample.ms as number).sort((a, b) => a - b)
  console.log(`${name.padEnd(22)} n=${String(ms.length).padStart(3)} min=${ms[0]?.toFixed(1)} p50=${pct(ms, 0.5).toFixed(1)} p90=${pct(ms, 0.9).toFixed(1)} max=${ms.at(-1)?.toFixed(1)}`)
})
