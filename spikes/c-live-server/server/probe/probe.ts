const url = process.argv[2] ?? "ws://localhost:8793/rpc"
const sessionId = `probe-${Date.now()}`
const messageId = "msg-deploy-23"
const socket = new WebSocket(url)
const sent = new Map<string, number>()
const frames: Array<unknown> = []

const send = (message: unknown) => socket.send(JSON.stringify(message))

const findNode = (node: any, predicate: (node: any) => boolean): any =>
  predicate(node) ? node : node.children.map((child: any) => findNode(child, predicate)).find(Boolean)

socket.onopen = () => send({ _tag: "Request", id: "1", tag: "OpenView", payload: { sessionId, messageId }, headers: [] })

socket.onmessage = (event) => {
  const raw = String(event.data)
  const message = JSON.parse(raw)
  if (message._tag !== "Chunk") return console.log("<-", raw.slice(0, 200))
  send({ _tag: "Ack", requestId: message.requestId })
  message.values.forEach((frame: any) => {
    frames.push(frame)
    console.log(`<- ${frame._tag} rev=${frame.rev} bytes=${new TextEncoder().encode(JSON.stringify(frame)).length}`, frame._tag === "Patch" ? JSON.stringify(frame.ops) : "")
    frame._tag === "Patch" && frame.causes.forEach((key: string) => console.log(`   rtt ${key} ${(performance.now() - (sent.get(key) ?? 0)).toFixed(2)}ms`))
    if (frame._tag !== "Tree") return
    const approve = findNode(frame.root, (node) => node.type === "button" && node.props.text === "Approve")
    const field = findNode(frame.root, (node) => node.type === "field")
    const fire = (id: string, nodeId: string, eventName: string, payload: object) => {
      sent.set(id, performance.now())
      send({ _tag: "Request", id, tag: "SendEvent", payload: { sessionId, messageId, key: id, nodeId, event: eventName, payload, queuedMs: 0 }, headers: [] })
    }
    setTimeout(() => fire(`k-${Date.now()}-a`, field.id, "input", { value: "ship it" }), 50)
    setTimeout(() => fire("dup-key", approve.id, "tap", {}), 100)
    setTimeout(() => fire("dup-key", approve.id, "tap", {}), 150)
    setTimeout(() => process.exit(0), 600)
  })
}
