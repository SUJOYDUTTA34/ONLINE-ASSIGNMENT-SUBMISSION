package edu.scholaris.portal

import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Intent
import android.net.Uri
import android.provider.MediaStore
import androidx.activity.result.ActivityResult
import androidx.core.content.FileProvider
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import java.io.File
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

@CapacitorPlugin(name = "DocumentScanner")
class DocumentScannerPlugin : Plugin() {
    private val executor = Executors.newSingleThreadExecutor()
    private val scanning = AtomicBoolean()
    private var cameraFile: File? = null

    @PluginMethod
    fun scan(call: PluginCall) {
        if (!scanning.compareAndSet(false, true)) {
            call.reject("A document scan is already in progress.")
            return
        }

        try {
            val intent = if (call.getString("source") == "camera") {
                val file = File.createTempFile("coursework-", ".jpg", context.cacheDir)
                cameraFile = file
                val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
                Intent(MediaStore.ACTION_IMAGE_CAPTURE).apply {
                    putExtra(MediaStore.EXTRA_OUTPUT, uri)
                    clipData = ClipData.newRawUri("Coursework photo", uri)
                    addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }
            } else {
                Intent(Intent.ACTION_GET_CONTENT).apply {
                    type = "image/*"
                    addCategory(Intent.CATEGORY_OPENABLE)
                }
            }
            startActivityForResult(call, intent, "imageSelected")
        } catch (error: Exception) {
            finishScan()
            call.reject("Could not open the camera or photo picker.", error)
        }
    }

    @ActivityCallback
    private fun imageSelected(call: PluginCall?, result: ActivityResult) {
        if (call == null || result.resultCode != Activity.RESULT_OK) {
            finishScan()
            call?.resolve(JSObject().put("cancelled", true))
            return
        }

        val uri = cameraFile?.let(Uri::fromFile) ?: result.data?.data
        if (uri == null) {
            finishScan()
            call.reject("Could not open the selected photo.")
            return
        }

        executor.execute {
            try {
                val image = InputImage.fromFilePath(context, uri)
                val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
                try {
                    recognizer.process(image).addOnCompleteListener { task ->
                        recognizer.close()
                        finishScan()
                        if (task.isSuccessful) call.resolve(JSObject().put("text", task.result.text))
                        else call.reject("Could not read text from this photo. Try a clearer image.")
                    }
                } catch (error: Exception) {
                    recognizer.close()
                    throw error
                }
            } catch (error: Exception) {
                finishScan()
                call.reject("Could not read the selected photo.", error)
            }
        }
    }

    @PluginMethod
    fun copyText(call: PluginCall) {
        val text = call.getString("text").orEmpty()
        val clipboard = context.getSystemService(ClipboardManager::class.java)
        if (text.isBlank() || clipboard == null) {
            call.reject("There is no text to copy.")
            return
        }
        activity.runOnUiThread {
            clipboard.setPrimaryClip(ClipData.newPlainText("Scanned coursework", text))
            call.resolve()
        }
    }

    private fun finishScan() {
        cameraFile?.delete()
        cameraFile = null
        scanning.set(false)
    }

    override fun handleOnDestroy() {
        executor.shutdown()
        finishScan()
    }
}
