package edu.scholaris.portal

import android.app.Activity
import android.content.Intent
import android.print.PrintManager
import android.util.Base64
import androidx.activity.result.ActivityResult
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import java.io.File

@CapacitorPlugin(name = "PortalFiles")
class PortalFilesPlugin : Plugin() {
    private var download: File? = null

    @PluginMethod
    fun begin(call: PluginCall) {
        if (download != null) {
            call.reject("Another file is being saved.")
            return
        }
        try {
            download = File.createTempFile("portal-download-", null, context.cacheDir)
            call.resolve()
        } catch (error: Exception) {
            call.reject("Could not prepare the download.", error)
        }
    }

    @PluginMethod
    fun append(call: PluginCall) {
        val file = download
        val chunk = call.getString("chunk")
        if (file == null || chunk == null) {
            call.reject("This download is no longer available.")
            return
        }
        try {
            file.appendBytes(Base64.decode(chunk, Base64.DEFAULT))
            call.resolve()
        } catch (error: Exception) {
            call.reject("Could not prepare the download.", error)
        }
    }

    @PluginMethod
    fun save(call: PluginCall) {
        if (download == null) {
            call.reject("This download is no longer available.")
            return
        }
        val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = call.getString("mimeType") ?: "application/octet-stream"
            putExtra(Intent.EXTRA_TITLE, call.getString("filename") ?: "download")
        }
        try {
            startActivityForResult(call, intent, "saveSelected")
        } catch (error: Exception) {
            call.reject("Could not open the Android save dialog.", error)
        }
    }

    @ActivityCallback
    private fun saveSelected(call: PluginCall?, result: ActivityResult) {
        val file = download
        val uri = result.data?.data
        if (result.resultCode != Activity.RESULT_OK || uri == null || file == null) {
            call?.resolve()
            return
        }

        bridge.execute {
            try {
                val output = context.contentResolver.openOutputStream(uri, "w")
                    ?: throw java.io.IOException("The destination is unavailable")
                output.use { stream -> file.inputStream().use { it.copyTo(stream) } }
                call?.resolve()
            } catch (error: Exception) {
                call?.reject("Could not save this file.", error)
            } finally {
                clearDownload()
            }
        }
    }

    @PluginMethod
    fun clear(call: PluginCall) {
        clearDownload()
        call.resolve()
    }

    @PluginMethod
    fun printReceipt(call: PluginCall) {
        activity.runOnUiThread {
            try {
                val printer = context.getSystemService(PrintManager::class.java)
                    ?: throw IllegalStateException("Printing is unavailable")
                printer.print("Scholaris receipt", bridge.webView.createPrintDocumentAdapter("Scholaris receipt"), null)
                call.resolve()
            } catch (error: Exception) {
                call.reject("Could not open the Android print dialog.", error)
            }
        }
    }

    private fun clearDownload() {
        download?.delete()
        download = null
    }

    override fun handleOnDestroy() {
        clearDownload()
    }
}
