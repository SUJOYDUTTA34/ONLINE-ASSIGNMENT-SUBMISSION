package edu.scholaris.portal.ui.update

import android.app.Application
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import edu.scholaris.portal.data.update.AppUpdateManager
import edu.scholaris.portal.data.update.UpdateState
import kotlinx.coroutines.launch

class AppUpdateViewModel(application: Application) : AndroidViewModel(application) {
    private val manager = AppUpdateManager(application)
    val state = manager.state
    var dialogVisible by mutableStateOf(false)
        private set

    fun checkOnce() {
        val current = state.value
        if (current == UpdateState.Idle || (current is UpdateState.Error && current.info == null)) {
            viewModelScope.launch { manager.check() }
        }
    }

    fun checkNow() {
        dialogVisible = true
        viewModelScope.launch { manager.check() }
    }

    fun showUpdate() {
        dialogVisible = true
    }

    fun dismiss() {
        if (state.value.info?.forceUpdate == true) return
        manager.cancelDownload()
        dialogVisible = false
    }

    fun download() {
        viewModelScope.launch { manager.download() }
    }

    fun refreshPermission() = manager.refreshPermission()
    fun openPermissionSettings() = manager.openPermissionSettings()
    fun install() = manager.install()

    override fun onCleared() = manager.close()
}
