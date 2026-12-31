import UIKit

/// 起動直後に重ねる絵。LaunchScreen（ロゴと屋根だけの動かない画面）と同じ配置に、季節の枝と舞い落ちるものを足す。
/// LaunchScreen は iOS が保存した画像を出すだけで、季節で変えることも動かすこともできないため、ここで足している
class SplashView: UIView {
    /// 季節の区切りは src/lib/scene.ts とそろえる
    private enum Season {
        case spring, summer, autumn, winter

        static var current: Season {
            var calendar = Calendar(identifier: .gregorian)
            calendar.timeZone = TimeZone(identifier: "Asia/Tokyo") ?? .current
            switch calendar.component(.month, from: Date()) {
            case 3...5: return .spring
            case 6...8: return .summer
            case 9...11: return .autumn
            default: return .winter
            }
        }

        var branchImage: String {
            switch self {
            case .spring: return "SplashSpring"
            case .summer: return "SplashSummer"
            case .autumn: return "SplashAutumn"
            case .winter: return "SplashWinter"
            }
        }
    }

    private let season = Season.current
    private let branch = UIImageView()
    private let emitter = CAEmitterLayer()
    private let animates = !UIAccessibility.isReduceMotionEnabled

    /// LaunchScreen が読み込めないときは nil
    init?(frame: CGRect, launchScreen: UIView?) {
        guard let launchScreen else { return nil }
        super.init(frame: frame)
        accessibilityElementsHidden = true

        launchScreen.frame = bounds
        launchScreen.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        addSubview(launchScreen)

        // ロゴと屋根の後ろに、舞い落ちるもの、枝の順に重ねる
        let falling = UIView(frame: bounds)
        falling.layer.addSublayer(emitter)
        launchScreen.insertSubview(falling, at: 0)
        branch.image = UIImage(named: season.branchImage)
        branch.alpha = 0
        // 右上の端を軸に揺らす
        branch.layer.anchorPoint = CGPoint(x: 1, y: 0)
        launchScreen.insertSubview(branch, aboveSubview: falling)
    }

    required init?(coder: NSCoder) { nil }

    override func layoutSubviews() {
        super.layoutSubviews()
        let width = min(bounds.width * 0.7, bounds.height * 0.4 * 280 / 300)
        branch.bounds = CGRect(x: 0, y: 0, width: width, height: width * 300 / 280)
        // 揺れたときに端が見えないよう、少し外にはみ出させる（center は軸の位置になる）
        branch.center = CGPoint(x: bounds.maxX + 6, y: -4)

        emitter.frame = bounds
        emitter.emitterPosition = CGPoint(x: bounds.midX, y: -20)
        emitter.emitterSize = CGSize(width: bounds.width * 1.3, height: 0)
    }

    override func didMoveToWindow() {
        super.didMoveToWindow()
        guard window != nil, branch.alpha == 0 else { return }

        UIView.animate(withDuration: 0.5) { self.branch.alpha = 1 }
        guard animates else { return }

        let sway = CABasicAnimation(keyPath: "transform.rotation.z")
        sway.fromValue = -0.02
        sway.toValue = 0.025
        sway.duration = 1.6
        sway.autoreverses = true
        sway.repeatCount = .infinity
        sway.timingFunction = CAMediaTimingFunction(name: .easeInEaseOut)
        branch.layer.add(sway, forKey: "sway")

        startFalling()
    }

    private func startFalling() {
        emitter.emitterShape = .line
        emitter.emitterCells = [fallingCell()]
        emitter.beginTime = CACurrentMediaTime()
        emitter.seed = .random(in: 1...UInt32.max)
        scatterAtStart()

        let fadeIn = CABasicAnimation(keyPath: "opacity")
        fadeIn.fromValue = 0
        fadeIn.toValue = 1
        fadeIn.duration = 0.6
        emitter.superlayer?.add(fadeIn, forKey: "fadeIn")
    }

    /// 上から降ってくるのを待つと表示が終わってしまうので、最初の1回だけ画面全体に散らす
    private func scatterAtStart() {
        let height = bounds.height + 240
        let duration = 0.1
        let cell = fallingCell()
        // 上から降り続けているときと同じ量になるようにする
        cell.birthRate *= Float(height / cell.velocity / duration)

        let scatter = CAEmitterLayer()
        scatter.frame = bounds
        scatter.emitterShape = .rectangle
        scatter.emitterMode = .surface
        scatter.emitterPosition = CGPoint(x: bounds.midX, y: bounds.midY - 120)
        scatter.emitterSize = CGSize(width: bounds.width * 1.3, height: height)
        scatter.emitterCells = [cell]
        scatter.beginTime = CACurrentMediaTime()
        scatter.seed = .random(in: 1...UInt32.max)

        // ふだんは 0 にして、最初の一瞬だけ出す
        scatter.birthRate = 0
        let burst = CABasicAnimation(keyPath: "birthRate")
        burst.fromValue = 1
        burst.toValue = 1
        burst.duration = duration
        scatter.add(burst, forKey: "burst")
        emitter.superlayer?.addSublayer(scatter)
    }

    private func fallingCell() -> CAEmitterCell {
        let cell = CAEmitterCell()
        cell.lifetime = 12
        cell.emissionLongitude = .pi / 2 + 0.25
        cell.emissionRange = 0.3
        cell.velocity = 110
        cell.velocityRange = 40
        cell.scale = 0.8
        cell.scaleRange = 0.3

        let image: UIImage?
        switch season {
        case .spring:
            image = UIImage(named: "SplashPetal")
            cell.birthRate = 2.6
            cell.spinRange = 2.5
        case .summer:
            image = UIImage(named: "SplashLeaf")
            cell.color = UIColor(red: 0.49, green: 0.64, blue: 0.35, alpha: 1).cgColor
            cell.birthRate = 0.8
            cell.spinRange = 1.5
        case .autumn:
            image = UIImage(named: "SplashLeaf")
            cell.color = UIColor(red: 0.79, green: 0.29, blue: 0.23, alpha: 1).cgColor
            cell.birthRate = 1.6
            cell.spinRange = 1.5
        case .winter:
            image = UIImage(named: "SplashSnow")
            cell.birthRate = 6
            cell.velocity = 80
        }
        cell.contents = image?.cgImage
        cell.contentsScale = image?.scale ?? 1
        return cell
    }
}
