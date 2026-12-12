import { Ids, ViewTree } from "@sth-pocket/protocol"

const publicUrl = process.env["PUBLIC_URL"] ?? "http://localhost:8795"

const id = Ids.NodeId.make

const url = Ids.Url.make

const photo = (name: string) => url(`${publicUrl}/photo/${name}.png`)

const place = (fields: Omit<ViewTree.Place, "photoUrl"> & { readonly photo: string }): ViewTree.Place => {
  const { photo: name, ...rest } = fields

  return { ...rest, photoUrl: photo(name) }
}

const armando = place({
  name: "Armando al Pantheon",
  category: "Roman trattoria",
  address: "Salita de' Crescenzi 31",
  at: { lat: 41.8989, lng: 12.476 },
  photo: "armando",
  rating: 4.6,
  distanceMetres: 98,
  openNow: true
})

const sostegno = place({
  name: "Osteria del Sostegno",
  category: "Osteria",
  address: "Via delle Colonnelle 5",
  at: { lat: 41.8996, lng: 12.4777 },
  photo: "sostegno",
  rating: 4.5,
  distanceMetres: 175,
  openNow: true
})

const ciambella = place({
  name: "La Ciambella",
  category: "Wine bar and kitchen",
  address: "Via dell'Arco della Ciambella 20",
  at: { lat: 41.897, lng: 12.4746 },
  photo: "ciambella",
  rating: 4.4,
  distanceMetres: 195,
  openNow: false
})

const supplizio = place({
  name: "Supplizio",
  category: "Supplì, street food",
  address: "Via dei Banchi Vecchi 143",
  at: { lat: 41.8981, lng: 12.4699 },
  photo: "supplizio",
  rating: 4.7,
  distanceMetres: 713,
  openNow: true
})

const followUps = (nodeId: string, items: ReadonlyArray<string>): ViewTree.Node =>
  ViewTree.FollowUpsNode.make({ id: id(nodeId), fallback: items.join(" · "), items })

const answerView: ViewTree.View = {
  schemaVersion: ViewTree.schemaVersion,
  root: ViewTree.StackNode.make({
    id: id("answer"),
    fallback: "Armando al Pantheon, Osteria del Sostegno, La Ciambella",
    axis: "vertical",
    spacing: 12,
    children: [
      ViewTree.TextNode.make({
        id: id("intro"),
        fallback: "Nearest first",
        text: "Nearest first, open now marked.",
        style: "caption",
        tone: "neutral"
      }),
      ViewTree.PlaceCardNode.make({
        id: id("card"),
        fallback: "Armando al Pantheon, 98 m, open now",
        place: armando,
        route: { mode: "walking", durationSeconds: 120, distanceMetres: 98, path: [] }
      }),
      ViewTree.PlaceListNode.make({
        id: id("list"),
        fallback: "Armando 98 m · Sostegno 175 m · Ciambella 195 m",
        places: [armando, sostegno, ciambella]
      }),
      followUps("follow", ["somewhere cheaper", "open late", "closer to the Pantheon"])
    ]
  })
}

const cheaperView: ViewTree.View = {
  schemaVersion: ViewTree.schemaVersion,
  root: ViewTree.StackNode.make({
    id: id("cheaper"),
    fallback: "Supplizio, 713 m, open now",
    axis: "vertical",
    spacing: 12,
    children: [
      ViewTree.PlaceCardNode.make({
        id: id("card"),
        fallback: "Supplizio, 713 m, open now",
        place: supplizio,
        route: { mode: "walking", durationSeconds: 840, distanceMetres: 713, path: [] }
      }),
      ViewTree.MapNode.make({
        id: id("map"),
        fallback: "Map of Supplizio and Armando",
        height: 180,
        pins: [
          { label: supplizio.name, at: supplizio.at },
          { label: armando.name, at: armando.at }
        ]
      }),
      followUps("follow", ["open late", "something sweet"])
    ]
  })
}

const spendingView: ViewTree.View = {
  schemaVersion: ViewTree.schemaVersion,
  root: ViewTree.StackNode.make({
    id: id("spend"),
    fallback: "Food this week: 182 euro, 40 over budget",
    axis: "vertical",
    spacing: 10,
    children: [
      ViewTree.HeadingNode.make({ id: id("title"), fallback: "Food this week", text: "Food this week", level: "headline" }),
      ViewTree.ChartNode.make({
        id: id("chart"),
        fallback: "Mon 22, Tue 31, Wed 18, Thu 44, Fri 67",
        kind: "bar",
        unit: "€",
        series: [
          {
            name: "spent",
            points: [
              { x: "Mon", y: 22 },
              { x: "Tue", y: 31 },
              { x: "Wed", y: 18 },
              { x: "Thu", y: 44 },
              { x: "Fri", y: 67 }
            ]
          }
        ]
      }),
      ViewTree.KeyValueNode.make({
        id: id("totals"),
        fallback: "Spent 182, budget 142",
        rows: [
          { key: "Spent", value: "€182" },
          { key: "Budget", value: "€142" },
          { key: "Biggest", value: "Roscioli, €58" }
        ]
      }),
      ViewTree.ChipNode.make({ id: id("over"), fallback: "€40 over", label: "€40 over", tone: "warning" }),
      ViewTree.WebNode.make({
        id: id("web"),
        fallback: "Receipts table",
        height: 96,
        source: {
          _tag: "html",
          html: "<div style='font:15px -apple-system;padding:10px;border-radius:10px;background:#eef3ff'><b>Receipts</b><br>5 receipts matched, 2 need a category.</div>"
        }
      }),
      ViewTree.ImageNode.make({
        id: id("receipt"),
        fallback: "Roscioli receipt",
        url: photo("receipt"),
        alt: "Roscioli receipt",
        aspectRatio: 2
      }),
      ViewTree.MarkdownNode.make({
        id: id("note"),
        fallback: "Most of it was Friday.",
        markdown: "Most of it was **Friday** at Roscioli. Want me to *move it* to the trip budget?"
      })
    ]
  })
}

const deployView: ViewTree.View = {
  schemaVersion: ViewTree.schemaVersion,
  root: ViewTree.StackNode.make({
    id: id("deploy"),
    fallback: "Deploy sth-encode 2.3 to STHBAZZ? Approve or Hold.",
    axis: "vertical",
    spacing: 10,
    children: [
      ViewTree.StackNode.make({
        id: id("head"),
        fallback: "",
        axis: "horizontal",
        spacing: 8,
        children: [
          ViewTree.HeadingNode.make({
            id: id("title"),
            fallback: "Deploy sth-encode 2.3?",
            text: "Deploy sth-encode 2.3?",
            level: "headline"
          }),
          ViewTree.ChipNode.make({ id: id("state"), fallback: "waiting", label: "waiting", tone: "warning" })
        ]
      }),
      ViewTree.KeyValueNode.make({
        id: id("facts"),
        fallback: "Host STHBAZZ, queue 3 jobs, downtime 40 s",
        rows: [
          { key: "Host", value: "STHBAZZ" },
          { key: "Queue", value: "3 jobs" },
          { key: "Downtime", value: "about 40 s" }
        ]
      }),
      ViewTree.StackNode.make({
        id: id("buttons"),
        fallback: "",
        axis: "horizontal",
        spacing: 10,
        children: [
          ViewTree.ButtonNode.make({
            id: id("approve"),
            fallback: "Approve",
            label: "Approve",
            role: "primary",
            action: { _tag: "reply", value: "approve" }
          }),
          ViewTree.ButtonNode.make({
            id: id("hold"),
            fallback: "Hold",
            label: "Hold",
            role: "secondary",
            action: { _tag: "reply", value: "hold" }
          })
        ]
      }),
      ViewTree.TextFieldNode.make({
        id: id("note"),
        fallback: "Reply to homelab",
        placeholder: "Reply to homelab",
        submitLabel: "Send",
        multiline: false,
        action: { _tag: "reply", value: "note" }
      })
    ]
  })
}

export const Rome = {
  armando,
  supplizio,
  answerView,
  cheaperView,
  spendingView,
  deployView,
  origin: { lat: 41.8986, lng: 12.4769 }
}
