package edu.scholaris.portal.ui.screens.auth

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Badge
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Email
import androidx.compose.material.icons.filled.Key
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Phone
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.School
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import edu.scholaris.portal.ui.animation.ScholarisAnimatedOutlinedButton
import edu.scholaris.portal.ui.animation.ScholarisShinyButton
import edu.scholaris.portal.ui.animation.StaggeredEntrance
import edu.scholaris.portal.ui.animation.bounceClick
import edu.scholaris.portal.ui.components.PasswordStrengthMeter
import edu.scholaris.portal.ui.components.ScholarisDatePickerDialog
import edu.scholaris.portal.ui.components.ScholarisLogoHeader
import edu.scholaris.portal.ui.theme.ScholarisOrangeCta
import edu.scholaris.portal.ui.theme.ScholarisOrangeCtaPressed
import edu.scholaris.portal.ui.theme.ScholarisPrimary
import edu.scholaris.portal.ui.theme.ScholarisSpace16
import edu.scholaris.portal.ui.theme.ScholarisSpace24
import edu.scholaris.portal.ui.theme.ScholarisSpace8
import edu.scholaris.portal.ui.theme.scholarisSuccessBadgeColors

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun CreateAccountScreen(
    viewModel: CreateAccountViewModel,
    onNavigateToSignIn: () -> Unit,
    onRegistrationSuccess: () -> Unit
) {
    var showDobPicker by remember { mutableStateOf(false) }
    var showPassword by remember { mutableStateOf(false) }
    var showDeptDropdown by remember { mutableStateOf(false) }

    if (showDobPicker) {
        ScholarisDatePickerDialog(
            onDateSelected = { viewModel.dob = it },
            onDismiss = { showDobPicker = false }
        )
    }

    viewModel.registrationReceipt?.let { receipt ->
        RegistrationReceiptDialog(
            receipt = receipt,
            onProceedToPortal = {
                viewModel.registrationReceipt = null
                onRegistrationSuccess()
            }
        )
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.verticalGradient(
                    listOf(
                        MaterialTheme.colorScheme.background,
                        MaterialTheme.colorScheme.surfaceVariant,
                        MaterialTheme.colorScheme.background
                    )
                )
            )
            .statusBarsPadding()
            .imePadding()
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = ScholarisSpace24, vertical = ScholarisSpace16),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            StaggeredEntrance(index = 0) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    ScholarisLogoHeader(size = 72.dp)
                    Spacer(modifier = Modifier.height(ScholarisSpace16))
                    Text(
                        text = "Create Scholaris Account",
                        style = MaterialTheme.typography.headlineMedium,
                        color = MaterialTheme.colorScheme.onBackground,
                        fontWeight = FontWeight.ExtraBold,
                        textAlign = TextAlign.Center
                    )
                    Spacer(modifier = Modifier.height(ScholarisSpace8))
                    Text(
                        text = "Step ${viewModel.currentStep} of 2 • ${
                            if (viewModel.currentStep == 1) "Identity & Department" else "Academic Credentials & Security"
                        }",
                        fontSize = 13.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        textAlign = TextAlign.Center
                    )
                }
            }

            Spacer(modifier = Modifier.height(16.dp))

            // Animated Step Progress Bar
            Row(
                modifier = Modifier.fillMaxWidth(0.55f),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .height(6.dp)
                        .background(MaterialTheme.colorScheme.primary, RoundedCornerShape(6.dp))
                )
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .height(6.dp)
                        .background(
                            if (viewModel.currentStep == 2) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outline,
                            RoundedCornerShape(6.dp)
                        )
                )
            }

            Spacer(modifier = Modifier.height(18.dp))

            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(24.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                elevation = CardDefaults.cardElevation(defaultElevation = 4.dp)
            ) {
                AnimatedContent(
                    targetState = viewModel.currentStep,
                    transitionSpec = {
                        if (targetState > initialState) {
                            (fadeIn(tween(260)) + slideInHorizontally { it / 4 })
                                .togetherWith(fadeOut(tween(180)) + slideOutHorizontally { -it / 4 })
                        } else {
                            (fadeIn(tween(260)) + slideInHorizontally { -it / 4 })
                                .togetherWith(fadeOut(tween(180)) + slideOutHorizontally { it / 4 })
                        }
                    },
                    label = "RegisterStepTransition"
                ) { step ->
                    Column(modifier = Modifier.padding(20.dp)) {
                        if (step == 1) {
                            // Role Switcher
                            val activeSurface = MaterialTheme.colorScheme.surface
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .background(MaterialTheme.colorScheme.surfaceVariant, RoundedCornerShape(14.dp))
                                    .padding(4.dp)
                            ) {
                                listOf("student" to "Student", "faculty" to "Faculty / Teacher").forEach { (roleKey, roleTitle) ->
                                    val selected = viewModel.selectedRole == roleKey
                                    val bg by animateColorAsState(if (selected) activeSurface else Color.Transparent, tween(200), label = roleKey)
                                    Surface(
                                        modifier = Modifier
                                            .weight(1f)
                                            .bounceClick { viewModel.selectRole(roleKey) },
                                        shape = RoundedCornerShape(11.dp),
                                        color = bg,
                                        shadowElevation = if (selected) 2.dp else 0.dp
                                    ) {
                                        Box(
                                            modifier = Modifier.padding(vertical = 10.dp),
                                            contentAlignment = Alignment.Center
                                        ) {
                                            Text(
                                                text = roleTitle,
                                                fontSize = 13.sp,
                                                fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                                                color = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant
                                            )
                                        }
                                    }
                                }
                            }

                            Spacer(modifier = Modifier.height(14.dp))

                            OutlinedTextField(
                                value = viewModel.fullName,
                                onValueChange = { viewModel.fullName = it },
                                label = { Text("Full Name *") },
                                leadingIcon = { Icon(Icons.Default.Person, contentDescription = null, tint = MaterialTheme.colorScheme.primary) },
                                singleLine = true,
                                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Next),
                                shape = RoundedCornerShape(14.dp),
                                colors = authFieldColors(),
                                modifier = Modifier.fillMaxWidth()
                            )

                            Spacer(modifier = Modifier.height(12.dp))

                            OutlinedTextField(
                                value = viewModel.email,
                                onValueChange = { viewModel.email = it },
                                label = { Text("Email Address *") },
                                leadingIcon = { Icon(Icons.Default.Email, contentDescription = null, tint = MaterialTheme.colorScheme.primary) },
                                singleLine = true,
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, imeAction = ImeAction.Next),
                                shape = RoundedCornerShape(14.dp),
                                colors = authFieldColors(),
                                modifier = Modifier.fillMaxWidth()
                            )

                            Spacer(modifier = Modifier.height(12.dp))

                            OutlinedTextField(
                                value = viewModel.dob,
                                onValueChange = { viewModel.dob = it },
                                label = { Text("Date of Birth (YYYY-MM-DD) *") },
                                placeholder = { Text("Tap calendar icon ->") },
                                leadingIcon = { Icon(Icons.Default.CalendarMonth, contentDescription = null, tint = MaterialTheme.colorScheme.primary) },
                                trailingIcon = {
                                    IconButton(onClick = { showDobPicker = true }) {
                                        Icon(Icons.Default.CalendarMonth, contentDescription = "Pick Date", tint = MaterialTheme.colorScheme.primary)
                                    }
                                },
                                singleLine = true,
                                readOnly = true,
                                shape = RoundedCornerShape(14.dp),
                                colors = authFieldColors(),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable { showDobPicker = true }
                            )

                            val age = viewModel.calculateAge(viewModel.dob)
                            if (age != null) {
                                Spacer(modifier = Modifier.height(6.dp))
                                val (succBg, succFg) = scholarisSuccessBadgeColors()
                                Surface(
                                    shape = RoundedCornerShape(8.dp),
                                    color = succBg
                                ) {
                                    Text(
                                        text = "Verified DOB • Age: $age yrs",
                                        color = succFg,
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.Bold,
                                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                                    )
                                }
                            }

                            Spacer(modifier = Modifier.height(12.dp))

                            OutlinedTextField(
                                value = viewModel.phone,
                                onValueChange = { viewModel.phone = it },
                                label = { Text("Mobile Number (+91, optional)") },
                                placeholder = { Text("10-digit mobile number") },
                                leadingIcon = { Icon(Icons.Default.Phone, contentDescription = null, tint = MaterialTheme.colorScheme.primary) },
                                singleLine = true,
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                                shape = RoundedCornerShape(14.dp),
                                colors = authFieldColors(),
                                modifier = Modifier.fillMaxWidth()
                            )

                            Spacer(modifier = Modifier.height(12.dp))

                            val selectedDept = viewModel.departments.firstOrNull { it.id == viewModel.departmentId }
                                ?: viewModel.departments.firstOrNull()

                            ExposedDropdownMenuBox(
                                expanded = showDeptDropdown,
                                onExpandedChange = { showDeptDropdown = !showDeptDropdown }
                            ) {
                                OutlinedTextField(
                                    value = selectedDept?.name ?: "Select Department",
                                    onValueChange = {},
                                    readOnly = true,
                                    label = { Text("Academic Department *") },
                                    leadingIcon = { Icon(Icons.Default.School, contentDescription = null, tint = MaterialTheme.colorScheme.primary) },
                                    trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = showDeptDropdown) },
                                    shape = RoundedCornerShape(14.dp),
                                    colors = authFieldColors(),
                                    modifier = Modifier
                                        .menuAnchor()
                                        .fillMaxWidth()
                                )

                                ExposedDropdownMenu(
                                    expanded = showDeptDropdown,
                                    onDismissRequest = { showDeptDropdown = false }
                                ) {
                                    viewModel.departments.forEach { dept ->
                                        DropdownMenuItem(
                                            text = { Text("${dept.name} (${dept.code})") },
                                            onClick = {
                                                viewModel.departmentId = dept.id
                                                showDeptDropdown = false
                                            }
                                        )
                                    }
                                }
                            }

                            RegistrationErrorBanner(viewModel.errorMessage)

                            Spacer(modifier = Modifier.height(16.dp))

                            ScholarisShinyButton(
                                text = "Continue to Credentials",
                                onClick = { viewModel.nextStep() }
                            )
                        } else {
                            // Step 2: Student Semester or Faculty Invite Code, Institutional ID, Password + Generator
                            if (viewModel.selectedRole == "student") {
                                Text(
                                    text = "Current Semester",
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Spacer(modifier = Modifier.height(6.dp))
                                FlowRow(
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                    verticalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    (1..8).forEach { sem ->
                                        val isSelected = viewModel.semester == sem
                                        FilterChip(
                                            selected = isSelected,
                                            onClick = { viewModel.semester = sem },
                                            label = { Text("Sem $sem", fontSize = 12.sp) },
                                            colors = FilterChipDefaults.filterChipColors(
                                                selectedContainerColor = ScholarisPrimary,
                                                selectedLabelColor = Color.White
                                            )
                                        )
                                    }
                                }
                            } else {
                                OutlinedTextField(
                                    value = viewModel.facultyInviteCode,
                                    onValueChange = { viewModel.facultyInviteCode = it.uppercase() },
                                    label = { Text("Faculty Invite Code * (from Admin)") },
                                    placeholder = { Text("SCH-FAC-XXXXXXXX") },
                                    leadingIcon = { Icon(Icons.Default.Key, contentDescription = null, tint = MaterialTheme.colorScheme.primary) },
                                    singleLine = true,
                                    shape = RoundedCornerShape(14.dp),
                                    colors = authFieldColors(),
                                    modifier = Modifier.fillMaxWidth()
                                )
                            }

                            Spacer(modifier = Modifier.height(12.dp))

                            OutlinedTextField(
                                value = viewModel.customInstitutionalId,
                                onValueChange = { viewModel.customInstitutionalId = it.uppercase() },
                                label = {
                                    Text(if (viewModel.selectedRole == "student") "Student ID Number" else "Faculty Employee ID")
                                },
                                leadingIcon = { Icon(Icons.Default.Badge, contentDescription = null, tint = MaterialTheme.colorScheme.primary) },
                                trailingIcon = {
                                    IconButton(onClick = { viewModel.regenerateId() }) {
                                        Icon(Icons.Default.Refresh, contentDescription = "Regenerate ID", tint = MaterialTheme.colorScheme.primary)
                                    }
                                },
                                singleLine = true,
                                shape = RoundedCornerShape(14.dp),
                                colors = authFieldColors(),
                                modifier = Modifier.fillMaxWidth()
                            )

                            Spacer(modifier = Modifier.height(12.dp))

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = "Account Security",
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                TextButton(onClick = {
                                    viewModel.generateStrongPassword()
                                    showPassword = true
                                }) {
                                    Icon(Icons.Default.AutoAwesome, contentDescription = null, modifier = Modifier.size(15.dp), tint = MaterialTheme.colorScheme.primary)
                                    Spacer(modifier = Modifier.width(4.dp))
                                    Text("Generate Strong Password", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                                }
                            }

                            OutlinedTextField(
                                value = viewModel.password,
                                onValueChange = { viewModel.password = it },
                                label = { Text("Create Password *") },
                                leadingIcon = { Icon(Icons.Default.Lock, contentDescription = null, tint = MaterialTheme.colorScheme.primary) },
                                trailingIcon = {
                                    IconButton(onClick = { showPassword = !showPassword }) {
                                        Icon(
                                            imageVector = if (showPassword) Icons.Default.VisibilityOff else Icons.Default.Visibility,
                                            contentDescription = "Toggle password"
                                        )
                                    }
                                },
                                visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
                                singleLine = true,
                                shape = RoundedCornerShape(14.dp),
                                colors = authFieldColors(),
                                modifier = Modifier.fillMaxWidth()
                            )

                            Spacer(modifier = Modifier.height(8.dp))
                            PasswordStrengthMeter(password = viewModel.password)
                            Spacer(modifier = Modifier.height(10.dp))

                            OutlinedTextField(
                                value = viewModel.confirmPassword,
                                onValueChange = { viewModel.confirmPassword = it },
                                label = { Text("Confirm Password *") },
                                leadingIcon = { Icon(Icons.Default.Lock, contentDescription = null, tint = MaterialTheme.colorScheme.primary) },
                                visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
                                singleLine = true,
                                shape = RoundedCornerShape(14.dp),
                                colors = authFieldColors(),
                                modifier = Modifier.fillMaxWidth()
                            )

                            Spacer(modifier = Modifier.height(8.dp))

                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Checkbox(
                                    checked = viewModel.acceptedTerms,
                                    onCheckedChange = { viewModel.acceptedTerms = it },
                                    colors = CheckboxDefaults.colors(checkedColor = MaterialTheme.colorScheme.primary)
                                )
                                Text(
                                    text = "I accept institutional academic integrity & portal security policies.",
                                    fontSize = 11.sp,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }

                            RegistrationErrorBanner(viewModel.errorMessage)

                            Spacer(modifier = Modifier.height(12.dp))

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                ScholarisAnimatedOutlinedButton(
                                    text = "Back",
                                    onClick = { viewModel.currentStep = 1 },
                                    enabled = !viewModel.isLoading,
                                    modifier = Modifier.weight(0.4f),
                                    leadingIcon = {
                                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = null, modifier = Modifier.size(16.dp), tint = MaterialTheme.colorScheme.primary)
                                    }
                                )
                                ScholarisShinyButton(
                                    text = if (viewModel.isLoading) "Creating..." else "Create Account",
                                    onClick = { viewModel.createAccount() },
                                    isLoading = viewModel.isLoading,
                                    containerColors = listOf(ScholarisOrangeCta, ScholarisOrangeCtaPressed),
                                    modifier = Modifier.weight(0.6f)
                                )
                            }
                        }
                    }
                }
            }

            Spacer(modifier = Modifier.height(14.dp))

            Row(
                horizontalArrangement = Arrangement.Center,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("Already registered?", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                TextButton(onClick = onNavigateToSignIn) {
                    Text("Sign In", fontSize = 13.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                }
            }
        }
    }
}

@Composable
private fun RegistrationErrorBanner(errorMessage: String?) {
    AnimatedVisibility(visible = !errorMessage.isNullOrBlank()) {
        Surface(
            color = MaterialTheme.colorScheme.errorContainer,
            shape = RoundedCornerShape(12.dp),
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.error.copy(alpha = 0.25f)),
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 12.dp)
        ) {
            Text(
                text = errorMessage.orEmpty(),
                color = MaterialTheme.colorScheme.onErrorContainer,
                fontSize = 12.sp,
                modifier = Modifier.padding(10.dp)
            )
        }
    }
}

@Composable
private fun RegistrationReceiptDialog(
    receipt: RegistrationReceiptInfo,
    onProceedToPortal: () -> Unit
) {
    val (_, succFg) = scholarisSuccessBadgeColors()
    AlertDialog(
        onDismissRequest = onProceedToPortal,
        icon = {
            Icon(
                Icons.Default.CheckCircle,
                contentDescription = null,
                tint = succFg,
                modifier = Modifier.size(40.dp)
            )
        },
        title = {
            Text("Account Activated!", fontWeight = FontWeight.ExtraBold, color = MaterialTheme.colorScheme.onSurface)
        },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    text = "Welcome, ${receipt.name}! Your official institutional registration receipt is ready:",
                    fontSize = 13.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier.padding(12.dp),
                        verticalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Text("ID: ${receipt.institutionalId}", fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                        Text("Role: ${receipt.roleLabel}", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurface)
                        Text("Department: ${receipt.departmentName}", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurface)
                        Text("Email: ${receipt.email}", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
                if (receipt.welcomeEmailSent == false) {
                    Text(
                        text = "Note: Welcome email delivery is currently unavailable, but your account is active.",
                        fontSize = 11.sp,
                        color = MaterialTheme.colorScheme.tertiary
                    )
                }
                if (!receipt.approvalNotice.isNullOrBlank()) {
                    Text(
                        text = receipt.approvalNotice,
                        fontSize = 11.sp,
                        color = MaterialTheme.colorScheme.primary
                    )
                }
            }
        },
        confirmButton = {
            ScholarisShinyButton(
                text = "Enter Academic Portal",
                onClick = onProceedToPortal
            )
        },
        containerColor = MaterialTheme.colorScheme.surface,
        shape = RoundedCornerShape(24.dp)
    )
}
