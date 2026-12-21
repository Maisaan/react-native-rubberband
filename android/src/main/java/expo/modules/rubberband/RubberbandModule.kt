package expo.modules.rubberband

import com.facebook.react.uimanager.PixelUtil.dpToPx
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class RubberbandModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("Rubberband")

    View(RubberbandView::class) {
      Events("onTrigger")

      Prop("triggerDistance") { view: RubberbandView, distance: Float? ->
        view.triggerDistance = distance?.dpToPx()
      }

      Prop("holdDistance") { view: RubberbandView, distance: Float ->
        view.holdDistance = distance.dpToPx()
      }

      Prop("refreshing") { view: RubberbandView, refreshing: Boolean ->
        view.refreshing = refreshing
      }

      Prop("answeredTriggers") { view: RubberbandView, count: Int ->
        view.answeredTriggers = count
      }

      OnViewDidUpdateProps { view: RubberbandView ->
        view.applyRefreshing()
      }
    }
  }
}
