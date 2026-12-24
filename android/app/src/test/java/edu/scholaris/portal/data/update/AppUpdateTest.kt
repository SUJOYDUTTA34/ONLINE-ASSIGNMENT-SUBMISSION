package edu.scholaris.portal.data.update

import com.google.gson.Gson
import edu.scholaris.portal.BuildConfig
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.runBlocking
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.security.MessageDigest

class AppUpdateTest {
    @get:Rule val cache = TemporaryFolder()
    private val bytes = ByteArray(200_000) { it.toByte() }
    private val releases = BuildConfig.UPDATE_METADATA_URL.substringBefore("/latest/")
    private val info = AppUpdateInfo(
        versionCode = 3,
        versionName = "1.0.1",
        apkUrl = "$releases/download/v1.0.1/Scholaris-v1.0.1.apk",
        sha256 = MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02X".format(it) },
        changelog = "Fix \"quoted\" notes\nand newlines",
        forceUpdate = true
    )

    @Test
    fun readsReleaseMetadataAndRejectsUntrustedAssets() {
        val gson = Gson()
        assertEquals(info, AppUpdateInfo.parse(gson.toJson(info)))
        for (invalid in listOf(
            info.copy(sha256 = "invalid"),
            info.copy(apkUrl = "https://example.org/other.apk"),
            info.copy(versionName = "../other"),
            info.copy(versionCode = 0)
        )) {
            assertThrows(IllegalArgumentException::class.java) {
                AppUpdateInfo.parse(gson.toJson(invalid))
            }
        }
    }

    @Test
    fun comparesBuildCodesAndOnlyCleansStaleApks() {
        val apk = cache.newFile("scholaris_update.apk")
        val unrelated = cache.newFile("keep.txt")
        val installed = BuildConfig.VERSION_CODE
        val newer = info.copy(versionCode = installed + 1, versionName = "1.0.1")
        assertEquals(UpdateState.UpdateAvailable(newer), newer.checkInstalledVersion(cache.root))
        assertTrue(apk.exists())
        assertEquals(UpdateState.UpToDate, info.copy(versionCode = installed).checkInstalledVersion(cache.root))
        assertFalse(apk.exists())
        assertTrue(unrelated.exists())
        assertEquals(UpdateState.UpToDate, info.copy(versionCode = installed - 1).checkInstalledVersion(cache.root))
    }

    @Test
    fun streamsVerifiedApkWithProgress() = runBlocking {
        val file = cache.newFile()
        val samples = mutableListOf<UpdateState.Downloading>()
        bytes.toResponseBody().saveVerified(file, info) { samples.add(it) }
        assertTrue(file.readBytes().contentEquals(bytes))
        assertTrue(samples.size > 1)
        assertTrue(samples.all { it.progress in 0f..1f && it.totalBytes == bytes.size.toLong() })
        assertTrue(samples.zipWithNext().all { (a, b) -> a.downloadedBytes < b.downloadedBytes })
        assertEquals(1f, samples.last().progress)
        assertEquals(bytes.size.toLong(), samples.last().downloadedBytes)
    }

    @Test
    fun deletesCorruptDownload() {
        val file = cache.newFile()
        assertThrows(VerificationException::class.java) {
            runBlocking { bytes.toResponseBody().saveVerified(file, info.copy(sha256 = "0".repeat(64))) {} }
        }
        assertFalse(file.exists())
    }

    @Test
    fun deletesPartialDownloadOnCancellation() {
        val file = cache.newFile()
        assertThrows(CancellationException::class.java) {
            runBlocking { bytes.toResponseBody().saveVerified(file, info) { throw CancellationException() } }
        }
        assertFalse(file.exists())
    }
}
