import AuthenticationServices
import Capacitor

/// Google はアプリ内の WebView でのログインを受け付けないので、ログイン画面だけを
/// システムのブラウザ（ASWebAuthenticationSession）で開き、終わったら WebView に戻す。
@objc(GoogleSignInPlugin)
class GoogleSignInPlugin: CAPPlugin, CAPBridgedPlugin, ASWebAuthenticationPresentationContextProviding {
    let identifier = "GoogleSignInPlugin"
    let jsName = "GoogleSignIn"
    let pluginMethods: [CAPPluginMethod] = []

    // 戻り先のスキームは src/lib/app-shell.ts の APP_CALLBACK_URL とそろえる
    private let callbackScheme = "com.shin31500929.pilgrim"
    private var session: ASWebAuthenticationSession?

    override func shouldOverrideLoad(_ navigationAction: WKNavigationAction) -> NSNumber? {
        guard navigationAction.targetFrame?.isMainFrame == true,
              let url = navigationAction.request.url,
              url.path.hasSuffix("/auth/v1/authorize"),
              let redirect = URLComponents(url: url, resolvingAgainstBaseURL: false)?
                  .queryItems?.first(where: { $0.name == "redirect_to" })?.value,
              redirect.hasPrefix("\(callbackScheme)://")
        else { return nil }

        start(url)
        return true
    }

    private func start(_ url: URL) {
        let session = ASWebAuthenticationSession(url: url, callbackURLScheme: callbackScheme) { [weak self] callbackURL, _ in
            DispatchQueue.main.async {
                self?.session = nil
                // 閉じてキャンセルしたときは、ログイン画面のまま何もしない
                if let callbackURL { self?.finish(callbackURL) }
            }
        }
        session.presentationContextProvider = self
        self.session = session
        session.start()
    }

    /// 受け取った認証コードを WebView 側の /auth/callback に渡す（照合用の Cookie は WebView にある）
    private func finish(_ callbackURL: URL) {
        guard let serverURL = bridge?.config.serverURL,
              var components = URLComponents(url: serverURL, resolvingAgainstBaseURL: false)
        else { return }
        components.path = "/auth/callback"
        components.percentEncodedQuery = URLComponents(url: callbackURL, resolvingAgainstBaseURL: false)?.percentEncodedQuery
        guard let url = components.url else { return }
        webView?.load(URLRequest(url: url))
    }

    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        bridge?.viewController?.view.window ?? ASPresentationAnchor()
    }
}
