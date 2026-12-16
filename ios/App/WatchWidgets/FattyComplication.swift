import SwiftUI
import WidgetKit

@main
struct FattyWatchWidgets: WidgetBundle {
    var body: some Widget {
        FattyComplication()
    }
}

/// Fatty on the watch face and in the Smart Stack: the next programmed day
/// and the week against the plan, or the workout in progress with its clock.
/// Tapping it opens the app. The watch app keeps the data current
/// (ComplicationData); the clock runs on its own.
struct FattyComplication: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "FattyComplication", provider: ComplicationProvider()) { entry in
            ComplicationView(entry: entry)
                .containerBackground(for: .widget) { Color.black }
        }
        .configurationDisplayName("Fatty")
        .description("Your next workout and this week's training, or the workout you're in.")
        .supportedFamilies([.accessoryCircular, .accessoryCorner, .accessoryInline, .accessoryRectangular])
    }
}

struct ComplicationEntry: TimelineEntry {
    let date: Date
    let data: ComplicationData?

    /// How far up the Smart Stack it rises: to the top through a workout,
    /// partway while the week's plan still has days to go, else it waits.
    var relevance: TimelineEntryRelevance? {
        guard let data = data?.asOf(date) else { return nil }
        if data.activeTitle != nil { return TimelineEntryRelevance(score: 100, duration: 3 * 3600) }
        if let planned = data.planned, data.sessions < planned, data.nextLabel != nil {
            return TimelineEntryRelevance(score: 30)
        }
        return TimelineEntryRelevance(score: 5)
    }
}

struct ComplicationProvider: TimelineProvider {
    private static let sample = ComplicationData(
        nextLabel: "Day 2: Upper",
        weekStart: "2026-01-05",
        sessions: 3,
        planned: 5,
        sets: 58
    )

    func placeholder(in context: Context) -> ComplicationEntry {
        ComplicationEntry(date: Date(), data: Self.sample)
    }

    func getSnapshot(in context: Context, completion: @escaping (ComplicationEntry) -> Void) {
        let data = ComplicationData.load()
        completion(ComplicationEntry(date: Date(), data: context.isPreview ? (data ?? Self.sample) : data))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<ComplicationEntry>) -> Void) {
        let data = ComplicationData.load()
        var entries = [ComplicationEntry(date: Date(), data: data)]
        // A new week starts at zero on its own.
        if let end = data?.weekEnd, end > Date() {
            entries.append(ComplicationEntry(date: end, data: data))
        }
        completion(Timeline(entries: entries, policy: .never))
    }
}

struct ComplicationView: View {
    @Environment(\.widgetFamily) private var family
    let entry: ComplicationEntry

    var body: some View {
        let data = entry.data?.asOf(entry.date)
        switch family {
        case .accessoryCircular:
            circular(data)
        case .accessoryCorner:
            Group {
                if data?.activeTitle != nil {
                    Image(systemName: "figure.strengthtraining.traditional")
                        .font(.title2)
                } else {
                    FattyMark()
                        .frame(width: 18, height: 18)
                }
            }
            .widgetAccentable()
                .widgetLabel {
                    if let start = data?.activeStartDate, data?.activeTitle != nil {
                        Text(start, style: .timer)
                    } else if let data, let planned = data.planned, planned > 0 {
                        Gauge(value: Double(min(data.sessions, planned)), in: 0...Double(planned)) {
                            Text("Fatty")
                        } currentValueLabel: {
                            Text("\(data.sessions)")
                        }
                    } else {
                        Text(data.map { "\($0.sessions) this week" } ?? "Fatty")
                    }
                }
        case .accessoryInline:
            if let data, data.activeTitle != nil, let start = data.activeStartDate {
                Label {
                    Text(start, style: .timer)
                } icon: {
                    Image(systemName: "figure.strengthtraining.traditional")
                }
            } else {
                // An inline complication draws text and SF Symbols only, so
                // no mark here.
                Text(data?.nextLabel.map { "Next: \($0)" } ?? "Fatty")
            }
        default:
            rectangular(data)
        }
    }

    @ViewBuilder
    private func circular(_ data: ComplicationData?) -> some View {
        if let data, data.activeTitle != nil, let planned = data.activePlanned, planned > 0 {
            // Through a workout: the sets against the plan, filling.
            Gauge(value: Double(min(data.activeSets ?? 0, planned)), in: 0...Double(planned)) {
                Image(systemName: "figure.strengthtraining.traditional")
            } currentValueLabel: {
                Text("\(data.activeSets ?? 0)")
            }
            .gaugeStyle(.accessoryCircularCapacity)
            .widgetAccentable()
        } else if let data, data.activeTitle != nil {
            ZStack {
                AccessoryWidgetBackground()
                Image(systemName: "figure.strengthtraining.traditional")
                    .font(.title3)
                    .widgetAccentable()
            }
        } else if let data, let planned = data.planned, planned > 0 {
            Gauge(value: Double(min(data.sessions, planned)), in: 0...Double(planned)) {
                FattyMark()
                    .frame(width: 10, height: 10)
            } currentValueLabel: {
                Text("\(data.sessions)")
            }
            .gaugeStyle(.accessoryCircularCapacity)
            .widgetAccentable()
        } else {
            ZStack {
                AccessoryWidgetBackground()
                FattyMark()
                    .frame(width: 20, height: 20)
                    .widgetAccentable()
            }
        }
    }

    private func rectangular(_ data: ComplicationData?) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Label {
                Text("Fatty")
            } icon: {
                FattyMark()
                    .frame(width: 11, height: 11)
            }
            .font(.footnote.weight(.semibold))
            .foregroundStyle(Brand.accent(nil))
            .widgetAccentable()
            if let data, let title = data.activeTitle {
                Text(title)
                    .font(.system(.headline, design: .rounded))
                    .lineLimit(1)
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    if let start = data.activeStartDate {
                        Text(start, style: .timer)
                            .font(.system(.body, design: .rounded).weight(.semibold))
                            .monospacedDigit()
                            .foregroundStyle(Brand.accent(nil))
                    }
                    if let sets = data.activeSets {
                        Text(data.activePlanned.map { "\(sets)/\($0) sets" } ?? "\(sets) \(sets == 1 ? "set" : "sets")")
                            .font(.system(.footnote, design: .rounded))
                            .foregroundStyle(.secondary)
                            .lineLimit(1)
                    }
                }
            } else if let data {
                Text(data.nextLabel.map { "Next: \($0)" } ?? "No program")
                    .font(.system(.headline, design: .rounded))
                    .lineLimit(1)
                if let planned = data.planned, planned > 0, planned <= 7 {
                    // The week as the iPhone widget draws it: a segment a day.
                    HStack(spacing: 6) {
                        HStack(spacing: 2) {
                            ForEach(0..<planned, id: \.self) { i in
                                Rectangle()
                                    .fill(i < data.sessions ? AnyShapeStyle(Brand.signal) : AnyShapeStyle(.white.opacity(0.2)))
                                    .frame(height: 4)
                                    .widgetAccentable(i < data.sessions)
                            }
                        }
                        Text("\(data.sessions)/\(planned)")
                            .font(.system(.footnote, design: .rounded))
                            .monospacedDigit()
                            .foregroundStyle(.secondary)
                    }
                } else {
                    Text(weekLine(data))
                        .font(.system(.footnote, design: .rounded))
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                }
            } else {
                Text("Open Fatty to set up")
                    .font(.system(.footnote, design: .rounded))
                    .foregroundStyle(.secondary)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func weekLine(_ data: ComplicationData) -> String {
        let sessions = data.planned.map { "\(data.sessions)/\($0)" } ?? "\(data.sessions)"
        return "\(sessions) this week, \(data.sets) sets"
    }
}
