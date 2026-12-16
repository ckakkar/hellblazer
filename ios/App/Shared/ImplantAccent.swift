import Foundation

/// The lifter's accent, from the page's Settings: the web preference cookie
/// holds a palette key (src/lib/accents.ts) and the watch bridge sends a
/// swatch. Every target reads it (the app stores it for the widgets, the
/// widgets and the watch draw with it), so it lives in Shared, not in
/// Brand.swift, which the app doesn't build. Keys from before 3.0 (the
/// retired palettes) fall back to acid.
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
