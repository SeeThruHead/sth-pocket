const count = Number(process.argv[2] ?? 200)
const url = process.argv[3] ?? "ws://localhost:8793/rpc"
const open = (index: number) =>
  new Promise<WebSocket>((resolve) => {
    const socket = new WebSocket(url)
    socket.onopen = () =>
      socket.send(JSON.stringify({ _tag: "Request", id: "1", tag: "OpenView", payload: { sessionId: `load-${index}`, messageId: "msg-deploy-23" }, headers: [] }))
    socket.onmessage = (event) => {
      const message = JSON.parse(String(event.data))
      if (message._tag !== "Chunk") return
      socket.send(JSON.stringify({ _tag: "Ack", requestId: message.requestId }))
      resolve(socket)
    }
  })
const started = performance.now()
const sockets = await Promise.all(Array.from({ length: count }, (_, index) => open(index)))
console.log(`${sockets.length} views open in ${(performance.now() - started).toFixed(0)} ms`)
await Bun.sleep(1500)
process.exit(0)
