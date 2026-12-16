import SwiftUI
import WidgetKit

@main
struct HellBlazerWidgets: WidgetBundle {
    var body: some Widget {
        NextWorkoutWidget()
        MuscleSetsWidget()
        LiftTrendWidget()
        RecoveryWidget()
        StrengthLevelWidget()
        StreakWidget()
        RecordWidget()
        WorkoutLiveActivity()
        if #available(iOSApplicationExtension 18.0, *) {
            StartWorkoutControl()
            LogSetControl()
        }
    }
}
