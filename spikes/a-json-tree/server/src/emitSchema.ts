import { Schema } from "effect"
import * as ViewTree from "./ViewTree.ts"

const document = Schema.toJsonSchemaDocument(ViewTree.ViewDocument)

await Bun.write(new URL("../view-tree.schema.json", import.meta.url), `${JSON.stringify(document, null, 2)}\n`)
