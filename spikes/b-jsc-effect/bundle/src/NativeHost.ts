import type { Renderer, View } from "@effect/ui"
import { textParents } from "./Pocket.ts"

type Events = {
  readonly handlers: Readonly<Record<string, View.Handler<unknown, any>>>
  readonly dispatch: Renderer.Dispatch
}

type HostElement = {
  readonly kind: "element"
  readonly id: number
  readonly tag: string
  readonly props: Map<string, unknown>
  readonly children: Array<HostNode>
  parent: HostElement | undefined
  events: Events | undefined
}

type HostText = {
  readonly kind: "text"
  readonly id: number
  text: string
  parent: HostElement | undefined
}

type HostNode = HostElement | HostText

export type WireNode = {
  readonly id: number
  readonly tag: string
  readonly props: Readonly<Record<string, unknown>>
  readonly text?: string
  readonly children?: ReadonlyArray<WireNode>
}

export type NativeHost = Renderer.Host<HostNode> & {
  readonly root: HostElement
  readonly dispatch: (node: number, event: string, payload: unknown) => boolean
}

const textParentTags: ReadonlySet<string> = new Set(textParents)

const textOf = (node: HostElement): string =>
  node.children.map((child) => (child.kind === "text" ? child.text : textOf(child))).join("")

const toWire = (node: HostElement): WireNode => {
  const props = Object.fromEntries(node.props)
  if (textParentTags.has(node.tag)) return { id: node.id, tag: node.tag, props, text: textOf(node) }
  const elements = node.children.filter((child): child is HostElement => child.kind === "element")
  return { id: node.id, tag: node.tag, props, children: elements.map(toWire) }
}

const handlerAlong = (
  node: HostNode | undefined,
  event: string
): { readonly events: Events; readonly handler: View.Handler<unknown, any> } | undefined => {
  if (node === undefined) return undefined
  if (node.kind === "text") return handlerAlong(node.parent, event)
  const handler = node.events?.handlers[event]
  if (node.events !== undefined && handler !== undefined) return { events: node.events, handler }
  return handlerAlong(node.parent, event)
}

export const make = (onFrame: (tree: WireNode) => void): NativeHost => {
  const ids = { next: 1 }
  const byId = new Map<number, HostNode>()
  const element = (tag: string): HostElement => {
    const node: HostElement = { kind: "element", id: ids.next++, tag, props: new Map(), children: [], parent: undefined, events: undefined }
    byId.set(node.id, node)
    return node
  }
  const detach = (node: HostNode): void => {
    const parent = node.parent
    if (parent === undefined) return
    parent.children.splice(parent.children.indexOf(node), 1)
    node.parent = undefined
  }
  const forget = (node: HostNode): void => {
    byId.delete(node.id)
    if (node.kind === "element") node.children.forEach(forget)
  }
  const remember = (node: HostNode): void => {
    byId.set(node.id, node)
    if (node.kind === "element") node.children.forEach(remember)
  }
  const root = element("root")
  return {
    root,
    elements: ["pocket"],
    controlled: new Set(["value"]),
    runsMounts: false,
    createElement: element,
    createText: (text) => {
      const node: HostText = { kind: "text", id: ids.next++, text, parent: undefined }
      byId.set(node.id, node)
      return node
    },
    createContainer: () => element("#container"),
    setText: (node, text) => {
      if (node.kind === "text") node.text = text
    },
    setAttr: (node, name, value) => {
      if (node.kind !== "element") return
      if (value === undefined) node.props.delete(name)
      else node.props.set(name, value)
    },
    setProp: (node, name, value) => {
      if (node.kind !== "element") return
      if (value === undefined) node.props.delete(name)
      else node.props.set(name, value)
    },
    insertBefore: (parent, node, ref) => {
      if (parent.kind !== "element") return
      detach(node)
      const index = ref === undefined ? -1 : parent.children.indexOf(ref)
      parent.children.splice(index < 0 ? parent.children.length : index, 0, node)
      node.parent = parent
      remember(node)
    },
    remove: (node) => {
      detach(node)
      forget(node)
    },
    parentOf: (node) => node.parent,
    nextOf: (node) => {
      const parent = node.parent
      return parent === undefined ? undefined : parent.children[parent.children.indexOf(node) + 1]
    },
    setEvents: (node, handlers, dispatch) => {
      if (node.kind === "element") node.events = { handlers, dispatch }
    },
    commit: () => onFrame(toWire(root)),
    dispatch: (id, event, payload) => {
      const found = handlerAlong(byId.get(id), event)
      if (found === undefined) return false
      return found.events.dispatch(event, found.handler, payload)
    }
  }
}
