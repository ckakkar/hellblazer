import SwiftUI
import WidgetKit

struct StrengthLevelWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "StrengthLevel", provider: StrengthLevelProvider()) { entry in
            StrengthLevelView(entry: entry)
                .implantWidget()
                .widgetURL(URL(string: "https://hellblazer.vercel.app/dashboard"))
        }
        .configurationDisplayName("Strength Level")
        .description("Your strength level, progress to the next one, and a lift to work on.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular])
    }
}

private struct StrengthLevelEntry: TimelineEntry {
    let date: Date
    let level: StrengthLevel?
}

private struct StrengthLevelProvider: TimelineProvider {
    private static let example = StrengthLevel(
        name: "Intermediate", score: 2.5, next: "Advanced",
        focus: .init(name: "Barbell Bench Press", target: "105 kg × 5 for Advanced")
    )

    func placeholder(in context: Context) -> StrengthLevelEntry {
        StrengthLevelEntry(date: Date(), level: Self.example)
    }

    func getSnapshot(in context: Context, completion: @escaping (StrengthLevelEntry) -> Void) {
        completion(context.isPreview ? placeholder(in: context) : currentEntry())
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<StrengthLevelEntry>) -> Void) {
        completion(Timeline(entries: [currentEntry()], policy: .never))
    }

    private func currentEntry() -> StrengthLevelEntry {
        StrengthLevelEntry(date: Date(), level: WidgetSnapshot.load()?.level)
    }
}

private struct StrengthLevelView: View {
    @Environment(\.widgetFamily) private var family
    let entry: StrengthLevelEntry

    private let emptyMessage = "Log a squat, bench, deadlift or press to get a level"

    var body: some View {
        if family == .accessoryRectangular {
            rectangular
        } else if let level = entry.level {
            VStack(alignment: .leading, spacing: 6) {
                WidgetHeader(title: "Strength Level", symbol: "chart.bar.fill")
                Spacer(minLength: 0)
                if family == .systemMedium, let focus = level.focus {
                    HStack(alignment: .center, spacing: 12) {
                        readout(level)
                            .frame(maxWidth: .infinity)
                        Rectangle()
                            .fill(Brand.border)
                            .frame(width: 1, height: 58)
                            .accessibilityHidden(true)
                        focusReadout(focus)
                            .frame(maxWidth: .infinity, alignment: .leading)
                    }
                } else {
                    readout(level)
                }
            }
        } else {
            WidgetEmpty(title: "Strength Level", symbol: "chart.bar.fill", message: emptyMessage)
        }
    }

    private var rectangular: some View {
        VStack(alignment: .leading, spacing: 2) {
            if let level = entry.level {
                Text(level.name)
                    .font(.headline)
                    .lineLimit(1)
                    .widgetAccentable()
                StrengthTrack(level: level, height: 3)
                Text(nextLine(level))
                    .font(.caption2)
                    .lineLimit(1)
            } else {
                Text("No level yet")
                    .font(.headline)
                    .widgetAccentable()
                Text(emptyMessage)
                    .font(.caption2)
                    .lineLimit(2)
                    .minimumScaleFactor(0.8)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func readout(_ level: StrengthLevel) -> some View {
        VStack(alignment: .leading, spacing: 5) {
            Text(level.name)
                .font(WidgetStyle.title(family == .systemMedium ? 32 : 25))
                .lineLimit(1)
                .minimumScaleFactor(0.65)
            StrengthTrack(level: level)
            Text(nextLine(level))
                .font(.caption.weight(.semibold))
                .foregroundStyle(Brand.muted)
                .lineLimit(1)
        }
    }

    private func focusReadout(_ focus: StrengthLevel.Focus) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(focus.name)
                .font(.subheadline.weight(.semibold))
                .lineLimit(2)
            Text(focus.target)
                .font(.caption.monospaced())
                .foregroundStyle(Brand.signal)
                .lineLimit(2)
                .minimumScaleFactor(0.8)
        }
    }

    private func nextLine(_ level: StrengthLevel) -> String {
        level.next.map { "Next: \($0)" } ?? "Top level"
    }
}
