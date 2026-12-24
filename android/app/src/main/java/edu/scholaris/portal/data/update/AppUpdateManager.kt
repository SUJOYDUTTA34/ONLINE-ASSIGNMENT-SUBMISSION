package edu.scholaris.portal.data.update

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import androidx.core.content.FileProvider
import edu.scholaris.portal.BuildConfig
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.withContext
import okhttp3.Call
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.ResponseBody
import java.io.File
import java.io.IOException
import java.security.MessageDigest
import java.util.concurrent.TimeUnit

class AppUpdateManager(private val context: Context) {
    // GitHub requests must never carry portal credentials or log APK bodies.
    private val client = OkHttpClient.Builder()
        .followRedirects(true)
        .followSslRedirects(true)
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(45, TimeUnit.SECONDS)
        .addNetworkInterceptor { chain ->
            if (!chain.request().isHttps) throw IOException("Insecure redirect")
            chain.proceed(chain.request())
        }.build()

    private val directory = File(context.cacheDir, "updates")
    private val apk = File(directory, "scholaris_update.apk")
    private val mutableState = MutableStateFlow<UpdateState>(UpdateState.Idle)
    val state = mutableState.asStateFlow()
    private var activeCall: Call? = null

    suspend fun check() {
        if (activeCall != null) return
        mutableState.value = UpdateState.Checking
        val url = "${BuildConfig.UPDATE_METADATA_URL}?t=${System.currentTimeMillis()}"
        val call = client.newCall(Request.Builder().url(url).build())
        call.timeout().timeout(25, TimeUnit.SECONDS)
        activeCall = call
        try {
            mutableState.value = withContext(Dispatchers.IO) {
                val info = call.execute().use { response ->
                    if (!response.isSuccessful) throw IOException()
                    // Limit memory use even if a large binary is published as version.json.
                    val limit = 512L * 1024
                    val metadata = response.peekBody(limit + 1)
                    if (metadata.contentLength() > limit) throw IOException("Oversized update metadata")
                    AppUpdateInfo.parse(metadata.string())
                }
                info.checkInstalledVersion(directory)
            }
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            mutableState.value = UpdateState.Error("Couldn't check for updates. Check your connection and try again.")
        } finally {
            activeCall = null
        }
    }

    suspend fun download() {
        val current = state.value
        if (current !is UpdateState.UpdateAvailable && current !is UpdateState.Error) return
        val info = current.info ?: return
        val call = client.newCall(Request.Builder().url(info.apkUrl).build())
        activeCall = call
        mutableState.value = UpdateState.Downloading(info, 0f, 0, -1)
        try {
            withContext(Dispatchers.IO) {
                directory.mkdirs()
                apk.delete()
                call.execute().use { response ->
                    if (!response.isSuccessful) throw IOException()
                    response.body!!.saveVerified(apk, info) { mutableState.value = it }
                }
                @Suppress("DEPRECATION")
                val archive = context.packageManager.getPackageArchiveInfo(apk.path, 0)
                @Suppress("DEPRECATION")
                if (archive?.packageName != context.packageName || archive.versionCode != info.versionCode) {
                    throw VerificationException()
                }
            }
            if (!call.isCanceled()) {
                mutableState.value = installState(info, autoLaunch = true)
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            val message = if (e is VerificationException) {
                "The update failed verification and was deleted. Please download it again."
            } else {
                "Download failed. Check your connection and available storage, then try again."
            }
            if (!call.isCanceled()) mutableState.value = UpdateState.Error(message, info)
        } finally {
            activeCall = null
            if (state.value !is UpdateState.PermissionRequired && state.value !is UpdateState.ReadyToInstall) {
                apk.delete()
            }
            if (call.isCanceled()) mutableState.value = UpdateState.UpdateAvailable(info)
        }
    }

    fun cancelDownload() {
        val current = state.value as? UpdateState.Downloading ?: return
        if (!current.info.forceUpdate) activeCall?.cancel()
    }

    fun close() {
        activeCall?.cancel()
    }

    private fun installState(info: AppUpdateInfo, autoLaunch: Boolean = false): UpdateState =
        if (context.packageManager.canRequestPackageInstalls()) {
            UpdateState.ReadyToInstall(apk, info, autoLaunch)
        } else {
            UpdateState.PermissionRequired(apk, info)
        }

    fun refreshPermission() {
        val current = state.value as? UpdateState.PermissionRequired ?: return
        mutableState.value = installState(current.info)
    }

    fun openPermissionSettings() {
        val current = state.value as? UpdateState.PermissionRequired ?: return
        val intent = Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${context.packageName}"))
        try {
            context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (_: Exception) {
            mutableState.value = UpdateState.Error("Open Android Settings and allow Scholaris to install unknown apps.", current.info)
        }
    }

    fun install() {
        val current = state.value as? UpdateState.ReadyToInstall ?: return
        if (!current.apkFile.isFile) {
            mutableState.value = UpdateState.Error("The update file expired. Please download it again.", current.info)
            return
        }
        val next = installState(current.info)
        mutableState.value = next
        if (next !is UpdateState.ReadyToInstall) return
        try {
            val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", current.apkFile)
            context.startActivity(Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
            })
        } catch (_: Exception) {
            mutableState.value = UpdateState.Error("Android couldn't open the package installer.", current.info)
        }
    }
}

internal fun AppUpdateInfo.checkInstalledVersion(directory: File): UpdateState {
    if (versionCode > BuildConfig.VERSION_CODE) return UpdateState.UpdateAvailable(this)
    directory.listFiles()?.forEach { file ->
        if (file.isFile && file.extension == "apk") file.delete()
    }
    return UpdateState.UpToDate
}

internal class VerificationException : IOException()

internal suspend fun ResponseBody.saveVerified(
    file: File,
    info: AppUpdateInfo,
    onProgress: (UpdateState.Downloading) -> Unit
) {
    val total = contentLength()
    val digest = MessageDigest.getInstance("SHA-256")
    val buffer = ByteArray(64 * 1024)
    var downloaded = 0L
    var verified = false
    try {
        byteStream().use { input ->
            file.outputStream().use { output ->
                while (true) {
                    currentCoroutineContext().ensureActive()
                    val count = input.read(buffer)
                    if (count < 0) break
                    output.write(buffer, 0, count)
                    digest.update(buffer, 0, count)
                    downloaded += count
                    val fraction = if (total > 0) (downloaded.toFloat() / total).coerceIn(0f, 1f) else 0f
                    onProgress(UpdateState.Downloading(info, fraction, downloaded, total))
                }
            }
        }
        val hash = digest.digest().joinToString("") { "%02x".format(it) }
        if (downloaded == 0L || (total >= 0 && total != downloaded) || !hash.equals(info.sha256, ignoreCase = true)) {
            throw VerificationException()
        }
        verified = true
    } finally {
        if (!verified) file.delete()
    }
}
