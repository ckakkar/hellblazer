import SwiftUI
import WidgetKit

enum WidgetStyle {
    /// Translucent tracks remain visible when WidgetKit recolors them.
    static let track = Brand.signal.opacity(0.18)

    static func figure(_ size: CGFloat) -> Font {
        .system(size: size, weight: .heavy, design: .monospaced)
    }

    static func title(_ size: CGFloat = 17) -> Font {
        .system(size: size, weight: .bold)
    }

    /// The iPad shows workouts. Starting and logging them happen on the
    /// iPhone or watch.
    @MainActor static var onIPad: Bool { UIDevice.current.userInterfaceIdiom == .pad }
}

private struct WidgetAccentKey: EnvironmentKey {
    static let defaultValue = Brand.accent(nil)
}

extension EnvironmentValues {
    var implantAccent: Color {
        get { self[WidgetAccentKey.self] }
        set { self[WidgetAccentKey.self] = newValue }
    }
}

extension View {
    func implantWidget() -> some View {
        containerBackground(for: .widget) {
            Brand.ground
                .overlay { ImplantPanel().padding(4) }
        }
        .environment(\.colorScheme, .dark)
        .environment(\.implantAccent, Brand.accent(WidgetSnapshot.accentHex))
        .foregroundStyle(Brand.text)
    }
}

struct WidgetHeader: View {
    let title: String
    let symbol: String
    var trailing: String?

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 4) {
            Label(title, systemImage: symbol)
                .font(.caption.weight(.bold))
                .foregroundStyle(Brand.signal)
                .widgetAccentable()
                .lineLimit(1)
            Spacer(minLength: 4)
            if let trailing {
                Text(trailing)
                    .font(.caption2.weight(.medium))
                    .foregroundStyle(Brand.muted)
                    .lineLimit(1)
            }
        }
    }
}

struct TrackBar: View {
    let value: Double
    var height: CGFloat = 6

    var body: some View {
        GeometryReader { geometry in
            ZStack(alignment: .leading) {
                Rectangle().fill(WidgetStyle.track)
                Rectangle().fill(Brand.signal)
                    .frame(width: geometry.size.width * min(1, max(0, value)))
                    .widgetAccentable()
            }
        }
        .frame(height: height)
    }
}

struct ProgressRing: View {
    let value: Double
    var lineWidth: CGFloat = 8

    var body: some View {
        ZStack {
            Circle().stroke(WidgetStyle.track, lineWidth: lineWidth)
            if value > 0 {
                Circle()
                    .trim(from: 0, to: min(1, value))
                    .stroke(Brand.signal, lineWidth: lineWidth)
                    .rotationEffect(.degrees(-90))
                    .widgetAccentable()
            }
        }
        .padding(lineWidth / 2)
    }
}

struct WidgetEmpty: View {
    let title: String
    let symbol: String
    let message: String

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            WidgetHeader(title: title, symbol: symbol)
            Spacer(minLength: 0)
            Text(message)
                .font(.footnote.weight(.medium))
                .foregroundStyle(Brand.muted)
                .fixedSize(horizontal: false, vertical: true)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

struct WidgetButtonLabel: View {
    @Environment(\.widgetRenderingMode) private var renderingMode
    @Environment(\.implantAccent) private var accent
    let title: String
    let symbol: String

    var body: some View {
        let full = renderingMode == .fullColor
        Label(title, systemImage: symbol)
            .font(.system(size: 15, weight: .bold))
            .foregroundStyle(full ? Brand.ground : Color.primary)
            .padding(.horizontal, 15)
            .padding(.vertical, 8)
            .background(full ? accent : Brand.text.opacity(0.18), in: ChamferedPanel(cut: 5))
    }
}
