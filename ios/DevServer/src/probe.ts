const target = process.argv[2] ?? "ws://localhost:8795/rpc"

const socket = new WebSocket(target)

const send = (frame: unknown) => socket.send(JSON.stringify(frame))

const key = crypto.randomUUID().toUpperCase()

socket.addEventListener("open", () => {
  send({ _tag: "Request", id: "list", tag: "ListConversations", payload: null, headers: [] })
})

socket.addEventListener("message", (event) => {
  const frame = JSON.parse(String(event.data))
  const shown = JSON.stringify(frame)
  console.log(shown.length > 400 ? `${shown.slice(0, 400)}… (${shown.length} B)` : shown)
  if (frame._tag === "Chunk") send({ _tag: "Ack", requestId: frame.requestId })
  if (frame._tag === "Exit" && frame.requestId === "list") {
    const conversationId = frame.exit.value[0].id
    send({ _tag: "Request", id: "sub", tag: "Subscribe", payload: { conversationId }, headers: [] })
    const turn = {
      idempotencyKey: key,
      conversationId,
      content: { _tag: "text", text: "Where should I eat?" },
      sentAt: Date.now()
    }
    send({ _tag: "Request", id: key, tag: "SendTurn", payload: turn, headers: [] })
    send({ _tag: "Request", id: `${key}-again`, tag: "SendTurn", payload: turn, headers: [] })
    send({ _tag: "Request", id: "bad", tag: "SendTurn", payload: { ...turn, conversationId: crypto.randomUUID() }, headers: [] })
  }
})

setTimeout(() => process.exit(0), Number(process.argv[3] ?? 4000))
