export const message = {
  id: "msg-deploy-encode-23",
  agent: "homelab",
  title: "Deploy sth-encode 2.3 to STHBAZZ?",
  status: { label: "waiting on you", tone: "amber" },
  markdown: "This moves the **encode worker** to 2.3, which adds the AV1 *film grain* preset.",
  facts: [
    { key: "version", value: "2.2 → 2.3" },
    { key: "commits", value: "3" },
    { key: "tests", value: "green" }
  ],
  imageUrl: "http://localhost:8787/image.png"
}

export const props = JSON.stringify({ message })
