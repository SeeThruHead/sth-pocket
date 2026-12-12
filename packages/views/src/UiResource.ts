import { Ids, ViewTree } from "@sth-pocket/protocol"
import { Effect, Option, Result, Schema, String } from "effect"
import { Base64 } from "effect/encoding"

const defaultHeight = 360

const UiUri = Schema.String.check(Schema.isStartingWith("ui://"))

const HtmlMime = Schema.String.check(Schema.isStartingWith("text/html"))

const TextHtml = Schema.Struct({ uri: UiUri, mimeType: HtmlMime, text: Schema.String })

const BlobHtml = Schema.Struct({ uri: UiUri, mimeType: HtmlMime, blob: Schema.String })

const UriList = Schema.Struct({ uri: UiUri, mimeType: Schema.Literal("text/uri-list"), text: Schema.String })

export class NotAUiResource extends Schema.TaggedError<NotAUiResource, { readonly brand: unique symbol }>()(
  "NotAUiResource",
  { message: Schema.String }
) {}

const decodeUrl = Schema.decodeUnknownOption(Ids.Url)

const firstUrl = (list: string): Option.Option<Ids.Url> =>
  Option.firstSomeOf(
    String.split(list, "\n")
      .map(String.trim)
      .filter((line) => line !== "" && !line.startsWith("#"))
      .map((line) => decodeUrl(line))
  )

const htmlFromBlob = (blob: string): Option.Option<string> => Result.getSuccess(Base64.decodeString(blob))

const sourceOf = (resource: unknown): Option.Option<{ readonly uri: string; readonly source: ViewTree.WebSource }> =>
  Option.firstSomeOf([
    Schema.decodeUnknownOption(TextHtml)(resource).pipe(
      Option.map((html) => ({ uri: html.uri, source: ViewTree.WebHtml.make({ html: html.text }) }))
    ),
    Schema.decodeUnknownOption(BlobHtml)(resource).pipe(
      Option.flatMap((html) =>
        Option.map(htmlFromBlob(html.blob), (text) => ({ uri: html.uri, source: ViewTree.WebHtml.make({ html: text }) }))
      )
    ),
    Schema.decodeUnknownOption(UriList)(resource).pipe(
      Option.flatMap((list) =>
        Option.map(firstUrl(list.text), (url) => ({ uri: list.uri, source: ViewTree.WebUrl.make({ url }) }))
      )
    )
  ])

export const toWebNode = Effect.fn("UiResource.toWebNode")(function*(request: {
  readonly id: Ids.NodeId
  readonly resource: unknown
  readonly fallback: string
  readonly height?: number
}) {
  const found = sourceOf(request.resource)

  if (Option.isNone(found)) {
    return yield* new NotAUiResource({ message: "Expected a ui:// resource with HTML text, an HTML blob or a URI list." })
  }

  return ViewTree.WebNode.make({
    id: request.id,
    fallback: request.fallback,
    source: found.value.source,
    resourceUri: found.value.uri,
    height: request.height ?? defaultHeight
  })
})
