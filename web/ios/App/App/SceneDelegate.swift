import UIKit
import Capacitor

// The iOS 27 SDK refuses to launch an app without the UIScene life cycle
// ("UIScene life cycle is required"): build 22 / build 4, the first ones from
// Xcode 27.1, died on open for exactly this. Capacitor 8.5 routes scene events
// through SceneDelegateProxy; AppDelegate.configurationForConnecting names this
// class and Info.plist carries the matching UIApplicationSceneManifest.
class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = AppViewController()
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}

// Registers the app's own plugins, which live in this target rather than in a package.
class AppViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(WideClipsPlugin())
    }
}

// The landscape (16:9) hero clips ship as iPad-only data sets in Assets.xcassets
// (written by scripts/build-hevc.sh --swap), so app thinning leaves them out of
// iPhone downloads. A data set can't be played from the catalog, so the first
// launch after an install or update copies them out to Caches and hands the web
// layer that folder (game/wideClips.ts). On an iPhone the manifest isn't there
// and prepare() returns nothing, so the game keeps the portrait clips.
// Caches can be purged by the system; every launch re-checks and re-copies.
@objc(WideClipsPlugin)
public class WideClipsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "WideClipsPlugin"
    public let jsName = "WideClips"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "prepare", returnType: CAPPluginReturnPromise)
    ]

    static let manifestName = "wide-manifest"

    @objc func prepare(_ call: CAPPluginCall) {
        DispatchQueue.global(qos: .utility).async {
            guard let manifest = NSDataAsset(name: Self.manifestName),
                  let paths = try? JSONDecoder().decode([String].self, from: manifest.data) else {
                call.resolve([:])
                return
            }
            let fm = FileManager.default
            guard let caches = fm.urls(for: .cachesDirectory, in: .userDomainMask).first else {
                call.resolve([:])
                return
            }
            let root = caches.appendingPathComponent("wide", isDirectory: true)
            let version = (Bundle.main.infoDictionary?["CFBundleVersion"] as? String) ?? "0"
            let stamp = root.appendingPathComponent(".version")
            let current = (try? String(contentsOf: stamp, encoding: .utf8)) == version
            do {
                for path in paths {
                    let dest = root.appendingPathComponent(path)
                    if current && fm.fileExists(atPath: dest.path) { continue }
                    // data set names can't hold "/", so the build script writes them with "~"
                    guard let asset = NSDataAsset(name: path.replacingOccurrences(of: "/", with: "~")) else {
                        call.resolve([:])
                        return
                    }
                    try fm.createDirectory(at: dest.deletingLastPathComponent(), withIntermediateDirectories: true)
                    try asset.data.write(to: dest, options: .atomic)
                }
                if !current { try version.write(to: stamp, atomically: true, encoding: .utf8) }
                call.resolve(["path": root.path])
            } catch {
                call.resolve([:])
            }
        }
    }
}
