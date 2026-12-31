package expo.modules.tray

import android.app.NotificationManager
import android.content.Context
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Takes this app's notifications off the phone: the ones with this tag, or all of them without one. */
class TrayModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("Tray")

    Function("clear") { tag: String? ->
      val context = appContext.reactContext
      val manager =
        context?.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
      manager?.activeNotifications
        ?.filter { tag == null || it.tag == tag }
        ?.forEach { manager.cancel(it.tag, it.id) }
    }
  }
}
