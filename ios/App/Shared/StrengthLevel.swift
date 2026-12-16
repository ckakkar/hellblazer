/// The level read by both the phone widgets and the watch. The phone payload
/// can also name the lift closest to its next level and the set it takes.
struct StrengthLevel: Codable, Equatable {
    var name: String
    var score: Double
    var next: String?
    var focus: Focus? = nil

    struct Focus: Codable, Equatable {
        var name: String
        var target: String
    }

    /// A level starts with Beginner filled. The score fills the four remaining
    /// segments, one at a time, through Elite at 4.
    static func segmentFill(_ index: Int, score: Double?) -> Double {
        guard let score, score.isFinite else { return 0 }
        return index == 0 ? 1 : min(1, max(0, score - Double(index - 1)))
    }

    var nextProgress: Int {
        guard score.isFinite else { return 0 }
        return Int(((score - score.rounded(.down)) * 100 + 1e-9).rounded(.down))
    }
}
