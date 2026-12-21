package expo.modules.rubberband

import com.facebook.react.uimanager.PixelUtil.dpToPx
import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.max

private const val UIKIT_RESISTANCE = 0.55f
private const val UIKIT_TRIGGER_PER_LIST_HEIGHT = 0.2f
private const val UIKIT_MIN_TRIGGER_DP = 75f
private const val SPRING_RATE = 10f
private const val SETTLED_PX = 0.5f

/** Keep in step with uikitTrigger.ts, which drives the spinner's progress. */
internal fun uikitTrigger(listHeight: Int): Float =
  max(UIKIT_MIN_TRIGGER_DP.dpToPx(), listHeight * UIKIT_TRIGGER_PER_LIST_HEIGHT)

/** Finger travel <-> content displacement. The first [freeDistance] px move 1:1, as UIKit does for a refresh control's height. */
internal class RubberBand(private val freeDistance: Float, private val viewHeight: Float) {
  fun displacement(fingerTravel: Float): Float {
    if (fingerTravel <= freeDistance) return fingerTravel
    val stretched = (fingerTravel - freeDistance) * UIKIT_RESISTANCE / viewHeight
    return freeDistance + (1 - 1 / (stretched + 1)) * viewHeight
  }

  fun fingerTravel(displacement: Float): Float {
    if (displacement <= freeDistance) return displacement
    val ratio = ((displacement - freeDistance) / viewHeight).coerceAtMost(0.99f)
    return freeDistance + (1 / (1 - ratio) - 1) * viewHeight / UIKIT_RESISTANCE
  }

  fun displacementPerFingerPixel(fingerTravel: Float): Float {
    if (fingerTravel <= freeDistance) return 1f
    val stretched = (fingerTravel - freeDistance) * UIKIT_RESISTANCE / viewHeight
    return UIKIT_RESISTANCE / ((stretched + 1) * (stretched + 1))
  }
}

internal class CriticallyDampedSpring(from: Float, val target: Float, initialVelocity: Float) {
  private val offset = from - target
  private val drift = initialVelocity + SPRING_RATE * offset
  private val peakSeconds = 1 / SPRING_RATE - if (drift == 0f) 0f else offset / drift

  val overshootsTarget = offset * drift < 0

  fun positionAt(seconds: Float): Float =
    target + (offset + drift * seconds) * exp(-SPRING_RATE * seconds)

  fun velocityAt(seconds: Float): Float =
    (drift - SPRING_RATE * (offset + drift * seconds)) * exp(-SPRING_RATE * seconds)

  fun isSettledAt(seconds: Float): Boolean =
    seconds > peakSeconds && abs(positionAt(seconds) - target) < SETTLED_PX
}
