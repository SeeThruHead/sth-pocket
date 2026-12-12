import type { Renderer, View } from "@effect/ui"
import { Effect, Predicate, Queue, Schema } from "effect"
import type { UiNode } from "./UiTree.ts"

type HostElement = {
  readonly _tag: "Element"
  readonly id: string
  readonly tag: string
  readonly fields: Map<string, unknown>
  readonly children: Array<HostNode>
  parent: HostElement | undefined
  handlers: Readonly<Record<string, View.Handler<unknown, any>>>
  dispatch: Renderer.Dispatch | undefined
}

type HostText = {
  readonly _tag: "Text"
  readonly id: string
  text: string
  parent: HostElement | undefined
}

type HostNode = HostElement | HostText

export type Commit = {
  readonly root: UiNode
  readonly causes: ReadonlyArray<string>
}

export type Fired = {
  readonly nodeId: string
  readonly event: string
  readonly payload: unknown
  readonly key: string
}

export type JsonHost = {
  readonly host: Renderer.Host<HostNode>
  readonly container: HostNode
  readonly snapshot: () => UiNode
  readonly fire: (fired: Fired) => boolean
  readonly commits: Queue.Dequeue<Commit>
}

const isJson = Schema.is(Schema.Json)

const textOf = (element: HostElement): string | undefined => {
  const texts = element.children.filter((child): child is HostText => child._tag === "Text")
  return texts.length === 0 ? undefined : texts.map((child) => child.text).join("")
}

const propsOf = (element: HostElement): { readonly [key: string]: Schema.Json } => {
  const text = textOf(element)
  const fields = Object.fromEntries(
    Array.from(element.fields.entries()).filter((entry): entry is [string, Schema.Json] =>
      entry[0] !== "nid" && isJson(entry[1])
    )
  )
  return text === undefined ? fields : { ...fields, text }
}

const stableId = (element: HostElement): string => {
  const named = element.fields.get("nid")
  return Predicate.isString(named) ? named : element.id
}

const elementChildren = (element: HostElement): ReadonlyArray<HostElement> =>
  element.children.filter((child): child is HostElement => child._tag === "Element")

const toUiNode = (element: HostElement): UiNode => ({
  id: stableId(element),
  type: element.tag,
  props: propsOf(element),
  events: Object.keys(element.handlers).sort(),
  children: elementChildren(element).map(toUiNode)
})

const findAttached = (element: HostElement, id: string): HostElement | undefined =>
  stableId(element) === id
    ? element
    : elementChildren(element).map((child) => findAttached(child, id)).find((found) => found !== undefined)

const detach = (node: HostNode): void => {
  const parent = node.parent
  if (parent === undefined) return
  parent.children.splice(parent.children.indexOf(node), 1)
  node.parent = undefined
}

export const make: Effect.Effect<JsonHost> = Effect.gen(function*() {
  const commits = yield* Queue.unbounded<Commit>()
  const ids = { next: 0 }
  const pendingCauses = new Set<string>()

  const nextId = (): string => `n${++ids.next}`

  const element = (tag: string): HostElement => {
    const created: HostElement = {
      _tag: "Element",
      id: nextId(),
      tag,
      fields: new Map(),
      children: [],
      parent: undefined,
      handlers: {},
      dispatch: undefined
    }
    return created
  }

  const container = element("root")

  const snapshot = (): UiNode => toUiNode(container)

  const host: Renderer.Host<HostNode> = {
    createElement: element,
    createText: (text) => {
      const created: HostText = { _tag: "Text", id: nextId(), text, parent: undefined }
      return created
    },
    createContainer: () => element("#container"),
    setText: (node, text) => {
      if (node._tag === "Text") node.text = text
    },
    setAttr: (node, name, value) => {
      if (node._tag !== "Element") return
      if (value === undefined) node.fields.delete(name)
      else node.fields.set(name, value)
    },
    setProp: (node, name, value) => {
      if (node._tag !== "Element") return
      if (value === undefined) node.fields.delete(name)
      else node.fields.set(name, value)
    },
    insertBefore: (parent, node, ref) => {
      if (parent._tag !== "Element") return
      detach(node)
      const at = ref === undefined ? -1 : parent.children.indexOf(ref)
      parent.children.splice(at < 0 ? parent.children.length : at, 0, node)
      node.parent = parent
    },
    remove: detach,
    parentOf: (node) => node.parent,
    nextOf: (node) => node.parent?.children[node.parent.children.indexOf(node) + 1],
    setEvents: (node, handlers, dispatch) => {
      if (node._tag !== "Element") return
      node.handlers = handlers
      node.dispatch = dispatch
    },
    elements: "any",
    controlled: new Set(["value"]),
    runsMounts: false,
    commit: () => {
      const causes = Array.from(pendingCauses)
      pendingCauses.clear()
      Queue.offerUnsafe(commits, { root: snapshot(), causes })
    }
  }

  const fire = (fired: Fired): boolean => {
    const node = findAttached(container, fired.nodeId)
    if (node === undefined) return false
    const handler = node.handlers[fired.event]
    if (handler === undefined || node.dispatch === undefined) return false
    pendingCauses.add(fired.key)
    const dispatched = node.dispatch(fired.event, handler, fired.payload)
    if (!dispatched) pendingCauses.delete(fired.key)
    return dispatched
  }

  return { host, container, snapshot, fire, commits }
})
