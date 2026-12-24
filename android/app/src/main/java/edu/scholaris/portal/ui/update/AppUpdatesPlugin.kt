package edu.scholaris.portal.ui.update

import androidx.lifecycle.lifecycleScope
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import edu.scholaris.portal.MainActivity
import edu.scholaris.portal.data.update.UpdateState
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch

// The WebView can request a check or show the dialog, never supply a URL or install a file.
@CapacitorPlugin(name = "AppUpdates")
class AppUpdatesPlugin : Plugin() {
    @PluginMethod
    fun dashboard(call: PluginCall) {
        val host = activity as MainActivity
        host.lifecycleScope.launch {
            host.updates.checkOnce()
            val result = host.updates.state.first { it != UpdateState.Checking && it != UpdateState.Idle }
            call.resolve(JSObject().apply { put("version", result.info?.versionName.orEmpty()) })
        }
    }

    @PluginMethod
    fun show(call: PluginCall) {
        val host = activity as MainActivity
        host.lifecycleScope.launch {
            if (call.getBoolean("check", false) == true) host.updates.checkNow()
            else host.updates.showUpdate()
            call.resolve()
        }
    }
}
