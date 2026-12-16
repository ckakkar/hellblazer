import Foundation

/// What the Home Screen and Lock Screen widgets show, plus what Siri and
/// Spotlight know. The app writes it into the shared App Group whenever the
/// dashboard loads; the widget only reads.
struct WidgetSnapshot: Codable {
    /// The next programmed workout, e.g. "Upper A (Mon)". Nil without a program.
    var nextWorkout: String?
    /// Its template, for the widget's Start button.
    var nextTemplateId: String?
    var programName: String?
    var sessionsThisWeek: Int
    /// Workouts per week in the active program, when there is one.
    var sessionsPlanned: Int?
    var setsThisWeek: Int
    /// Monday of the week the numbers belong to (yyyy-MM-dd, the lifter's
    /// calendar). Past that week, the widget shows a fresh week instead.
    var weekStart: String
    /// Epoch milliseconds.
    var updatedAt: Double

    /// For Siri and Spotlight: the lifter's display unit ("kg" or "lb"),
    /// the days /log offers, and their bests (src/lib/actions/native.ts).
    var unit: String?
    var workouts: [Workout]?
    var lifts: [Lift]?
    /// This week's sets per muscle, in the dashboard chart's order.
    var muscles: [MuscleSets]?
    /// Estimated-max history per lift, most trained first.
    var trends: [Trend]?
    var level: StrengthLevel?
    /// Weeks in a row with the plan hit, for the Streak widget.
    var streak: Streak?
    /// Days trained in the last 26 weeks (yyyy-MM-dd), for its calendar
    /// (the medium size shows the last 12).
    var trainingDays: [String]?
    /// The latest new best estimated max, for the Last PR widget.
    var record: Record?

    private enum CodingKeys: String, CodingKey {
        case nextWorkout = "nextBout"
        case nextTemplateId, programName, sessionsThisWeek, sessionsPlanned, setsThisWeek, weekStart, updatedAt
        case unit, workouts, lifts, muscles, trends, level, streak, trainingDays, record
    }

    struct Streak: Codable {
        var weeks: Int
        /// Workouts a week the plan asks for; nil without a program (one).
        var planned: Int?
    }

    struct Record: Codable {
        var name: String
        /// The set behind it, display unit.
        var weight: Double
        var reps: Int
        var estimatedMax: Double
        /// yyyy-MM-dd.
        var date: String
    }

    struct Workout: Codable {
        var templateId: String
        /// "Day 2: Upper".
        var label: String
    }

    struct Lift: Codable {
        /// The exercise id.
        var id: String
        var name: String
        /// The set behind the best estimated max, in the display unit.
        var bestWeight: Double
        var bestReps: Int
        var estimatedMax: Double
    }

    struct MuscleSets: Codable {
        var key: String
        var label: String
        var sets: Double
        /// One of the lifter's tracked weak points.
        var weak: Bool
    }

    struct Trend: Codable {
        /// The exercise id.
        var id: String
        var name: String
        var points: [Point]

        struct Point: Codable {
            /// yyyy-MM-dd.
            var date: String
            /// Best estimated 1RM that session, display unit.
            var e1rm: Double
        }
    }

    /// Starts the next programmed day (/log?start=…), for the widget's button.
    var startURL: URL? {
        nextTemplateId.flatMap { URL(string: "https://hellblazer.vercel.app/log?start=\($0)") }
    }

    static let appGroup = "group.com.kkrwhofrags.hellblazer"
    static let storageKey = "widget-snapshot"
    private static let accentKey = "widget-accent"

    static var accentHex: String {
        ImplantAccent.hex(UserDefaults(suiteName: appGroup)?.string(forKey: accentKey))
    }

    /// Returns whether the widgets need a redraw.
    static func setAccent(_ value: String?) -> Bool {
        let hex = ImplantAccent.hex(value)
        guard hex != accentHex, let defaults = UserDefaults(suiteName: appGroup) else { return false }
        defaults.set(hex, forKey: accentKey)
        return true
    }

    /// A missing level means the read failed. Carry the previous value in the
    /// same stored snapshot so replacing or clearing it takes a single write.
    static func save(_ data: Data, to defaults: UserDefaults? = UserDefaults(suiteName: appGroup)) {
        guard let defaults else { return }
        if var payload = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
           payload["level"] == nil,
           let previous = defaults.data(forKey: storageKey),
           let cached = (try? JSONSerialization.jsonObject(with: previous)) as? [String: Any],
           let level = cached["level"] {
            payload["level"] = level
            if let merged = try? JSONSerialization.data(withJSONObject: payload) {
                defaults.set(merged, forKey: storageKey)
                return
            }
        }
        defaults.set(data, forKey: storageKey)
    }

    /// Signed out: the widgets have nothing of that account to show.
    static func clear(from defaults: UserDefaults? = UserDefaults(suiteName: appGroup)) {
        defaults?.removeObject(forKey: storageKey)
    }

    static func load(from defaults: UserDefaults? = UserDefaults(suiteName: appGroup)) -> WidgetSnapshot? {
        guard let data = defaults?.data(forKey: storageKey) else { return nil }
        return try? JSONDecoder().decode(WidgetSnapshot.self, from: data)
    }

    /// The first moment of the week after this snapshot's: when its numbers
    /// stop being "this week", and when the widget's timeline redraws.
    func weekEnd() -> Date? {
        let calendar = Calendar(identifier: .iso8601)
        let parser = DateFormatter()
        parser.calendar = calendar
        parser.locale = Locale(identifier: "en_US_POSIX")
        parser.dateFormat = "yyyy-MM-dd"
        guard let start = parser.date(from: weekStart) else { return nil }
        return calendar.date(byAdding: .day, value: 7, to: start)
    }

    func isFromPastWeek(now: Date = Date()) -> Bool {
        guard let end = weekEnd() else { return false }
        return now >= end
    }

    /// The next workout as of `date`: the snapshot's, while its week lasts.
    /// Once the week's over, the day it named may well be done (on the watch,
    /// say, with no push getting through), so the widget doesn't claim one
    /// until the app looks again.
    func nextWorkout(at date: Date) -> String? {
        isFromPastWeek(now: date) ? nil : nextWorkout
    }

    /// The streak as of `date`. Once the snapshot's week is over, it holds
    /// through the next week only if that one was hit; after that, nothing
    /// says the weeks since were, until the app looks again.
    func streakWeeks(at date: Date = Date()) -> Int {
        guard let streak else { return 0 }
        guard let end = weekEnd(), date >= end else { return streak.weeks }
        let hit = sessionsThisWeek >= max(1, streak.planned ?? 1)
        let nextEnd = end.addingTimeInterval(7 * 86_400)
        return hit && date < nextEnd ? streak.weeks : 0
    }
}
