const entries = ["v1", "v2"].filter((name) => Bun.file(`bundle/src/${name}.ts`).size > 0)

const build = (name: string) =>
  Bun.build({
    entrypoints: [`bundle/src/${name}.ts`],
    outdir: "dist",
    naming: `${name}.js`,
    target: "browser",
    format: "iife",
    minify: true,
    conditions: ["production"],
    define: { "process.env.NODE_ENV": '"production"' }
  }).then((result) => {
    if (!result.success) throw new AggregateError(result.logs, `bundle ${name} failed`)
    return Bun.file(`dist/${name}.js`).bytes().then((bytes) => ({
      name,
      bytes: bytes.length,
      gzip: Bun.gzipSync(bytes).length
    }))
  })

const sizes = await Promise.all(entries.map(build))
sizes.forEach(({ name, bytes, gzip }) => console.log(`${name}: ${bytes} bytes, ${gzip} gzipped`))
export {}
