import SwiftUI
import WidgetKit

/// Your latest record: the lift, the set
/// behind it, the estimated max, and how long ago. From the snapshot
/// (src/lib/widget-moments.ts latestRecord).
struct RecordWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "Record", provider: RecordProvider()) { entry in
            RecordView(entry: entry)
                .implantWidget()
                .widgetURL(URL(string: "https://hellblazer.vercel.app/progress"))
        }
        .configurationDisplayName("Last PR")
        .description("Your latest record, and how long ago you set it.")
        .supportedFamilies([.systemSmall, .accessoryRectangular, .accessoryInline])
    }
}

struct RecordEntry: TimelineEntry {
    let date: Date
    /// False before the app has written a snapshot.
    let known: Bool
    let record: WidgetSnapshot.Record?
    let unit: String

    /// A record set today or yesterday rises in the Smart Stack; an old one waits.
    var relevance: TimelineEntryRelevance? {
        guard let day = record?.date, let set = Self.day.date(from: day) else { return nil }
        let age = date.timeIntervalSince(set)
        return age < 2 * 86_400 ? TimelineEntryRelevance(score: 60, duration: 2 * 86_400 - age) : nil
    }

    private static let day: DateFormatter = {
        let parser = DateFormatter()
        parser.calendar = Calendar(identifier: .gregorian)
        parser.locale = Locale(identifier: "en_US_POSIX")
        parser.dateFormat = "yyyy-MM-dd"
        return parser
    }()
}

struct RecordProvider: TimelineProvider {
    func placeholder(in context: Context) -> RecordEntry {
        RecordEntry(
            date: Date(),
            known: true,
            record: WidgetSnapshot.Record(
                name: "Barbell Bench Press", weight: 100, reps: 3, estimatedMax: 110,
                date: RecoveryCache.dayKey(Date().addingTimeInterval(-2 * 86_400))
            ),
            unit: "kg"
        )
    }

    func getSnapshot(in context: Context, completion: @escaping (RecordEntry) -> Void) {
        let entry = makeEntry(at: Date())
        completion(context.isPreview && entry.record == nil ? placeholder(in: context) : entry)
    }

    /// Now, then each midnight for a week, so "2 days ago" stays right.
    func getTimeline(in context: Context, completion: @escaping (Timeline<RecordEntry>) -> Void) {
        let calendar = Calendar.current
        let now = Date()
        var entries = [makeEntry(at: now)]
        for day in 1...7 {
            if let midnight = calendar.date(byAdding: .day, value: day, to: calendar.startOfDay(for: now)) {
                entries.append(makeEntry(at: midnight))
            }
        }
        completion(Timeline(entries: entries, policy: .atEnd))
    }

    private func makeEntry(at date: Date) -> RecordEntry {
        let snapshot = WidgetSnapshot.load()
        return RecordEntry(
            date: date,
            known: snapshot != nil,
            record: snapshot?.record,
            unit: snapshot?.unit ?? "kg"
        )
    }
}

struct RecordView: View {
    @Environment(\.widgetFamily) private var family
    @Environment(\.implantAccent) private var accent
    let entry: RecordEntry

    var body: some View {
        if let record = entry.record {
            switch family {
            case .accessoryInline:
                Label("PR: \(record.name), \(setText(record))", systemImage: "bolt.fill")
            case .accessoryRectangular:
                VStack(alignment: .leading, spacing: 1) {
                    Label("Last PR", systemImage: "bolt.fill")
                        .font(.caption2.weight(.semibold))
                        .widgetAccentable()
                    Text(record.name)
                        .font(.headline)
                        .lineLimit(1)
                    Text("\(setText(record)), \(ago(record).lowercased())")
                        .font(.caption2)
                        .monospaced()
                        .lineLimit(1)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            default:
                small(record)
            }
        } else {
            empty
        }
    }

    private func small(_ record: WidgetSnapshot.Record) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            WidgetHeader(title: "Last PR", symbol: "bolt.fill", trailing: ago(record))
            Text(record.name)
                .font(.subheadline.weight(.bold))
                .lineLimit(2)
                .padding(.top, 6)
            Spacer(minLength: 4)
            HStack(alignment: .firstTextBaseline, spacing: 3) {
                Text(record.weight == 0 ? "BW" : number(record.weight))
                    .font(record.weight == 0 ? WidgetStyle.title(34) : WidgetStyle.figure(34))
                    .foregroundStyle(record.date == RecoveryCache.dayKey(entry.date) ? accent : Brand.signal)
                    .contentTransition(.numericText(value: record.weight))
                    .widgetAccentable()
                if record.weight != 0 {
                    Text(entry.unit)
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(Brand.muted)
                }
                Text("× \(record.reps)")
                    .font(WidgetStyle.figure(18))
                    .foregroundStyle(Brand.signal)
            }
            .lineLimit(1)
            .minimumScaleFactor(0.6)
            Text("Est. max \(number(record.estimatedMax)) \(entry.unit)")
                .font(.caption.weight(.medium))
                .foregroundStyle(Brand.muted)
                .monospacedDigit()
                .lineLimit(1)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }

    @ViewBuilder
    private var empty: some View {
        let message = entry.known ? "Beat a best and it shows up here." : "Open Fatty to see your records."
        switch family {
        case .accessoryInline:
            Label("No PR yet", systemImage: "bolt")
        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 1) {
                Label("Last PR", systemImage: "bolt")
                    .font(.caption2.weight(.semibold))
                    .widgetAccentable()
                Text("None yet")
                    .font(.headline)
                Text(message)
                    .font(.caption2)
                    .lineLimit(1)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        default:
            WidgetEmpty(title: "Last PR", symbol: "bolt.fill", message: message)
        }
    }

    /// "100 kg × 3", "Bodyweight × 12".
    private func setText(_ record: WidgetSnapshot.Record) -> String {
        let load = record.weight == 0 ? "Bodyweight" : "\(number(record.weight)) \(entry.unit)"
        return "\(load) × \(record.reps)"
    }

    private func number(_ value: Double) -> String {
        value.rounded() == value ? String(Int(value)) : String(format: "%.1f", value)
    }

    /// "Today", "Yesterday", "3 days ago", "2 weeks ago", "12 Aug".
    private func ago(_ record: WidgetSnapshot.Record) -> String {
        let parser = DateFormatter()
        parser.calendar = Calendar(identifier: .gregorian)
        parser.locale = Locale(identifier: "en_US_POSIX")
        parser.dateFormat = "yyyy-MM-dd"
        guard let day = parser.date(from: record.date) else { return "" }
        let calendar = Calendar.current
        let days = calendar.dateComponents([.day], from: calendar.startOfDay(for: day), to: calendar.startOfDay(for: entry.date)).day ?? 0
        switch days {
        case ..<1: return "Today"
        case 1: return "Yesterday"
        case 2..<14: return "\(days) days ago"
        case 14..<56: return "\(days / 7) weeks ago"
        default:
            let out = DateFormatter()
            out.dateFormat = "d MMM"
            return out.string(from: day)
        }
    }
}
