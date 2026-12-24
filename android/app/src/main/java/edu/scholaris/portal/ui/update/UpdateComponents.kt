package edu.scholaris.portal.ui.update

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.SystemUpdate
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import edu.scholaris.portal.BuildConfig
import edu.scholaris.portal.data.update.UpdateState
import java.util.Locale

private const val installed = "v${BuildConfig.VERSION_NAME} (Build ${BuildConfig.VERSION_CODE})"

@Composable
fun UpdateBanner(updates: AppUpdateViewModel) {
    LaunchedEffect(updates) { updates.checkOnce() }
    val state by updates.state.collectAsStateWithLifecycle()
    val info = state.info ?: return
    Surface(
        onClick = updates::showUpdate,
        modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp),
        shape = MaterialTheme.shapes.large,
        color = MaterialTheme.colorScheme.primaryContainer
    ) {
        Row(
            modifier = Modifier.padding(start = 16.dp, end = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Icon(Icons.Default.SystemUpdate, contentDescription = null)
            Text("Update Available (v${info.versionName})", Modifier.weight(1f), style = MaterialTheme.typography.titleSmall)
            TextButton(onClick = updates::showUpdate) { Text("Update") }
        }
    }
}

@Composable
fun UpdateSettings(updates: AppUpdateViewModel) {
    Surface(Modifier.fillMaxWidth(), shape = MaterialTheme.shapes.large, tonalElevation = 2.dp) {
        Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("Scholaris $installed", style = MaterialTheme.typography.titleMedium)
            Button(onClick = updates::checkNow, modifier = Modifier.fillMaxWidth()) { Text("Check for Updates") }
        }
    }
}

@Composable
fun UpdateDialog(updates: AppUpdateViewModel) {
    val state by updates.state.collectAsStateWithLifecycle()
    val current = state
    val forced = current.info?.forceUpdate == true
    if (!updates.dialogVisible && !forced) return

    // Launch once, only while in the foreground. Coming back from Settings needs a tap.
    LifecycleResumeEffect(current is UpdateState.PermissionRequired, (current as? UpdateState.ReadyToInstall)?.autoLaunch) {
        if (current is UpdateState.PermissionRequired) updates.refreshPermission()
        if (current is UpdateState.ReadyToInstall && current.autoLaunch) updates.install()
        onPauseOrDispose {}
    }

    AlertDialog(
        onDismissRequest = updates::dismiss,
        icon = { Icon(Icons.Default.SystemUpdate, contentDescription = null) },
        title = {
            Text(when (current) {
                is UpdateState.UpdateAvailable -> if (forced) "Update required" else "Update available"
                is UpdateState.Downloading -> "Downloading update"
                is UpdateState.PermissionRequired -> "Allow installation"
                is UpdateState.ReadyToInstall -> "Ready to install"
                is UpdateState.Error -> "Update unsuccessful"
                else -> "Scholaris updates"
            })
        },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("Installed $installed", style = MaterialTheme.typography.bodySmall)
                when (current) {
                    is UpdateState.UpdateAvailable -> {
                        Text("New version v${current.info.versionName}", style = MaterialTheme.typography.titleMedium)
                        if (forced) Text("Install this update to continue using Scholaris.")
                        if (current.info.changelog.isNotBlank()) Text(current.info.changelog)
                    }
                    is UpdateState.Downloading -> DownloadProgress(current)
                    is UpdateState.PermissionRequired -> Text(
                        "Android needs your permission to install this verified update. Turn on “Allow from this source” for Scholaris, then return here."
                    )
                    is UpdateState.ReadyToInstall -> Text("Scholaris v${current.info.versionName} is verified. Confirm the update in the Android installer.")
                    is UpdateState.Error -> Text(current.message)
                    UpdateState.UpToDate -> Text("You're on the latest version.")
                    else -> {
                        Text("Checking for updates…")
                        LinearProgressIndicator(Modifier.fillMaxWidth())
                    }
                }
            }
        },
        confirmButton = {
            when (current) {
                is UpdateState.UpdateAvailable -> Button(onClick = updates::download) { Text("Update Now") }
                is UpdateState.PermissionRequired -> Button(onClick = updates::openPermissionSettings) { Text("Allow Install Permission") }
                is UpdateState.ReadyToInstall -> Button(onClick = updates::install) { Text("Install Now") }
                is UpdateState.Error -> Button(onClick = {
                    if (current.info == null) updates.checkNow() else updates.download()
                }) { Text("Try Again") }
                UpdateState.UpToDate -> TextButton(onClick = updates::dismiss) { Text("OK") }
                else -> Unit
            }
        },
        dismissButton = {
            if (!forced && current != UpdateState.UpToDate) {
                TextButton(onClick = updates::dismiss) {
                    Text(if (current is UpdateState.Downloading) "Cancel" else "Close")
                }
            }
        }
    )
}

@Composable
private fun DownloadProgress(state: UpdateState.Downloading) {
    fun mb(bytes: Long) = String.format(Locale.getDefault(), "%.1f MB", bytes / 1_000_000.0)
    if (state.totalBytes > 0) {
        LinearProgressIndicator(progress = { state.progress }, modifier = Modifier.fillMaxWidth())
        Text("${(state.progress * 100).toInt()}%  ·  ${mb(state.downloadedBytes)} / ${mb(state.totalBytes)}")
    } else {
        LinearProgressIndicator(Modifier.fillMaxWidth())
        Text("${mb(state.downloadedBytes)} downloaded")
    }
}
