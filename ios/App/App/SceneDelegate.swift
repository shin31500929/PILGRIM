import UIKit
import Capacitor

/// アプリの画面。Google ログインの処理を登録し、ブラウザの「戻る」ボタンがないので、画面の左端からのスワイプで前の画面に戻れるようにする
class PilgrimViewController: CAPBridgeViewController {
    private var splashObservation: NSKeyValueObservation?

    override func viewDidLoad() {
        super.viewDidLoad()
        showSplash()
    }

    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(GoogleSignInPlugin())
        webView?.allowsBackForwardNavigationGestures = true
    }

    /// 最初のページを読み込み終えるまで、起動画面（LaunchScreen）と同じ絵を重ねて白い画面を見せない。
    /// 早く読み込めたときも、ちらつかないように少しの間は表示する
    private func showSplash() {
        guard let webView,
              let splash = UIStoryboard(name: "LaunchScreen", bundle: nil).instantiateInitialViewController()?.view
        else { return }
        splash.frame = view.bounds
        splash.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(splash)

        let earliestEnd = Date().addingTimeInterval(1.2)
        splashObservation = webView.observe(\.isLoading) { [weak self] webView, _ in
            guard !webView.isLoading else { return }
            self?.splashObservation = nil
            // 読み込みが終わっても、まだ描画されていないことがあるので、文字の書体がそろって描画されるまで待つ
            let waitForPaint = """
            await document.fonts.ready;
            await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
            """
            webView.callAsyncJavaScript(waitForPaint, in: nil, in: .defaultClient) { _ in
                DispatchQueue.main.asyncAfter(deadline: .now() + max(0.1, earliestEnd.timeIntervalSinceNow)) {
                    UIView.animate(withDuration: 0.4, animations: { splash.alpha = 0 }) { _ in
                        splash.removeFromSuperview()
                    }
                }
            }
        }
    }
}

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = PilgrimViewController()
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
