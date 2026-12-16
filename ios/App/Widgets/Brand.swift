import SwiftUI

/// The Implant palette from src/app/globals.css.
enum Brand {
    static let ground = color(0x000000)
    static let surface = color(0x0a1013)
    static let surface2 = color(0x0f181c)
    static let border = color(0x1b2b31)
    static let text = color(0xe3f0ee)
    static let muted = color(0x7f989d)
    static let signal = color(0x2ee6ff)
    static let danger = color(0xff3d5e)
    static let warn = color(0xff9a2e)

    static func accent(_ value: String?) -> Color {
        let hex = ImplantAccent.hex(value)
        return color(UInt32(hex.dropFirst(), radix: 16) ?? 0xf0e800)
    }

    private static func color(_ value: UInt32) -> Color {
        Color(
            red: Double((value >> 16) & 0xff) / 255,
            green: Double((value >> 8) & 0xff) / 255,
            blue: Double(value & 0xff) / 255
        )
    }
}

/// The web preference cookie holds a palette key. The watch bridge sends a swatch.
enum ImplantAccent {
    static let defaultHex = "#f0e800"
    private static let swatches = [
        "acid": defaultHex,
        "volt": "#3dff8b",
        "pink": "#ff2e97",
        "ice": "#2ee6ff",
        "ember": "#ff6b1a",
        "violet": "#a46bff",
    ]

    static func hex(_ value: String?) -> String {
        guard let value = value?.lowercased() else { return defaultHex }
        if let swatch = swatches[value] { return swatch }
        return swatches.values.contains(value) ? value : defaultHex
    }
}

/// Fatty's mark, the chamfered blade F (scripts/fatty-mark.mjs, MARK_PATH),
/// centred in whatever square it's given. Fill it like any shape.
struct FattyMark: Shape {
    /// MARK_PATH's corners, in its 560-unit box that starts at 232.
    private static let corners: [(CGFloat, CGFloat)] = [
        (338, 232), (734, 232), (614, 352), (410, 352), (410, 452), (642, 452),
        (532, 562), (410, 562), (410, 792), (338, 792), (290, 744), (290, 280),
    ]

    func path(in rect: CGRect) -> Path {
        let side = min(rect.width, rect.height)
        let scale = side / 560
        let originX = rect.midX - side / 2
        let originY = rect.midY - side / 2
        var path = Path()
        for (index, corner) in Self.corners.enumerated() {
            let point = CGPoint(x: originX + (corner.0 - 232) * scale, y: originY + (corner.1 - 232) * scale)
            if index == 0 { path.move(to: point) } else { path.addLine(to: point) }
        }
        path.closeSubpath()
        return path
    }
}

struct ChamferedPanel: Shape {
    var cut: CGFloat = 8

    func path(in rect: CGRect) -> Path {
        let cut = min(cut, min(rect.width, rect.height) / 2)
        var path = Path()
        path.move(to: CGPoint(x: rect.minX + cut, y: rect.minY))
        path.addLine(to: CGPoint(x: rect.maxX, y: rect.minY))
        path.addLine(to: CGPoint(x: rect.maxX, y: rect.maxY - cut))
        path.addLine(to: CGPoint(x: rect.maxX - cut, y: rect.maxY))
        path.addLine(to: CGPoint(x: rect.minX, y: rect.maxY))
        path.addLine(to: CGPoint(x: rect.minX, y: rect.minY + cut))
        path.closeSubpath()
        return path
    }
}

struct ImplantPanel: View {
    var cut: CGFloat = 8
    var fill: Color = Brand.surface
    var edge: Color = Brand.border

    var body: some View {
        ChamferedPanel(cut: cut)
            .fill(fill)
            .overlay { ChamferedPanel(cut: cut).stroke(edge, lineWidth: 1) }
    }
}

struct StrengthTrack: View {
    var level: StrengthLevel?
    var height: CGFloat = 5

    var body: some View {
        HStack(spacing: 3) {
            ForEach(0..<5) { index in
                GeometryReader { geometry in
                    let fill = StrengthLevel.segmentFill(index, score: level?.score)
                    ZStack(alignment: .leading) {
                        Rectangle().fill(Brand.signal.opacity(0.18))
                        Rectangle().fill(Brand.signal)
                            .frame(width: geometry.size.width * fill)
                    }
                }
            }
        }
        .frame(height: height)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Strength level progress")
        .accessibilityValue(accessibilityProgress)
    }

    private var accessibilityProgress: String {
        guard let level else { return "No level yet" }
        guard let next = level.next else { return "Top level" }
        return "\(level.nextProgress)% to \(next)"
    }
}
