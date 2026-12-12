import SwiftUI

typealias Dispatch = (_ node: Int, _ event: String, _ payload: [String: String]) -> Void

struct NodeView: View {
    let node: WireNode
    let dispatch: Dispatch

    var body: some View {
        switch node.tag {
        case "root", "vstack":
            VStack(alignment: .leading, spacing: spacing) { children }
        case "hstack":
            HStack(alignment: .center, spacing: spacing) { children }
        case "text":
            Text(node.text ?? "").font(font)
        case "markdown":
            Text(markdown).font(.body)
        case "chip":
            ChipView(label: node.text ?? "", tone: Tone(node.string("tone")))
        case "keyvalue":
            KeyValueView(rows: node.props["rows"]?.array ?? [])
        case "image":
            RemoteImage(url: node.string("src").flatMap(URL.init(string:)))
        case "button":
            PocketButton(node: node, dispatch: dispatch)
        case "field":
            FieldView(node: node, dispatch: dispatch)
        default:
            Text("unknown component \(node.tag)").foregroundStyle(.red)
        }
    }

    private var spacing: CGFloat { node.number("spacing").map { CGFloat($0) } ?? 8 }

    private var children: some View {
        ForEach(node.children ?? []) { NodeView(node: $0, dispatch: dispatch) }
    }

    private var font: Font {
        switch node.string("font") {
        case "title": .title2.bold()
        case "headline": .headline
        case "caption": .caption.monospaced()
        default: .body
        }
    }

    private var markdown: AttributedString {
        (try? AttributedString(markdown: node.text ?? "")) ?? AttributedString(node.text ?? "")
    }
}

enum Tone {
    case amber, green, red, blue, gray, purple

    init(_ name: String?) {
        switch name {
        case "green": self = .green
        case "red": self = .red
        case "blue": self = .blue
        case "purple": self = .purple
        case "amber": self = .amber
        default: self = .gray
        }
    }

    var color: Color {
        switch self {
        case .amber: .orange
        case .green: .green
        case .red: .red
        case .blue: .blue
        case .gray: .gray
        case .purple: .purple
        }
    }
}

struct ChipView: View {
    let label: String
    let tone: Tone

    var body: some View {
        Text(label)
            .font(.caption.weight(.semibold))
            .padding(.horizontal, 10)
            .padding(.vertical, 4)
            .foregroundStyle(tone.color)
            .background(tone.color.opacity(0.18), in: Capsule())
    }
}

struct KeyValueView: View {
    let rows: [JSONValue]

    var body: some View {
        Grid(alignment: .leading, horizontalSpacing: 16, verticalSpacing: 6) {
            ForEach(Array(rows.enumerated()), id: \.offset) { _, row in
                GridRow {
                    Text(row["key"]?.string ?? "").foregroundStyle(.secondary)
                    Text(row["value"]?.string ?? "").monospacedDigit()
                }
            }
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.secondary.opacity(0.08), in: RoundedRectangle(cornerRadius: 12))
    }
}

struct RemoteImage: View {
    let url: URL?

    var body: some View {
        AsyncImage(url: url) { phase in
            switch phase {
            case .success(let image): image.resizable().scaledToFit()
            case .failure: Text("image failed").foregroundStyle(.secondary)
            default: ProgressView().frame(maxWidth: .infinity, minHeight: 120)
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: 12))
    }
}

struct PocketButton: View {
    let node: WireNode
    let dispatch: Dispatch

    var body: some View {
        let button = Button(node.text ?? "") { dispatch(node.id, "press", [:]) }
        switch node.string("role") {
        case "primary": button.buttonStyle(.borderedProminent)
        case "destructive": button.buttonStyle(.borderedProminent).tint(.red)
        default: button.buttonStyle(.bordered)
        }
    }
}

struct FieldView: View {
    let node: WireNode
    let dispatch: Dispatch
    @State private var text: String = ""

    var body: some View {
        TextField(node.string("placeholder") ?? "", text: Binding(
            get: { text },
            set: { value in
                text = value
                dispatch(node.id, "input", ["value": value])
            }
        ))
        .textFieldStyle(.roundedBorder)
        .onSubmit { dispatch(node.id, "submit", ["value": text]) }
        .onAppear { text = node.string("value") ?? "" }
        .onChange(of: node.string("value")) { _, value in
            if let value, value != text { text = value }
        }
    }
}
