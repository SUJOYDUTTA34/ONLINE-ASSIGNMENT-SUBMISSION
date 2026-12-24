package edu.scholaris.portal

import android.os.Bundle
import android.content.pm.ApplicationInfo
import android.webkit.WebView
import com.getcapacitor.BridgeActivity

class MainActivity : BridgeActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        registerPlugin(DocumentScannerPlugin::class.java)
        registerPlugin(PortalFilesPlugin::class.java)
        super.onCreate(savedInstanceState)
        if (applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0) {
            WebView.setWebContentsDebuggingEnabled(true)
        }
    }
}
