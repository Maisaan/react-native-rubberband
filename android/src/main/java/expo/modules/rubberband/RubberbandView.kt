package expo.modules.rubberband

import android.content.Context
import android.graphics.Rect
import android.view.Choreographer
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.view.ViewGroup
import android.view.ViewTreeObserver
import com.facebook.react.bridge.ReactContext
import com.facebook.react.uimanager.UIManagerHelper
import com.facebook.react.uimanager.events.NativeGestureUtil
import com.facebook.react.views.scroll.ReactScrollView
import com.facebook.react.views.scroll.ReactScrollViewHelper
import com.facebook.react.views.scroll.ScrollEvent
import com.facebook.react.views.scroll.ScrollEventType
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.min

private const val NANOS_PER_SECOND = 1_000_000_000f
private const val UP = 1
private const val DOWN = -1

class RubberbandView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  var triggerDistance: Float? = null
  var holdDistance = 0f
    set(value) {
      if (field == value) return
      field = value
      if (isTouching) {
        fingerTravel = rubberBand.fingerTravel(pull)
      } else if (isHeld && pull > 0) {
        settle(value)
      }
    }
  var refreshing = false
    set(value) {
      field = value
      isRefreshingUnapplied = true
    }
  var answeredTriggers = 0
    set(value) {
      field = value
      isRefreshingUnapplied = true
    }
  private var isRefreshingUnapplied = false

  private val onTrigger by EventDispatcher<Unit>()
  private val touchSlop = ViewConfiguration.get(context).scaledTouchSlop

  private var list: ReactScrollView? = null
  private var pull = 0f
  private var isHeld = false

  private var spring: CriticallyDampedSpring? = null
  private var springStartNanos = 0L

  private var isDispatchingTouch = false
  private var isTouching = false
  private var hasDragged = false
  private var wasHeldAtTouchStart = false
  private var interruptedTarget: Float? = null
  private var fingerTravel = 0f
  private var releaseVelocity = 0f

  private var isDraggingUnscrollableList = false
  private var activePointerId = MotionEvent.INVALID_POINTER_ID
  private var anchorX = 0f
  private var anchorY = 0f

  private val triggerPoint get() = triggerDistance ?: uikitTrigger(list?.height ?: height)
  private val isListAtTop get() = list?.scrollY == 0
  private val restingPull get() = if (isHeld) holdDistance else 0f
  private val rubberBand get() = RubberBand(holdDistance, height.coerceAtLeast(1).toFloat())

  fun applyRefreshing() {
    if (!isRefreshingUnapplied) return
    isRefreshingUnapplied = false
    if (refreshing == isHeld) return
    isHeld = refreshing
    if (!isTouching) settle(if (isListAtTop) restingPull else 0f)
  }

  // region Touch lifecycle

  override fun dispatchTouchEvent(event: MotionEvent): Boolean {
    when (event.actionMasked) {
      MotionEvent.ACTION_DOWN -> grab()
      MotionEvent.ACTION_MOVE -> resumeNestedScrollAtTop()
    }
    isDispatchingTouch = true
    val handled = super.dispatchTouchEvent(event)
    isDispatchingTouch = false
    when (event.actionMasked) {
      MotionEvent.ACTION_DOWN -> if (!handled) release(canTrigger = false)
      MotionEvent.ACTION_UP -> release(canTrigger = true)
      MotionEvent.ACTION_CANCEL -> release(canTrigger = false)
    }
    return handled
  }

  private fun grab() {
    attachToList()
    list?.isNestedScrollingEnabled = true
    interruptedTarget = spring?.target
    stopSpring()
    isTouching = true
    hasDragged = false
    wasHeldAtTouchStart = isHeld
    releaseVelocity = 0f
    fingerTravel = rubberBand.fingerTravel(pull)
  }

  private fun dragBy(distance: Float) {
    hasDragged = true
    fingerTravel = (fingerTravel + distance).coerceAtLeast(0f)
    val newPull = rubberBand.displacement(fingerTravel)
    if (newPull != pull) moveTo(newPull)
  }

  private fun release(canTrigger: Boolean) {
    if (!isTouching) return
    isTouching = false
    when {
      !isListAtTop -> settle(0f)
      !hasDragged -> resumeInterruptedSettle()
      pull > 0 -> letGo(canTrigger)
    }
  }

  private fun resumeInterruptedSettle() {
    val target = if (isHeld != wasHeldAtTouchStart) restingPull else interruptedTarget
    target?.let { settle(it) }
  }

  private fun letGo(canTrigger: Boolean) {
    val isFlungIntoList =
      releaseVelocity < 0 && CriticallyDampedSpring(pull, 0f, releaseVelocity).overshootsTarget
    if (isFlungIntoList) {
      settle(0f, releaseVelocity)
      return
    }

    val velocity = releaseVelocity * rubberBand.displacementPerFingerPixel(fingerTravel)
    val isTriggering = canTrigger && !wasHeldAtTouchStart && !isHeld && pull >= triggerPoint
    if (isTriggering) {
      isHeld = true
      onTrigger(Unit)
    }
    val target = if (isTriggering || velocity > 0) restingPull else min(pull, restingPull)
    if (target != pull) settle(target, velocity)
  }

  // endregion

  // region Scrollable list: the platform ScrollView hands over the scroll it can't use

  override fun onStartNestedScroll(child: View, target: View, axes: Int): Boolean =
    target === list && axes and SCROLL_AXIS_VERTICAL != 0

  override fun onNestedPreScroll(target: View, dx: Int, dy: Int, consumed: IntArray) {
    val isPushingUp = dy > 0
    if (!isPushingUp) return
    if (pull > 0) {
      consumed[1] = min(dy, ceil(fingerTravel).toInt())
      dragBy(-dy.toFloat())
    } else if (!target.canScrollVertically(UP)) {
      // An accepted nested scroll suppresses Android's own stretch at the bottom edge.
      target.stopNestedScroll()
    }
  }

  override fun onNestedScroll(target: View, dxConsumed: Int, dyConsumed: Int, dxUnconsumed: Int, dyUnconsumed: Int) {
    if (dyUnconsumed < 0) dragBy(-dyUnconsumed.toFloat())
  }

  override fun onNestedPreFling(target: View, velocityX: Float, velocityY: Float): Boolean {
    if (pull <= 0) return false
    releaseVelocity = -velocityY
    return true
  }

  /** Gesture Handler's lists get touches directly, so the end of their nested scroll is the only sign of a release. */
  override fun onStopNestedScroll(child: View) {
    super.onStopNestedScroll(child)
    if (!isDispatchingTouch) release(canTrigger = true)
  }

  private fun resumeNestedScrollAtTop() {
    list?.takeIf { !it.canScrollVertically(DOWN) }?.startNestedScroll(SCROLL_AXIS_VERTICAL)
  }

  // endregion

  // region List shorter than its viewport: ScrollView ignores these drags, so take them over

  override fun onInterceptTouchEvent(event: MotionEvent): Boolean {
    when (event.actionMasked) {
      MotionEvent.ACTION_DOWN -> {
        isDraggingUnscrollableList = false
        anchorTo(event, 0)
      }
      MotionEvent.ACTION_POINTER_UP -> anchorToRemainingPointer(event)
      MotionEvent.ACTION_MOVE -> {
        val list = list ?: return false
        if (shouldTakeOver(list, event)) {
          startDraggingUnscrollableList(list, event)
          return true
        }
      }
    }
    return false
  }

  override fun onTouchEvent(event: MotionEvent): Boolean {
    if (!isDraggingUnscrollableList) return super.onTouchEvent(event)
    when (event.actionMasked) {
      MotionEvent.ACTION_MOVE -> {
        val pointerIndex = event.findPointerIndex(activePointerId)
        if (pointerIndex >= 0) {
          val previousY = anchorY
          anchorTo(event, pointerIndex)
          dragBy(anchorY - previousY)
        }
      }
      MotionEvent.ACTION_POINTER_DOWN -> anchorTo(event, event.actionIndex)
      MotionEvent.ACTION_POINTER_UP -> anchorToRemainingPointer(event)
      MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
        isDraggingUnscrollableList = false
        list?.let { ReactScrollViewHelper.emitScrollEndDragEvent(it, 0f, 0f) }
        NativeGestureUtil.notifyNativeGestureEnded(this, event)
      }
    }
    return true
  }

  private fun shouldTakeOver(list: ReactScrollView, event: MotionEvent): Boolean {
    if (!list.scrollEnabled || list.canScrollVertically(UP) || list.canScrollVertically(DOWN)) return false
    val pointerIndex = event.findPointerIndex(activePointerId)
    if (pointerIndex < 0) return false
    val travelX = event.getX(pointerIndex) - anchorX
    val travelY = event.getY(pointerIndex) - anchorY
    val isVertical = abs(travelY) > touchSlop && abs(travelY) > abs(travelX)
    if (!isVertical || (travelY < 0 && pull <= 0)) return false
    val direction = if (travelY > 0) DOWN else UP
    return !hasScrollableAt(this, anchorX, anchorY, direction)
  }

  private fun hasScrollableAt(parent: ViewGroup, x: Float, y: Float, direction: Int): Boolean {
    val bounds = Rect()
    val localX = x + parent.scrollX
    val localY = y + parent.scrollY
    for (index in 0 until parent.childCount) {
      val child = parent.getChildAt(index)
      child.getHitRect(bounds)
      if (!bounds.contains(localX.toInt(), localY.toInt())) continue
      if (child.canScrollVertically(direction)) return true
      if (child is ViewGroup && hasScrollableAt(child, localX - child.x, localY - child.y, direction)) return true
    }
    return false
  }

  private fun startDraggingUnscrollableList(list: ReactScrollView, event: MotionEvent) {
    isDraggingUnscrollableList = true
    anchorTo(event, event.findPointerIndex(activePointerId))
    parent?.requestDisallowInterceptTouchEvent(true)
    NativeGestureUtil.notifyNativeGestureStarted(this, event)
    ReactScrollViewHelper.emitScrollBeginDragEvent(list)
  }

  private fun anchorTo(event: MotionEvent, pointerIndex: Int) {
    activePointerId = event.getPointerId(pointerIndex)
    anchorX = event.getX(pointerIndex)
    anchorY = event.getY(pointerIndex)
  }

  private fun anchorToRemainingPointer(event: MotionEvent) {
    if (event.getPointerId(event.actionIndex) != activePointerId) return
    anchorTo(event, if (event.actionIndex == 0) 1 else 0)
  }

  // endregion

  // region Moving the content

  private fun settle(target: Float, velocity: Float = 0f) {
    stopSpring()
    if (pull == target && velocity == 0f) return
    spring = CriticallyDampedSpring(from = pull, target = target, initialVelocity = velocity)
    springStartNanos = System.nanoTime()
    Choreographer.getInstance().postFrameCallback(advanceSpring)
  }

  private fun stopSpring() {
    spring = null
    Choreographer.getInstance().removeFrameCallback(advanceSpring)
  }

  private val advanceSpring = object : Choreographer.FrameCallback {
    override fun doFrame(frameTimeNanos: Long) {
      val spring = spring ?: return
      val seconds = ((frameTimeNanos - springStartNanos) / NANOS_PER_SECOND).coerceAtLeast(0f)
      val position = spring.positionAt(seconds)
      val hasCrossedIntoList = spring.target == 0f && position < 0
      when {
        hasCrossedIntoList -> {
          stopSpring()
          moveTo(0f)
          list?.fling(-spring.velocityAt(seconds).toInt())
        }
        spring.isSettledAt(seconds) -> {
          stopSpring()
          moveTo(spring.target)
        }
        else -> {
          moveTo(position)
          Choreographer.getInstance().postFrameCallback(this)
        }
      }
    }
  }

  private fun moveTo(newPull: Float) {
    pull = newPull
    val list = list ?: return
    val content = list.getChildAt(0) ?: return
    content.translationY = newPull
    syncMeasuredOffset(list)
    emitScroll(list, content)
  }

  /** Keeps measure() and press regions aligned with where the content is drawn. */
  private fun syncMeasuredOffset(list: ReactScrollView) {
    ReactScrollViewHelper.updateFabricScrollState(list, list.scrollX, (list.scrollY - pull).toInt())
  }

  private fun emitScroll(list: ReactScrollView, content: View) {
    val reactContext = list.context as ReactContext
    UIManagerHelper.getEventDispatcher(reactContext)?.dispatchEvent(
      ScrollEvent.obtain(
        UIManagerHelper.getSurfaceId(reactContext),
        list.id,
        ScrollEventType.SCROLL,
        list.scrollX.toFloat(),
        list.scrollY - pull,
        0f,
        0f,
        content.width,
        content.height,
        list.width,
        list.height
      )
    )
  }

  // endregion

  // region Following the list as React mounts, swaps and lays it out

  private val beforeDraw = ViewTreeObserver.OnPreDrawListener {
    if (isHeld || pull > 0) {
      if (list?.isAttachedToWindow != true) attachToList()
      if (pull > 0) reapplyPull()
    }
    true
  }

  /** ReactScrollView resets its reported offset after touches and layouts, and React may replace the content view. */
  private fun reapplyPull() {
    val list = list ?: return
    val content = list.getChildAt(0) ?: return
    if (content.translationY != pull) moveTo(pull) else syncMeasuredOffset(list)
  }

  private fun attachToList() {
    val found = findScrollView(this)
    if (found === list) return
    list?.setOnScrollChangeListener(null)
    list?.getChildAt(0)?.translationY = 0f
    list = found
    if (found == null) {
      stopSpring()
      pull = 0f
      return
    }
    found.setOnScrollChangeListener { _, _, scrollY, _, _ -> closeIfScrolledAway(scrollY) }
    if (found.scrollY > 0) {
      stopSpring()
      moveTo(0f)
    } else if (isHeld && !isTouching && pull == 0f) {
      settle(holdDistance)
    }
  }

  private fun closeIfScrolledAway(scrollY: Int) {
    val isClosing = spring?.target == 0f
    if (scrollY > 0 && pull > 0 && !isTouching && !isClosing) settle(0f)
  }

  private fun findScrollView(parent: ViewGroup): ReactScrollView? {
    for (index in 0 until parent.childCount) {
      val child = parent.getChildAt(index)
      if (child is ReactScrollView) return child
      if (child is ViewGroup) findScrollView(child)?.let { return it }
    }
    return null
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    viewTreeObserver.addOnPreDrawListener(beforeDraw)
    if (pull > 0) settle(restingPull)
  }

  override fun onDetachedFromWindow() {
    viewTreeObserver.removeOnPreDrawListener(beforeDraw)
    super.onDetachedFromWindow()
    isTouching = false
    isDraggingUnscrollableList = false
    stopSpring()
  }

  // endregion
}
