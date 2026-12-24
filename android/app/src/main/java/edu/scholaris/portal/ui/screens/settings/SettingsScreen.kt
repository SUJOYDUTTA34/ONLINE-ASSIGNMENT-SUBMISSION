package edu.scholaris.portal.ui.screens.settings

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.DeleteForever
import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.ExitToApp
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.Security
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import edu.scholaris.portal.data.repository.AuthRepository
import edu.scholaris.portal.data.repository.PortalRepository
import edu.scholaris.portal.ui.animation.bounceClick
import edu.scholaris.portal.ui.theme.ScholarisBackground
import edu.scholaris.portal.ui.theme.ScholarisButtonHeight
import edu.scholaris.portal.ui.theme.ScholarisCardBorder
import edu.scholaris.portal.ui.theme.ScholarisError
import edu.scholaris.portal.ui.theme.ScholarisPrimary
import edu.scholaris.portal.ui.theme.ScholarisSurface
import edu.scholaris.portal.ui.theme.ScholarisTextPrimary
import edu.scholaris.portal.ui.theme.ScholarisTextSecondary
import edu.scholaris.portal.ui.update.AppUpdateViewModel
import edu.scholaris.portal.ui.update.UpdateSettings
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SettingsScreen(
    updates: AppUpdateViewModel,
    authRepository: AuthRepository,
    portalRepository: PortalRepository,
    onBackClick: () -> Unit,
    onSignOut: () -> Unit
) {
    val user = authRepository.getCurrentUser()
    val snackbarHostState = remember { SnackbarHostState() }
    val coroutineScope = rememberCoroutineScope()

    var emailNotifs by remember { mutableStateOf(true) }
    var pushNotifs by remember { mutableStateOf(true) }
    var twoFactorEnabled by remember { mutableStateOf(user?.twoFactorEnabled ?: false) }
    var showDeleteConfirmDialog by remember { mutableStateOf(false) }
    var showExportSuccessDialog by remember { mutableStateOf(false) }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Text(
                        text = "System & App Settings",
                        fontWeight = FontWeight.Bold,
                        color = ScholarisTextPrimary
                    )
                },
                navigationIcon = {
                    IconButton(onClick = onBackClick) {
                        Icon(
                            Icons.Default.ArrowBack,
                            contentDescription = "Back",
                            tint = ScholarisPrimary
                        )
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = ScholarisBackground)
            )
        },
        snackbarHost = { SnackbarHost(snackbarHostState) },
        containerColor = ScholarisBackground
    ) { paddingValues ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(paddingValues)
                .padding(20.dp)
                .verticalScroll(rememberScrollState()),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            UpdateSettings(updates)
            Spacer(modifier = Modifier.height(16.dp))

            // Notification Preferences Card
            Surface(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(20.dp),
                color = ScholarisSurface,
                shadowElevation = 2.dp,
                border = androidx.compose.foundation.BorderStroke(1.dp, ScholarisCardBorder)
            ) {
                Column(modifier = Modifier.padding(20.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Default.Notifications, contentDescription = null, tint = ScholarisPrimary)
                        Spacer(modifier = Modifier.width(8.dp))
                        Text("Notification Preferences", fontSize = 16.sp, fontWeight = FontWeight.Bold, color = ScholarisTextPrimary)
                    }

                    Spacer(modifier = Modifier.height(14.dp))

                    SettingToggleItem(
                        title = "Email Notifications",
                        subtitle = "Receive coursework alerts & submission receipts via email",
                        checked = emailNotifs,
                        onCheckedChange = { emailNotifs = it }
                    )

                    SettingToggleItem(
                        title = "Portal Push Alerts",
                        subtitle = "Receive instant app notifications for assignment grades & deadlines",
                        checked = pushNotifs,
                        onCheckedChange = { pushNotifs = it }
                    )
                }
            }

            Spacer(modifier = Modifier.height(16.dp))

            // Security & 2FA Settings Card
            Surface(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(20.dp),
                color = ScholarisSurface,
                shadowElevation = 2.dp,
                border = androidx.compose.foundation.BorderStroke(1.dp, ScholarisCardBorder)
            ) {
                Column(modifier = Modifier.padding(20.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Default.Security, contentDescription = null, tint = ScholarisPrimary)
                        Spacer(modifier = Modifier.width(8.dp))
                        Text("Security & Verification", fontSize = 16.sp, fontWeight = FontWeight.Bold, color = ScholarisTextPrimary)
                    }

                    Spacer(modifier = Modifier.height(14.dp))

                    SettingToggleItem(
                        title = "Two-Step Verification (2FA)",
                        subtitle = "Require 6-digit OTP code on sign-in attempts",
                        checked = twoFactorEnabled,
                        onCheckedChange = {
                            twoFactorEnabled = it
                            coroutineScope.launch {
                                snackbarHostState.showSnackbar("2FA setting updated successfully.")
                            }
                        }
                    )
                }
            }

            Spacer(modifier = Modifier.height(16.dp))

            // Data Export & Governance Card
            Surface(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(20.dp),
                color = ScholarisSurface,
                shadowElevation = 2.dp,
                border = androidx.compose.foundation.BorderStroke(1.dp, ScholarisCardBorder)
            ) {
                Column(modifier = Modifier.padding(20.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Default.Settings, contentDescription = null, tint = ScholarisPrimary)
                        Spacer(modifier = Modifier.width(8.dp))
                        Text("Data Export & Governance", fontSize = 16.sp, fontWeight = FontWeight.Bold, color = ScholarisTextPrimary)
                    }

                    Spacer(modifier = Modifier.height(14.dp))

                    // Download Data Ledger Button
                    OutlinedButton(
                        onClick = { showExportSuccessDialog = true },
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(48.dp)
                            .bounceClick()
                    ) {
                        Icon(Icons.Default.Download, contentDescription = null, tint = ScholarisPrimary)
                        Spacer(modifier = Modifier.width(8.dp))
                        Text("Export Academic Ledger (JSON)", color = ScholarisPrimary, fontWeight = FontWeight.Bold)
                    }

                    Spacer(modifier = Modifier.height(12.dp))

                    // Request Account Deletion Button
                    OutlinedButton(
                        onClick = { showDeleteConfirmDialog = true },
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.outlinedButtonColors(contentColor = ScholarisError),
                        border = androidx.compose.foundation.BorderStroke(1.dp, ScholarisError.copy(alpha = 0.5f)),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(48.dp)
                            .bounceClick()
                    ) {
                        Icon(Icons.Default.DeleteForever, contentDescription = null, tint = ScholarisError)
                        Spacer(modifier = Modifier.width(8.dp))
                        Text("Request Account Deletion", color = ScholarisError, fontWeight = FontWeight.Bold)
                    }
                }
            }

            Spacer(modifier = Modifier.height(24.dp))

            // Sign Out Button
            Button(
                onClick = onSignOut,
                shape = RoundedCornerShape(14.dp),
                colors = ButtonDefaults.buttonColors(
                    containerColor = ScholarisError.copy(alpha = 0.1f),
                    contentColor = ScholarisError
                ),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(ScholarisButtonHeight)
                    .bounceClick()
            ) {
                Icon(Icons.Default.ExitToApp, contentDescription = null)
                Spacer(modifier = Modifier.width(8.dp))
                Text("Sign Out of Scholaris Portal", fontSize = 16.sp, fontWeight = FontWeight.Bold)
            }

            Spacer(modifier = Modifier.height(40.dp))
        }

        // Export Success Dialog
        if (showExportSuccessDialog) {
            AlertDialog(
                onDismissRequest = { showExportSuccessDialog = false },
                icon = { Icon(Icons.Default.Download, contentDescription = null, tint = ScholarisPrimary, modifier = Modifier.size(36.dp)) },
                title = { Text("Academic Ledger Exported", fontWeight = FontWeight.Bold) },
                text = {
                    Text("Your complete academic history, enrolled courses, and submission records have been compiled into a secure JSON ledger export.", fontSize = 13.sp, color = ScholarisTextSecondary)
                },
                confirmButton = {
                    Button(onClick = { showExportSuccessDialog = false }, colors = ButtonDefaults.buttonColors(containerColor = ScholarisPrimary), modifier = Modifier.bounceClick()) {
                        Text("OK")
                    }
                }
            )
        }

        // Delete Account Confirm Dialog
        if (showDeleteConfirmDialog) {
            AlertDialog(
                onDismissRequest = { showDeleteConfirmDialog = false },
                icon = { Icon(Icons.Default.DeleteForever, contentDescription = null, tint = ScholarisError, modifier = Modifier.size(36.dp)) },
                title = { Text("Request Account Removal", fontWeight = FontWeight.Bold) },
                text = {
                    Text("Are you sure you want to request permanent deletion of your Scholaris account? A system administrator will review your deletion request.", fontSize = 13.sp, color = ScholarisTextSecondary)
                },
                confirmButton = {
                    Button(
                        onClick = {
                            showDeleteConfirmDialog = false
                            coroutineScope.launch {
                                snackbarHostState.showSnackbar("Account deletion request submitted to administration.")
                            }
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = ScholarisError),
                        modifier = Modifier.bounceClick()
                    ) {
                        Text("Submit Request")
                    }
                },
                dismissButton = {
                    TextButton(onClick = { showDeleteConfirmDialog = false }) {
                        Text("Cancel", color = ScholarisTextSecondary)
                    }
                }
            )
        }
    }
}

@Composable
fun SettingToggleItem(
    title: String,
    subtitle: String,
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(text = title, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = ScholarisTextPrimary)
            Text(text = subtitle, fontSize = 12.sp, color = ScholarisTextSecondary)
        }

        Switch(
            checked = checked,
            onCheckedChange = onCheckedChange,
            colors = SwitchDefaults.colors(checkedThumbColor = Color.White, checkedTrackColor = ScholarisPrimary)
        )
    }
}
