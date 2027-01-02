package edu.scholaris.portal.ui.screens.settings

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.DeleteForever
import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.Key
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Security
import androidx.compose.material.icons.filled.Send
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.google.gson.GsonBuilder
import edu.scholaris.portal.data.api.AccountDeletionRequestDto
import edu.scholaris.portal.data.api.CreateDeletionRequestBody
import edu.scholaris.portal.data.api.LoginSessionDto
import edu.scholaris.portal.data.repository.AuthRepository
import edu.scholaris.portal.data.repository.PortalRepository
import edu.scholaris.portal.ui.animation.ScholarisAnimatedOutlinedButton
import edu.scholaris.portal.ui.animation.ScholarisShinyButton
import edu.scholaris.portal.ui.animation.StaggeredEntrance
import edu.scholaris.portal.ui.components.PasswordStrengthMeter
import edu.scholaris.portal.ui.screens.auth.authFieldColors
import edu.scholaris.portal.ui.theme.ScholarisError
import edu.scholaris.portal.ui.theme.ScholarisPrimary
import edu.scholaris.portal.ui.theme.scholarisSuccessBadgeColors
import edu.scholaris.portal.ui.update.AppUpdateViewModel
import edu.scholaris.portal.ui.update.UpdateSettings
import edu.scholaris.portal.util.NativePortalHelpers
import kotlinx.coroutines.launch

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SettingsScreen(
    updates: AppUpdateViewModel,
    authRepository: AuthRepository,
    portalRepository: PortalRepository,
    onBackClick: () -> Unit,
    onSignOut: () -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var user by remember { mutableStateOf(authRepository.getCurrentUser()) }

    var twoFactorEnabled by remember { mutableStateOf(user?.twoFactorEnabled == true) }
    var twoFactorMethod by remember { mutableStateOf(user?.twoFactorMethod?.ifBlank { "email" } ?: "email") }

    // Telegram Pairing State
    var telegramCode by remember { mutableStateOf<String?>(null) }
    var telegramBotUrl by remember { mutableStateOf<String?>(null) }
    var telegramUsernameInput by remember { mutableStateOf(user?.telegramUsername.orEmpty()) }
    var telegramOtpInput by remember { mutableStateOf("") }

    // Password Change State
    var currentPassword by remember { mutableStateOf("") }
    var newPassword by remember { mutableStateOf("") }
    var confirmPassword by remember { mutableStateOf("") }

    // Deletion & Sessions
    var deletionRequests by remember { mutableStateOf<List<AccountDeletionRequestDto>>(emptyList()) }
    var deletionReason by remember { mutableStateOf("") }
    var showConfirmDeleteDialog by remember { mutableStateOf(false) }
    var loginSessions by remember { mutableStateOf<List<LoginSessionDto>>(emptyList()) }

    var busy by remember { mutableStateOf(false) }
    var statusBanner by remember { mutableStateOf<String?>(null) }
    var errorBanner by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(Unit) {
        portalRepository.getAccountDeletionRequests().onSuccess { deletionRequests = it }
        portalRepository.getLoginSessions().onSuccess { loginSessions = it }
    }

    if (showConfirmDeleteDialog && user != null) {
        AlertDialog(
            onDismissRequest = { showConfirmDeleteDialog = false },
            title = { Text("Confirm Permanent Account Deletion", color = ScholarisError, fontWeight = FontWeight.Bold) },
            text = { Text("Your request has been approved by Admin. Completing this will permanently deactivate and remove your portal access.") },
            confirmButton = {
                ScholarisShinyButton(
                    text = "Delete Permanently",
                    containerColors = listOf(ScholarisError, Color(0xFF991B1B)),
                    onClick = {
                        scope.launch {
                            busy = true
                            portalRepository.completeAccountDeletion(user!!.id).onSuccess {
                                showConfirmDeleteDialog = false
                                onSignOut()
                            }.onFailure { errorBanner = it.message }
                            busy = false
                        }
                    }
                )
            },
            dismissButton = { TextButton(onClick = { showConfirmDeleteDialog = false }) { Text("Cancel") } },
            containerColor = MaterialTheme.colorScheme.surface
        )
    }

    Scaffold(
        topBar = {
            Surface(color = MaterialTheme.colorScheme.surface, shadowElevation = 3.dp) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .statusBarsPadding()
                        .padding(horizontal = 8.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    IconButton(onClick = onBackClick) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back", tint = MaterialTheme.colorScheme.primary)
                    }
                    Text("Security & Settings", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.ExtraBold, color = MaterialTheme.colorScheme.onSurface)
                }
            }
        },
        containerColor = MaterialTheme.colorScheme.background
    ) { paddingValues ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(paddingValues)
                .navigationBarsPadding()
                .imePadding()
                .verticalScroll(rememberScrollState())
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            val (succBg, succFg) = scholarisSuccessBadgeColors()
            UpdateSettings(updates)
            if (!statusBanner.isNullOrBlank()) {
                Surface(shape = RoundedCornerShape(12.dp), color = succBg, modifier = Modifier.fillMaxWidth()) {
                    Row(modifier = Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Default.CheckCircle, contentDescription = null, tint = succFg, modifier = Modifier.size(18.dp))
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(statusBanner.orEmpty(), fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = succFg)
                    }
                }
            }
            if (!errorBanner.isNullOrBlank()) {
                Surface(shape = RoundedCornerShape(12.dp), color = MaterialTheme.colorScheme.errorContainer, modifier = Modifier.fillMaxWidth()) {
                    Text(errorBanner.orEmpty(), fontSize = 12.sp, color = MaterialTheme.colorScheme.onErrorContainer, modifier = Modifier.padding(12.dp))
                }
            }

            // 1. Two-Factor Authentication
            StaggeredEntrance(index = 0) {
                Card(
                    shape = RoundedCornerShape(20.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Icon(Icons.Default.Security, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                                Spacer(modifier = Modifier.width(8.dp))
                                Text("Two-Factor Authentication", fontWeight = FontWeight.Bold, fontSize = 15.sp, color = MaterialTheme.colorScheme.onSurface)
                            }
                            Switch(
                                checked = twoFactorEnabled,
                                onCheckedChange = { nextEnabled ->
                                    val uid = user?.id ?: return@Switch
                                    scope.launch {
                                        busy = true; errorBanner = null; statusBanner = null
                                        portalRepository.toggleTwoFactor(uid, nextEnabled, twoFactorMethod).onSuccess { res ->
                                            twoFactorEnabled = res.twoFactorEnabled
                                            twoFactorMethod = res.twoFactorMethod
                                            user = user?.copy(twoFactorEnabled = res.twoFactorEnabled, twoFactorMethod = res.twoFactorMethod)
                                            user?.let { authRepository.updateStoredUser(it) }
                                            statusBanner = if (res.twoFactorEnabled) "Two-Factor Protection Enabled" else "Two-Factor Disabled"
                                        }.onFailure { errorBanner = it.message }
                                        busy = false
                                    }
                                },
                                colors = SwitchDefaults.colors(checkedTrackColor = ScholarisPrimary)
                            )
                        }

                        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            listOf("email" to "Email OTP", "telegram" to "Telegram Bot", "both" to "Email + Telegram").forEach { (m, label) ->
                                FilterChip(
                                    selected = twoFactorMethod == m,
                                    onClick = {
                                        twoFactorMethod = m
                                        val uid = user?.id ?: return@FilterChip
                                        if (twoFactorEnabled) {
                                            scope.launch {
                                                portalRepository.toggleTwoFactor(uid, true, m).onSuccess { res ->
                                                    twoFactorMethod = res.twoFactorMethod
                                                    user = user?.copy(twoFactorMethod = res.twoFactorMethod)
                                                    user?.let { authRepository.updateStoredUser(it) }
                                                    statusBanner = "2FA method updated to $m"
                                                }.onFailure { errorBanner = it.message }
                                            }
                                        }
                                    },
                                    label = { Text(label, fontSize = 12.sp) },
                                    colors = FilterChipDefaults.filterChipColors(selectedContainerColor = ScholarisPrimary, selectedLabelColor = Color.White)
                                )
                            }
                        }
                    }
                }
            }

            // 2. Telegram Pairing
            StaggeredEntrance(index = 1) {
                Card(
                    shape = RoundedCornerShape(20.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Default.Send, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                            Spacer(modifier = Modifier.width(8.dp))
                            Text("Telegram Alert & OTP Link", fontWeight = FontWeight.Bold, fontSize = 15.sp, color = MaterialTheme.colorScheme.onSurface)
                        }
                        if (user?.telegramConnected == true || !user?.telegramChatId.isNullOrBlank()) {
                            Text("Connected: @${user?.telegramUsername ?: "ScholarisTelegramUser"}", fontSize = 13.sp, color = succFg, fontWeight = FontWeight.SemiBold)
                            ScholarisAnimatedOutlinedButton(
                                text = "Disconnect Telegram",
                                contentColor = MaterialTheme.colorScheme.error,
                                borderColor = MaterialTheme.colorScheme.error.copy(alpha = 0.45f),
                                onClick = {
                                    val uid = user?.id ?: return@ScholarisAnimatedOutlinedButton
                                    scope.launch {
                                        portalRepository.disconnectTelegram(uid).onSuccess {
                                            user = user?.copy(telegramConnected = false, telegramChatId = null, telegramUsername = null)
                                            user?.let { authRepository.updateStoredUser(it) }
                                            statusBanner = "Telegram disconnected."
                                        }.onFailure { errorBanner = it.message }
                                    }
                                }
                            )
                        } else {
                            ScholarisAnimatedOutlinedButton(
                                text = "Generate Pairing Code",
                                onClick = {
                                    val uid = user?.id ?: return@ScholarisAnimatedOutlinedButton
                                    scope.launch {
                                        portalRepository.startTelegramConnect(uid).onSuccess { res ->
                                            telegramCode = res.verificationCode
                                            telegramBotUrl = res.botUrl
                                            statusBanner = "Send code ${res.verificationCode} to Telegram bot and verify."
                                        }.onFailure { errorBanner = it.message }
                                    }
                                }
                            )
                            telegramCode?.let { code ->
                                Surface(shape = RoundedCornerShape(10.dp), color = MaterialTheme.colorScheme.surfaceVariant, border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)) {
                                    Column(modifier = Modifier.padding(12.dp)) {
                                        Text("Verification Command: /verify $code", fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                                        telegramBotUrl?.let { url ->
                                            TextButton(onClick = { NativePortalHelpers.openExternalUrl(context, url) }) {
                                                Text("Open Telegram Bot")
                                                Spacer(modifier = Modifier.width(4.dp))
                                                Icon(Icons.AutoMirrored.Filled.ArrowForward, contentDescription = null, modifier = Modifier.size(16.dp))
                                            }
                                        }
                                    }
                                }
                            }
                            OutlinedTextField(
                                value = telegramUsernameInput,
                                onValueChange = { telegramUsernameInput = it },
                                label = { Text("Telegram @username (Optional)") },
                                colors = authFieldColors(),
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )
                            OutlinedTextField(
                                value = telegramOtpInput,
                                onValueChange = { telegramOtpInput = it },
                                label = { Text("Verification Code (if prompted)") },
                                colors = authFieldColors(),
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )
                            ScholarisAnimatedOutlinedButton(
                                text = "Complete Telegram Pairing",
                                onClick = {
                                    val uid = user?.id ?: return@ScholarisAnimatedOutlinedButton
                                    scope.launch {
                                        portalRepository.verifyTelegramConnect(uid, telegramUsernameInput.ifBlank { null }, telegramOtpInput.ifBlank { telegramCode }).onSuccess { res ->
                                            user = user?.copy(telegramConnected = res.telegramConnected, telegramUsername = res.telegramUsername, telegramChatId = res.telegramChatId)
                                            user?.let { authRepository.updateStoredUser(it) }
                                            statusBanner = "Telegram verified cleanly!"
                                        }.onFailure { errorBanner = it.message }
                                    }
                                }
                            )
                        }
                    }
                }
            }

            // 3. Password Update
            StaggeredEntrance(index = 2) {
                Card(
                    shape = RoundedCornerShape(20.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Default.Key, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                            Spacer(modifier = Modifier.width(8.dp))
                            Text("Change Account Password", fontWeight = FontWeight.Bold, fontSize = 15.sp, color = MaterialTheme.colorScheme.onSurface)
                        }
                        OutlinedTextField(
                            value = currentPassword,
                            onValueChange = { currentPassword = it },
                            label = { Text("Current Password") },
                            leadingIcon = { Icon(Icons.Default.Lock, contentDescription = null, tint = MaterialTheme.colorScheme.primary) },
                            visualTransformation = PasswordVisualTransformation(),
                            singleLine = true,
                            colors = authFieldColors(),
                            modifier = Modifier.fillMaxWidth()
                        )
                        OutlinedTextField(
                            value = newPassword,
                            onValueChange = { newPassword = it },
                            label = { Text("New Password (min 8 chars)") },
                            visualTransformation = PasswordVisualTransformation(),
                            singleLine = true,
                            colors = authFieldColors(),
                            modifier = Modifier.fillMaxWidth()
                        )
                        PasswordStrengthMeter(password = newPassword)
                        OutlinedTextField(
                            value = confirmPassword,
                            onValueChange = { confirmPassword = it },
                            label = { Text("Confirm New Password") },
                            visualTransformation = PasswordVisualTransformation(),
                            singleLine = true,
                            colors = authFieldColors(),
                            modifier = Modifier.fillMaxWidth()
                        )
                        ScholarisShinyButton(
                            text = "Update Password",
                            isLoading = busy,
                            enabled = currentPassword.isNotBlank() && newPassword.length >= 8 && newPassword == confirmPassword,
                            onClick = {
                                val uid = user?.id ?: return@ScholarisShinyButton
                                scope.launch {
                                    busy = true; errorBanner = null; statusBanner = null
                                    portalRepository.changePassword(uid, currentPassword, newPassword).onSuccess {
                                        currentPassword = ""; newPassword = ""; confirmPassword = ""
                                        statusBanner = "Password updated cleanly!"
                                    }.onFailure { errorBanner = it.message }
                                    busy = false
                                }
                            }
                        )
                    }
                }
            }

            // 4. Data Export & Active Sessions
            StaggeredEntrance(index = 3) {
                Card(
                    shape = RoundedCornerShape(20.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text("Academic Data & Active Sessions", fontWeight = FontWeight.Bold, fontSize = 15.sp, color = MaterialTheme.colorScheme.onSurface)
                        ScholarisAnimatedOutlinedButton(
                            text = "Export My Portal Data (JSON)",
                            onClick = {
                                val bundle = mapOf(
                                    "exportedAt" to PortalRepository.isoNowUtc(),
                                    "user" to user,
                                    "portal" to portalRepository.getCachedData()
                                )
                                val json = GsonBuilder().setPrettyPrinting().create().toJson(bundle)
                                NativePortalHelpers.shareTextOrJsonFile(context, "scholaris_export_${user?.id ?: "user"}.json", json)
                                statusBanner = "Export prepared for sharing/saving."
                            },
                            modifier = Modifier.fillMaxWidth(),
                            leadingIcon = { Icon(Icons.Default.Download, contentDescription = null, modifier = Modifier.size(16.dp), tint = MaterialTheme.colorScheme.primary) }
                        )
                        loginSessions.take(4).forEach { s ->
                            Surface(shape = RoundedCornerShape(10.dp), color = MaterialTheme.colorScheme.surfaceVariant, modifier = Modifier.fillMaxWidth()) {
                                Text(
                                    text = "${s.deviceInfo ?: "Session"} • ${s.location ?: "Unknown"} (${s.loginAt?.take(10) ?: ""})",
                                    fontSize = 11.sp,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    modifier = Modifier.padding(10.dp)
                                )
                            }
                        }
                    }
                }
            }

            // 5. Account Deletion Request (Non-Admin)
            if (user != null && user?.role != "admin") {
                StaggeredEntrance(index = 4) {
                    val existingReq = deletionRequests.firstOrNull { it.status == "pending" || it.status == "approved" }
                    Card(
                        shape = RoundedCornerShape(20.dp),
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.errorContainer.copy(alpha = 0.45f)),
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.error.copy(alpha = 0.35f)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Icon(Icons.Default.DeleteForever, contentDescription = null, tint = MaterialTheme.colorScheme.error)
                                Spacer(modifier = Modifier.width(8.dp))
                                Text("Account Deletion Request", fontWeight = FontWeight.Bold, fontSize = 15.sp, color = MaterialTheme.colorScheme.error)
                            }
                            when {
                                existingReq?.status == "approved" -> {
                                    Text("Your account deletion request has been approved by Admin.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurface)
                                    ScholarisShinyButton(
                                        text = "Confirm Permanent Deletion",
                                        containerColors = listOf(ScholarisError, Color(0xFF991B1B)),
                                        onClick = { showConfirmDeleteDialog = true }
                                    )
                                }
                                existingReq?.status == "pending" -> {
                                    Text("Your deletion request is currently pending Administrator review (Submitted ${existingReq.requestedAt.take(10)}).", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                                else -> {
                                    OutlinedTextField(
                                        value = deletionReason,
                                        onValueChange = { deletionReason = it },
                                        label = { Text("Reason for account deletion") },
                                        colors = authFieldColors(),
                                        modifier = Modifier.fillMaxWidth()
                                    )
                                    ScholarisAnimatedOutlinedButton(
                                        text = "Submit Deletion Request",
                                        contentColor = MaterialTheme.colorScheme.error,
                                        borderColor = MaterialTheme.colorScheme.error.copy(alpha = 0.45f),
                                        onClick = {
                                            val u = user ?: return@ScholarisAnimatedOutlinedButton
                                            scope.launch {
                                                portalRepository.requestAccountDeletion(
                                                    CreateDeletionRequestBody(
                                                        userId = u.id,
                                                        userName = u.name,
                                                        userEmail = u.email,
                                                        userRole = u.role,
                                                        studentIdNumber = u.studentIdNumber ?: u.employeeIdNumber,
                                                        reason = deletionReason.ifBlank { "Requested from mobile app" }
                                                    )
                                                ).onSuccess {
                                                    statusBanner = "Deletion request submitted to Administrator."
                                                    portalRepository.getAccountDeletionRequests().onSuccess { deletionRequests = it }
                                                }.onFailure { errorBanner = it.message }
                                            }
                                        }
                                    )
                                }
                            }
                        }
                    }
                }
            }
            Spacer(modifier = Modifier.height(20.dp))
        }
    }
}
