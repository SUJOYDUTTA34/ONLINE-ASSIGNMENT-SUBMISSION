package edu.scholaris.portal.data.update

import com.google.gson.Gson
import edu.scholaris.portal.BuildConfig
import java.io.File

data class AppUpdateInfo(
    val versionCode: Int,
    val versionName: String,
    val apkUrl: String,
    val sha256: String,
    val changelog: String = "",
    val forceUpdate: Boolean = false
) {
    companion object {
        internal fun parse(json: String): AppUpdateInfo {
            val info = Gson().fromJson(json, AppUpdateInfo::class.java)
            require(info.versionCode > 0 && info.versionName.matches(Regex("""\d+\.\d+\.\d+""")))
            require(info.sha256.matches(Regex("[0-9a-fA-F]{64}")))
            val releases = BuildConfig.UPDATE_METADATA_URL.substringBefore("/latest/")
            val tag = "v${info.versionName}"
            require(info.apkUrl == "$releases/download/$tag/Scholaris-$tag.apk")
            return info.copy(changelog = info.changelog.orEmpty())
        }
    }
}

sealed class UpdateState(open val info: AppUpdateInfo? = null) {
    data object Idle : UpdateState()
    data object Checking : UpdateState()
    data object UpToDate : UpdateState()
    data class UpdateAvailable(override val info: AppUpdateInfo) : UpdateState(info)
    data class Downloading(
        override val info: AppUpdateInfo,
        val progress: Float,
        val downloadedBytes: Long,
        val totalBytes: Long
    ) : UpdateState(info)
    data class PermissionRequired(val apkFile: File, override val info: AppUpdateInfo) : UpdateState(info)
    data class ReadyToInstall(
        val apkFile: File,
        override val info: AppUpdateInfo,
        val autoLaunch: Boolean = false
    ) : UpdateState(info)
    data class Error(val message: String, override val info: AppUpdateInfo? = null) : UpdateState(info)
}
