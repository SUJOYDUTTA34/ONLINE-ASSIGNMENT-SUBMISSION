package edu.scholaris.portal.ui.screens.profile

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.sizeIn
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ExitToApp
import androidx.compose.material.icons.filled.Badge
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.CameraAlt
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.Email
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Phone
import androidx.compose.material.icons.filled.School
import androidx.compose.material.icons.filled.Security
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import edu.scholaris.portal.data.api.UserDto
import edu.scholaris.portal.ui.animation.ScholarisAnimatedOutlinedButton
import edu.scholaris.portal.ui.animation.ScholarisCtaButton
import edu.scholaris.portal.ui.animation.ScholarisShinyButton
import edu.scholaris.portal.ui.animation.StaggeredEntrance
import edu.scholaris.portal.ui.components.ScholarisAvatar
import edu.scholaris.portal.ui.components.ScholarisDatePickerDialog
import edu.scholaris.portal.ui.screens.auth.authFieldColors
import edu.scholaris.portal.ui.screens.dashboard.DashboardViewModel
import edu.scholaris.portal.ui.theme.ScholarisAccent
import edu.scholaris.portal.ui.theme.ScholarisCardBorder
import edu.scholaris.portal.ui.theme.ScholarisError
import edu.scholaris.portal.ui.theme.ScholarisMinTouchTarget
import edu.scholaris.portal.ui.theme.ScholarisPrimary
import edu.scholaris.portal.ui.theme.ScholarisSpace16
import edu.scholaris.portal.ui.theme.ScholarisSpace24
import edu.scholaris.portal.ui.theme.ScholarisSpace8
import edu.scholaris.portal.ui.theme.ScholarisSuccess
import edu.scholaris.portal.ui.theme.ScholarisSuccessDark
import edu.scholaris.portal.ui.theme.ScholarisSurface
import edu.scholaris.portal.ui.theme.ScholarisSurfaceVariant
import edu.scholaris.portal.ui.theme.ScholarisTextPrimary
import edu.scholaris.portal.ui.theme.ScholarisTextSecondary
import edu.scholaris.portal.util.NativePortalHelpers

@Composable
fun ProfileScreen(
    user: UserDto?,
    viewModel: DashboardViewModel? = null,
    onOpenSettings: () -> Unit = {},
    onSignOut: () -> Unit
) {
    val context = LocalContext.current
    var isEditing by remember { mutableStateOf(false) }
    var showDobPicker by remember { mutableStateOf(false) }

    var nameDraft by remember(user) { mutableStateOf(user?.name.orEmpty()) }
    var phoneDraft by remember(user) { mutableStateOf(user?.phone.orEmpty()) }
    var altEmailDraft by remember(user) { mutableStateOf(user?.alternateEmail.orEmpty()) }
    var dobDraft by remember(user) { mutableStateOf(user?.dob.orEmpty()) }
    var semesterDraft by remember(user) { mutableStateOf((user?.semester ?: 1).toString()) }
    var designationDraft by remember(user) { mutableStateOf(user?.designation.orEmpty()) }
    var bioDraft by remember(user) { mutableStateOf(user?.bio.orEmpty()) }

    val avatarPicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.GetContent()
    ) { uri ->
        if (uri != null && user != null && viewModel != null) {
            val encoded = NativePortalHelpers.encodeImageUriToDataUri(context, uri)
            if (encoded != null) {
                viewModel.saveOwnProfile(
                    name = nameDraft.ifBlank { user.name },
                    phone = phoneDraft,
                    alternateEmail = altEmailDraft,
                    dob = dobDraft,
                    semester = semesterDraft.toIntOrNull(),
                    designation = designationDraft,
                    bio = bioDraft,
                    avatarDataUri = encoded
                )
            }
        }
    }

    if (showDobPicker) {
        ScholarisDatePickerDialog(
            onDateSelected = { dobDraft = it },
            onDismiss = { showDobPicker = false }
        )
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .imePadding()
            .verticalScroll(rememberScrollState())
            .padding(ScholarisSpace16),
        verticalArrangement = Arrangement.spacedBy(ScholarisSpace16)
    ) {
        StaggeredEntrance(index = 0) {
            Card(
                shape = RoundedCornerShape(ScholarisSpace24),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                elevation = CardDefaults.cardElevation(defaultElevation = 3.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(ScholarisSpace24), horizontalAlignment = Alignment.CenterHorizontally) {
                    Box(contentAlignment = Alignment.BottomEnd) {
                        ScholarisAvatar(
                            name = user?.name,
                            avatarUrlOrBase64 = user?.avatarUrl,
                            size = 92.dp
                        )
                        if (viewModel != null) {
                            IconButton(
                                onClick = { avatarPicker.launch("image/*") },
                                modifier = Modifier.sizeIn(minWidth = ScholarisMinTouchTarget, minHeight = ScholarisMinTouchTarget)
                            ) {
                                Surface(
                                    shape = RoundedCornerShape(50),
                                    color = MaterialTheme.colorScheme.primary,
                                    shadowElevation = 4.dp,
                                    modifier = Modifier.size(32.dp)
                                ) {
                                    Box(contentAlignment = Alignment.Center) {
                                        Icon(Icons.Default.CameraAlt, contentDescription = "Change Photo", tint = Color.White, modifier = Modifier.size(16.dp))
                                    }
                                }
                            }
                        }
                    }

                    Spacer(modifier = Modifier.height(12.dp))
                    Text(
                        text = user?.name ?: "Scholaris Member",
                        fontSize = 21.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = ScholarisTextPrimary,
                        textAlign = TextAlign.Center
                    )
                    Text(
                        text = user?.email ?: "",
                        fontSize = 13.sp,
                        color = ScholarisTextSecondary,
                        textAlign = TextAlign.Center
                    )

                    Spacer(modifier = Modifier.height(10.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Surface(shape = RoundedCornerShape(10.dp), color = ScholarisSurfaceVariant) {
                            Text(
                                text = (user?.role ?: "student").uppercase(),
                                color = ScholarisPrimary,
                                fontWeight = FontWeight.Bold,
                                fontSize = 11.sp,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                            )
                        }
                        if (user?.twoFactorEnabled == true) {
                            Surface(shape = RoundedCornerShape(10.dp), color = ScholarisSuccess) {
                                Text(
                                    text = "2FA ACTIVE",
                                    color = ScholarisSuccessDark,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 11.sp,
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                                )
                            }
                        }
                    }

                    Spacer(modifier = Modifier.height(14.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                        ScholarisAnimatedOutlinedButton(
                            text = if (isEditing) "Cancel Edit" else "Edit Profile",
                            onClick = { isEditing = !isEditing },
                            modifier = Modifier.weight(1f),
                            leadingIcon = { Icon(Icons.Default.Edit, contentDescription = null, modifier = Modifier.size(16.dp), tint = ScholarisPrimary) }
                        )
                        ScholarisAnimatedOutlinedButton(
                            text = "Settings & 2FA",
                            onClick = onOpenSettings,
                            modifier = Modifier.weight(1f),
                            leadingIcon = { Icon(Icons.Default.Settings, contentDescription = null, modifier = Modifier.size(16.dp), tint = ScholarisPrimary) }
                        )
                    }
                }
            }
        }

        AnimatedVisibility(visible = isEditing && viewModel != null) {
            Card(
                shape = RoundedCornerShape(20.dp),
                colors = CardDefaults.cardColors(containerColor = ScholarisSurface),
                border = BorderStroke(1.dp, ScholarisPrimary.copy(alpha = 0.35f)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Edit Academic Profile", fontWeight = FontWeight.Bold, fontSize = 16.sp, color = ScholarisTextPrimary)

                    OutlinedTextField(
                        value = nameDraft,
                        onValueChange = { nameDraft = it },
                        label = { Text("Full Name") },
                        singleLine = true,
                        colors = authFieldColors(),
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = phoneDraft,
                        onValueChange = { phoneDraft = it },
                        label = { Text("Mobile Number (+91)") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                        colors = authFieldColors(),
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = altEmailDraft,
                        onValueChange = { altEmailDraft = it },
                        label = { Text("Alternate Recovery Email") },
                        singleLine = true,
                        colors = authFieldColors(),
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = dobDraft,
                        onValueChange = {},
                        readOnly = true,
                        label = { Text("Date of Birth (YYYY-MM-DD)") },
                        trailingIcon = {
                            IconButton(onClick = { showDobPicker = true }) {
                                Icon(Icons.Default.CalendarMonth, contentDescription = "Pick DOB", tint = ScholarisAccent)
                            }
                        },
                        colors = authFieldColors(),
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { showDobPicker = true }
                    )

                    if (user?.role == "student") {
                        OutlinedTextField(
                            value = semesterDraft,
                            onValueChange = { semesterDraft = it.filter { ch -> ch.isDigit() } },
                            label = { Text("Current Semester (1-8)") },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                            colors = authFieldColors(),
                            modifier = Modifier.fillMaxWidth()
                        )
                    } else {
                        OutlinedTextField(
                            value = designationDraft,
                            onValueChange = { designationDraft = it },
                            label = { Text("Designation (e.g. Assistant Professor)") },
                            singleLine = true,
                            colors = authFieldColors(),
                            modifier = Modifier.fillMaxWidth()
                        )
                    }

                    OutlinedTextField(
                        value = bioDraft,
                        onValueChange = { bioDraft = it },
                        label = { Text("Academic Bio / Interests") },
                        minLines = 3,
                        colors = authFieldColors(),
                        modifier = Modifier.fillMaxWidth()
                    )

                    ScholarisCtaButton(
                        text = if (viewModel?.isActionRunning == true) "Saving Changes..." else "Save Profile Changes",
                        isLoading = viewModel?.isActionRunning == true,
                        enabled = viewModel?.isActionRunning != true && nameDraft.isNotBlank(),
                        onClick = {
                            viewModel?.saveOwnProfile(
                                name = nameDraft,
                                phone = phoneDraft,
                                alternateEmail = altEmailDraft,
                                dob = dobDraft,
                                semester = semesterDraft.toIntOrNull()?.coerceIn(1, 8),
                                designation = designationDraft,
                                bio = bioDraft
                            ) {
                                isEditing = false
                            }
                        }
                    )
                }
            }
        }

        // Institutional Details Card
        StaggeredEntrance(index = 1) {
            Card(
                shape = RoundedCornerShape(20.dp),
                colors = CardDefaults.cardColors(containerColor = ScholarisSurface),
                border = BorderStroke(1.dp, ScholarisCardBorder),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text("Institutional Records", fontWeight = FontWeight.Bold, fontSize = 15.sp, color = ScholarisTextPrimary)

                    ProfileDetailRow(
                        icon = Icons.Default.Badge,
                        label = if (user?.role == "student") "Student ID" else "Employee ID",
                        value = user?.studentIdNumber ?: user?.employeeIdNumber ?: user?.id ?: "Assigned"
                    )
                    HorizontalDivider(color = ScholarisSurfaceVariant)
                    ProfileDetailRow(
                        icon = Icons.Default.School,
                        label = "Department",
                        value = user?.departmentName ?: user?.departmentId ?: "Computer Science Department"
                    )
                    HorizontalDivider(color = ScholarisSurfaceVariant)
                    ProfileDetailRow(
                        icon = Icons.Default.Phone,
                        label = "Mobile Number",
                        value = user?.phone ?: "Not added"
                    )
                    HorizontalDivider(color = ScholarisSurfaceVariant)
                    ProfileDetailRow(
                        icon = Icons.Default.Email,
                        label = "Recovery Email",
                        value = user?.alternateEmail ?: "Not added"
                    )
                    HorizontalDivider(color = ScholarisSurfaceVariant)
                    ProfileDetailRow(
                        icon = Icons.Default.CalendarMonth,
                        label = if (user?.role == "student") "Birth Date & Semester" else "Birth Date & Role",
                        value = listOfNotNull(
                            user?.dob?.takeIf { it.isNotBlank() },
                            if (user?.role == "student") "Semester ${user.semester ?: 1}" else user?.designation
                        ).joinToString(" • ").ifBlank { "Update in Edit Profile" }
                    )
                    HorizontalDivider(color = ScholarisSurfaceVariant)
                    ProfileDetailRow(
                        icon = Icons.Default.Security,
                        label = "Two-Step Verification",
                        value = if (user?.twoFactorEnabled == true) {
                            "Enabled (${user.twoFactorMethod ?: "email"})"
                        } else {
                            "Off (Recommended to enable)"
                        }
                    )
                    user?.bio?.takeIf { it.isNotBlank() }?.let { bioText ->
                        HorizontalDivider(color = ScholarisSurfaceVariant)
                        ProfileDetailRow(icon = Icons.Default.Person, label = "Bio", value = bioText)
                    }
                }
            }
        }

        // Sign Out
        StaggeredEntrance(index = 2) {
            ScholarisAnimatedOutlinedButton(
                text = "Sign Out of Scholaris",
                onClick = onSignOut,
                borderColor = ScholarisError.copy(alpha = 0.45f),
                contentColor = ScholarisError,
                containerColor = Color(0xFFFFF5F5),
                modifier = Modifier.fillMaxWidth(),
                leadingIcon = { Icon(Icons.AutoMirrored.Filled.ExitToApp, contentDescription = null, tint = ScholarisError, modifier = Modifier.size(18.dp)) }
            )
        }

        Spacer(modifier = Modifier.height(24.dp))
    }
}

@Composable
private fun ProfileDetailRow(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    label: String,
    value: String
) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Icon(icon, contentDescription = null, tint = ScholarisPrimary, modifier = Modifier.size(20.dp))
        Spacer(modifier = Modifier.width(12.dp))
        Column {
            Text(label, fontSize = 11.sp, color = ScholarisTextSecondary)
            Text(value, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = ScholarisTextPrimary)
        }
    }
}
