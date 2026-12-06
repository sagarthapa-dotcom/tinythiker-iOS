import SwiftUI
import Shared

/// iOS entry point. The whole app is the shared Kotlin/Compose UI (`App()` in the shared module);
/// this Swift file only hosts it, full screen, on iPhone and iPad. 
@main
struct iOSApp: App {
    var body: some Scene {
        WindowGroup {
            ComposeView()
                .ignoresSafeArea()          // Compose fills the screen and keeps the game inside the safe area itself
                .statusBarHidden(true)
                .persistentSystemOverlays(.hidden)
        }
    }
}

/// Wraps the Kotlin `MainViewController()` for SwiftUI.
struct ComposeView: UIViewControllerRepresentable {
    /// Creates the Compose view controller once.
    func makeUIViewController(context: Context) -> UIViewController {
        MainViewControllerKt.MainViewController()
    }

    /// Nothing to update: the Kotlin side owns all state.
    func updateUIViewController(_ uiViewController: UIViewController, context: Context) {}
}
