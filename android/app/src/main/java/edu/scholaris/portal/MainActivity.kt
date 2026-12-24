package edu.scholaris.portal

import android.content.pm.ApplicationInfo
import android.os.Bundle
import android.view.ViewGroup
import android.webkit.WebView
import androidx.activity.viewModels
import androidx.compose.material3.MaterialTheme
import androidx.compose.ui.platform.ComposeView
import com.getcapacitor.BridgeActivity
import edu.scholaris.portal.ui.update.AppUpdateViewModel
import edu.scholaris.portal.ui.update.AppUpdatesPlugin
import edu.scholaris.portal.ui.update.UpdateDialog

class MainActivity : BridgeActivity() {
    internal val updates: AppUpdateViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        registerPlugin(AppUpdatesPlugin::class.java)
        registerPlugin(DocumentScannerPlugin::class.java)
        registerPlugin(PortalFilesPlugin::class.java)
        super.onCreate(savedInstanceState)
        // The portal stays in the WebView. AlertDialog owns its own Android window.
        addContentView(ComposeView(this).apply {
            setContent { MaterialTheme { UpdateDialog(updates) } }
        }, ViewGroup.LayoutParams(0, 0))
        if (applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0) {
            WebView.setWebContentsDebuggingEnabled(true)
        }
    }
}
