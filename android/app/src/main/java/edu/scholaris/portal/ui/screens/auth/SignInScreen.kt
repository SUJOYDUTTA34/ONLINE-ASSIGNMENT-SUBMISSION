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
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Email
import androidx.compose.material.icons.filled.Error
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Security
import androidx.compose.material.icons.filled.Send
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material.icons.filled.WarningAmber
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusDirection
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.platform.LocalFocusManager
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
import edu.scholaris.portal.ui.components.Scholaris3DGlassHeroCard
import edu.scholaris.portal.ui.components.ScholarisDatePickerDialog
import edu.scholaris.portal.ui.components.ScholarisLogoHeader
import edu.scholaris.portal.ui.theme.ScholarisDuskNight
import edu.scholaris.portal.ui.theme.ScholarisOrangeCta
import edu.scholaris.portal.ui.theme.ScholarisOrangeCtaPressed
import edu.scholaris.portal.ui.theme.ScholarisPrimary
import edu.scholaris.portal.ui.theme.ScholarisSpace16
import edu.scholaris.portal.ui.theme.ScholarisSpace24
import edu.scholaris.portal.ui.theme.ScholarisSpace8
import edu.scholaris.portal.ui.theme.isScholarisDarkTheme
import edu.scholaris.portal.ui.theme.scholarisPendingBadgeColors
import edu.scholaris.portal.ui.theme.scholarisSuccessBadgeColors

@Composable
fun SignInScreen(
    viewModel: SignInViewModel,
    onNavigateToCreateAccount: () -> Unit,
    onSignInSuccess: () -> Unit
) {
    val focusManager = LocalFocusManager.current
    var showPassword by remember { mutableStateOf(false) }
    var showDobPicker by remember { mutableStateOf(false) }
    val calculatedAge = viewModel.calculateAgeFromDob(viewModel.passwordOrDob)

    if (showDobPicker) {
        ScholarisDatePickerDialog(
            onDateSelected = { selectedDob ->
                viewModel.passwordOrDob = selectedDob
            },
            onDismiss = { showDobPicker = false }
        )
    }

    if (viewModel.showForgotPassword) {
        ForgotPasswordDialog(viewModel = viewModel)
    }

    val scrollState = rememberScrollState()
    val scrollDayProgress by remember {
        derivedStateOf { (scrollState.value / 360f).coerceIn(0f, 1f) }
    }
    val isDark = isScholarisDarkTheme()
    val bgTop = if (isDark) ScholarisDuskNight else MaterialTheme.colorScheme.background
    val bgMid = MaterialTheme.colorScheme.surfaceVariant
    val bgBottom = MaterialTheme.colorScheme.background
    val titleColor = MaterialTheme.colorScheme.onBackground
    val subtitleColor = MaterialTheme.colorScheme.onSurfaceVariant

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.verticalGradient(
                    listOf(bgTop, bgMid, bgBottom)
                )
            )
            .statusBarsPadding()
            .imePadding()
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(scrollState)
                .padding(horizontal = ScholarisSpace24, vertical = ScholarisSpace16),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            StaggeredEntrance(index = 0) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    ScholarisLogoHeader(size = 80.dp)
                    Spacer(modifier = Modifier.height(ScholarisSpace16))
                    Text(
                        text = if (viewModel.requiresTwoFactor) "Security Verification" else "Welcome to Scholaris",
                        style = MaterialTheme.typography.headlineMedium,
                        color = titleColor,
                        fontWeight = FontWeight.ExtraBold,
                        textAlign = TextAlign.Center
                    )
                    Spacer(modifier = Modifier.height(ScholarisSpace8))
                    Text(
                        text = if (viewModel.requiresTwoFactor) {
                            "Complete verification to unlock your academic workspace"
                        } else {
                            "Sign in with ID, Email, or +91 Phone & Password or DOB"
                        },
                        style = MaterialTheme.typography.bodyMedium,
                        color = subtitleColor,
                        textAlign = TextAlign.Center
                    )
                    if (!viewModel.requiresTwoFactor) {
                        Spacer(modifier = Modifier.height(ScholarisSpace16))
                        Scholaris3DGlassHeroCard(
                            title = "Scholaris 3D App",
                            subtitle = "Touch-Reactive Academic Vault",
                            badgeText = "Mobile",
                            primaryMetricLabel = "Security",
                            primaryMetricValue = "SHA-256",
                            secondaryMetricLabel = "Sync",
                            secondaryMetricValue = "Live DB",
                            footerLabel = "Dusk Night -> Sky",
                            dayProgress = scrollDayProgress
                        )
                    }
                }
            }

            Spacer(modifier = Modifier.height(ScholarisSpace24))

            AnimatedContent(
                targetState = viewModel.requiresTwoFactor,
                transitionSpec = {
                    (fadeIn(tween(260)) + slideInHorizontally { it / 6 })
                        .togetherWith(fadeOut(tween(200)) + slideOutHorizontally { -it / 6 })
                },
                label = "AuthFlowSwitch"
            ) { is2Fa ->
                if (!is2Fa) {
                    Card(
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(24.dp),
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                        elevation = CardDefaults.cardElevation(defaultElevation = 4.dp)
                    ) {
                        Column(modifier = Modifier.padding(20.dp)) {
                            RoleTabSelector(
                                selectedTab = viewModel.selectedTab,
                                onTabSelected = {
                                    viewModel.selectedTab = it
                                    viewModel.errorMessage = null
                                }
                            )

                            Spacer(modifier = Modifier.height(18.dp))

                            val isStudent = viewModel.selectedTab == "student"
                            OutlinedTextField(
                                value = viewModel.identifier,
                                onValueChange = { viewModel.onIdentifierChanged(it) },
                                label = {
                                    Text(if (isStudent) "Student ID, Email, or +91 Phone" else "Faculty / Admin ID, Email, or Phone")
                                },
                                leadingIcon = {
                                    Icon(
                                        Icons.Default.Person,
                                        contentDescription = null,
                                        tint = if (viewModel.newLocationError != null) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary
                                    )
                                },
                                isError = !viewModel.newLocationError.isNullOrBlank(),
                                singleLine = true,
                                keyboardOptions = KeyboardOptions(
                                    keyboardType = KeyboardType.Email,
                                    imeAction = ImeAction.Next
                                ),
                                keyboardActions = KeyboardActions(
                                    onNext = { focusManager.moveFocus(FocusDirection.Down) }
                                ),
                                shape = RoundedCornerShape(14.dp),
                                colors = authFieldColors(),
                                modifier = Modifier.fillMaxWidth()
                            )

                            AnimatedVisibility(
                                visible = !viewModel.newLocationError.isNullOrBlank(),
                                enter = fadeIn(),
                                exit = fadeOut()
                            ) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(top = 6.dp, start = 2.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Icon(
                                        imageVector = Icons.Default.Error,
                                        contentDescription = null,
                                        tint = MaterialTheme.colorScheme.error,
                                        modifier = Modifier.size(16.dp)
                                    )
                                    Spacer(modifier = Modifier.width(6.dp))
                                    Text(
                                        text = viewModel.newLocationError.orEmpty(),
                                        color = MaterialTheme.colorScheme.error,
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.SemiBold
                                    )
                                }
                            }

                            Spacer(modifier = Modifier.height(14.dp))

                            OutlinedTextField(
                                value = viewModel.passwordOrDob,
                                onValueChange = { viewModel.passwordOrDob = it },
                                label = { Text("Password or Birth Date (YYYY-MM-DD)") },
                                leadingIcon = {
                                    Icon(Icons.Default.Lock, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                                },
                                trailingIcon = {
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        IconButton(onClick = { showDobPicker = true }) {
                                            Icon(
                                                Icons.Default.CalendarMonth,
                                                contentDescription = "Pick Birth Date",
                                                tint = MaterialTheme.colorScheme.primary
                                            )
                                        }
                                        IconButton(onClick = { showPassword = !showPassword }) {
                                            Icon(
                                                imageVector = if (showPassword) Icons.Default.VisibilityOff else Icons.Default.Visibility,
                                                contentDescription = "Toggle password",
                                                tint = MaterialTheme.colorScheme.onSurfaceVariant
                                            )
                                        }
                                    }
                                },
                                visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
                                singleLine = true,
                                keyboardOptions = KeyboardOptions(
                                    keyboardType = KeyboardType.Password,
                                    imeAction = ImeAction.Done
                                ),
                                keyboardActions = KeyboardActions(
                                    onDone = {
                                        focusManager.clearFocus()
                                        viewModel.signIn(onSignInSuccess)
                                    }
                                ),
                                shape = RoundedCornerShape(14.dp),
                                colors = authFieldColors(),
                                modifier = Modifier.fillMaxWidth()
                            )

                            if (calculatedAge != null) {
                                Spacer(modifier = Modifier.height(8.dp))
                                val (succBg, succFg) = scholarisSuccessBadgeColors()
                                Surface(
                                    shape = RoundedCornerShape(10.dp),
                                    color = succBg,
                                    border = BorderStroke(1.dp, succFg.copy(alpha = 0.35f))
                                ) {
                                    Text(
                                        text = "Date of Birth detected • Age: $calculatedAge yrs",
                                        color = succFg,
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.SemiBold,
                                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
                                    )
                                }
                            }

                            AnimatedVisibility(visible = viewModel.showHumanChallenge) {
                                Surface(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(top = 12.dp),
                                    shape = RoundedCornerShape(14.dp),
                                    color = MaterialTheme.colorScheme.surfaceVariant,
                                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
                                ) {
                                    Column(modifier = Modifier.padding(12.dp)) {
                                        Text(
                                            text = "Human Security Check: ${viewModel.humanChallengePrompt}",
                                            fontSize = 13.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = MaterialTheme.colorScheme.primary
                                        )
                                        Spacer(modifier = Modifier.height(8.dp))
                                        OutlinedTextField(
                                            value = viewModel.humanChallengeAnswer,
                                            onValueChange = { viewModel.humanChallengeAnswer = it },
                                            label = { Text("Enter answer") },
                                            singleLine = true,
                                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                            colors = authFieldColors(),
                                            modifier = Modifier.fillMaxWidth()
                                        )
                                    }
                                }
                            }

                            Spacer(modifier = Modifier.height(10.dp))

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Checkbox(
                                        checked = viewModel.rememberMe,
                                        onCheckedChange = { viewModel.rememberMe = it },
                                        colors = CheckboxDefaults.colors(checkedColor = MaterialTheme.colorScheme.primary)
                                    )
                                    Text(
                                        text = "Keep me signed in",
                                        fontSize = 12.sp,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }

                                TextButton(onClick = { viewModel.openForgotPassword() }) {
                                    Text(
                                        text = "Forgot Password?",
                                        fontSize = 12.sp,
                                        color = MaterialTheme.colorScheme.primary,
                                        fontWeight = FontWeight.Bold
                                    )
                                }
                            }

                            AnimatedVisibility(
                                visible = !viewModel.errorMessage.isNullOrBlank(),
                                enter = fadeIn(),
                                exit = fadeOut()
                            ) {
                                Surface(
                                    color = MaterialTheme.colorScheme.errorContainer,
                                    shape = RoundedCornerShape(12.dp),
                                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.error.copy(alpha = 0.3f)),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(bottom = 12.dp)
                                ) {
                                    Text(
                                        text = viewModel.errorMessage.orEmpty(),
                                        color = MaterialTheme.colorScheme.onErrorContainer,
                                        fontSize = 13.sp,
                                        modifier = Modifier.padding(12.dp)
                                    )
                                }
                            }

                            ScholarisShinyButton(
                                text = if (viewModel.isLoading) "Signing in..." else "Sign In",
                                onClick = { viewModel.signIn(onSignInSuccess) },
                                isLoading = viewModel.isLoading,
                                containerColors = listOf(ScholarisOrangeCta, ScholarisOrangeCtaPressed)
                            )

                            Spacer(modifier = Modifier.height(16.dp))

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.Center,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = "Don't have an account?",
                                    fontSize = 13.sp,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                                TextButton(onClick = onNavigateToCreateAccount) {
                                    Text(
                                        text = "Create Account",
                                        fontSize = 13.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = MaterialTheme.colorScheme.primary
                                    )
                                }
                            }
                        }
                    }
                } else {
                    TwoFactorChallengeCard(
                        viewModel = viewModel,
                        onSignInSuccess = onSignInSuccess
                    )
                }
            }
        }
    }
}

@Composable
private fun TwoFactorChallengeCard(
    viewModel: SignInViewModel,
    onSignInSuccess: () -> Unit
) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(24.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        elevation = CardDefaults.cardElevation(defaultElevation = 4.dp)
    ) {
        Column(
            modifier = Modifier.padding(22.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            val (pendBg, pendFg) = scholarisPendingBadgeColors()
            Surface(
                shape = RoundedCornerShape(16.dp),
                color = if (viewModel.newLoginLocation) pendBg else MaterialTheme.colorScheme.surfaceVariant,
                border = BorderStroke(
                    1.dp,
                    if (viewModel.newLoginLocation) pendFg.copy(alpha = 0.4f) else MaterialTheme.colorScheme.outline
                ),
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier.padding(14.dp),
                    verticalAlignment = Alignment.Top
                ) {
                    Icon(
                        imageVector = if (viewModel.newLoginLocation) Icons.Default.WarningAmber else Icons.Default.Security,
                        contentDescription = null,
                        tint = if (viewModel.newLoginLocation) pendFg else MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(24.dp)
                    )
                    Spacer(modifier = Modifier.width(12.dp))
                    Column {
                        Text(
                            text = if (viewModel.newLoginLocation) "New Sign-In Location Detected" else "Two-Step Verification",
                            fontWeight = FontWeight.Bold,
                            fontSize = 14.sp,
                            color = if (viewModel.newLoginLocation) pendFg else MaterialTheme.colorScheme.onSurface
                        )
                        Spacer(modifier = Modifier.height(3.dp))
                        val channelLabel = when (viewModel.twoFactorMethod?.lowercase()) {
                            "telegram" -> "Telegram Bot"
                            "both" -> "Email & Telegram"
                            else -> "Registered Email"
                        }
                        Text(
                            text = viewModel.deliveryNote?.takeIf { it.isNotBlank() }
                                ?: "Enter the 6-digit code sent via $channelLabel (${viewModel.maskedTarget ?: "verified channel"}).",
                            fontSize = 12.sp,
                            color = if (viewModel.newLoginLocation) pendFg.copy(alpha = 0.9f) else MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            }

            Spacer(modifier = Modifier.height(18.dp))

            OutlinedTextField(
                value = viewModel.twoFactorCode,
                onValueChange = { viewModel.onTwoFactorCodeChanged(it, onSignInSuccess) },
                label = { Text("6-Digit Verification Code") },
                placeholder = { Text("000000") },
                singleLine = true,
                keyboardOptions = KeyboardOptions(
                    keyboardType = KeyboardType.Number,
                    imeAction = ImeAction.Done
                ),
                shape = RoundedCornerShape(14.dp),
                colors = authFieldColors(),
                modifier = Modifier.fillMaxWidth()
            )

            AnimatedVisibility(visible = !viewModel.errorMessage.isNullOrBlank()) {
                Surface(
                    color = MaterialTheme.colorScheme.errorContainer,
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 12.dp)
                ) {
                    Text(
                        text = viewModel.errorMessage.orEmpty(),
                        color = MaterialTheme.colorScheme.onErrorContainer,
                        fontSize = 12.sp,
                        modifier = Modifier.padding(10.dp)
                    )
                }
            }

            Spacer(modifier = Modifier.height(18.dp))

            ScholarisShinyButton(
                text = if (viewModel.isLoading) "Verifying..." else "Verify & Sign In",
                onClick = { viewModel.verifyTwoFactor(onSignInSuccess) },
                isLoading = viewModel.isLoading,
                enabled = viewModel.twoFactorCode.length == 6
            )

            Spacer(modifier = Modifier.height(14.dp))

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                ScholarisAnimatedOutlinedButton(
                    text = if (viewModel.resendCooldownSeconds > 0) {
                        "Resend (${viewModel.resendCooldownSeconds}s)"
                    } else {
                        "Resend Code (${viewModel.remainingResends})"
                    },
                    enabled = viewModel.resendCooldownSeconds == 0 && viewModel.remainingResends > 0 && !viewModel.isLoading,
                    onClick = { viewModel.resendCode(null) },
                    modifier = Modifier.weight(1f),
                    leadingIcon = { Icon(Icons.Default.Refresh, contentDescription = null, modifier = Modifier.size(16.dp), tint = MaterialTheme.colorScheme.primary) }
                )

                if (!viewModel.lockVerificationMethod) {
                    ScholarisAnimatedOutlinedButton(
                        text = "Try Telegram",
                        enabled = viewModel.resendCooldownSeconds == 0 && viewModel.remainingResends > 0 && !viewModel.isLoading,
                        onClick = { viewModel.resendCode("telegram") },
                        modifier = Modifier.weight(1f),
                        leadingIcon = { Icon(Icons.Default.Send, contentDescription = null, modifier = Modifier.size(16.dp), tint = MaterialTheme.colorScheme.primary) }
                    )
                }
            }

            Spacer(modifier = Modifier.height(10.dp))

            TextButton(onClick = { viewModel.resetTwoFactorFlow() }) {
                Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(modifier = Modifier.width(6.dp))
                Text("Back to Sign In", fontWeight = FontWeight.SemiBold)
            }
        }
    }
}

@Composable
private fun ForgotPasswordDialog(viewModel: SignInViewModel) {
    val (_, succFg) = scholarisSuccessBadgeColors()
    AlertDialog(
        onDismissRequest = { viewModel.closeForgotPassword() },
        icon = {
            Icon(
                imageVector = if (viewModel.fpStep == 4) Icons.Default.CheckCircle else Icons.Default.Shield,
                contentDescription = null,
                tint = if (viewModel.fpStep == 4) succFg else MaterialTheme.colorScheme.primary,
                modifier = Modifier.size(32.dp)
            )
        },
        title = {
            Text(
                text = when (viewModel.fpStep) {
                    1 -> "Recover Account Access"
                    2 -> "Verify 6-Digit Email Code"
                    3 -> "Create New Password"
                    else -> "Password Updated"
                },
                fontWeight = FontWeight.Bold
            )
        },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                when (viewModel.fpStep) {
                    1 -> {
                        Text(
                            text = "Enter your registered email and solve the anti-bot puzzle to receive a recovery code.",
                            fontSize = 13.sp,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        OutlinedTextField(
                            value = viewModel.fpEmail,
                            onValueChange = { viewModel.fpEmail = it },
                            label = { Text("Registered Email Address") },
                            leadingIcon = { Icon(Icons.Default.Email, contentDescription = null, tint = MaterialTheme.colorScheme.primary) },
                            singleLine = true,
                            colors = authFieldColors(),
                            modifier = Modifier.fillMaxWidth()
                        )
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = MaterialTheme.colorScheme.surfaceVariant,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
                        ) {
                            Column(modifier = Modifier.padding(10.dp)) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = "Verify Human: ${viewModel.fpChallengePrompt.ifBlank { "Loading..." }}",
                                        fontSize = 13.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = MaterialTheme.colorScheme.primary
                                    )
                                    IconButton(onClick = { viewModel.refreshForgotChallenge() }) {
                                        Icon(Icons.Default.Refresh, contentDescription = "New question", modifier = Modifier.size(18.dp))
                                    }
                                }
                                OutlinedTextField(
                                    value = viewModel.fpChallengeAnswer,
                                    onValueChange = { viewModel.fpChallengeAnswer = it },
                                    label = { Text("Answer") },
                                    singleLine = true,
                                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                    colors = authFieldColors(),
                                    modifier = Modifier.fillMaxWidth()
                                )
                            }
                        }
                    }
                    2 -> {
                        Text(
                            text = "We sent a 6-digit recovery code to ${viewModel.fpEmail}. It expires in 15 minutes.",
                            fontSize = 13.sp,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        OutlinedTextField(
                            value = viewModel.fpOtpCode,
                            onValueChange = { viewModel.fpOtpCode = it.filter { c -> c.isDigit() }.take(6) },
                            label = { Text("6-Digit OTP Code") },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                            colors = authFieldColors(),
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                    3 -> {
                        OutlinedTextField(
                            value = viewModel.fpNewPassword,
                            onValueChange = { viewModel.fpNewPassword = it },
                            label = { Text("New Password (min 8 chars)") },
                            visualTransformation = PasswordVisualTransformation(),
                            singleLine = true,
                            colors = authFieldColors(),
                            modifier = Modifier.fillMaxWidth()
                        )
                        PasswordStrengthMeter(password = viewModel.fpNewPassword)
                        OutlinedTextField(
                            value = viewModel.fpConfirmPassword,
                            onValueChange = { viewModel.fpConfirmPassword = it },
                            label = { Text("Confirm New Password") },
                            visualTransformation = PasswordVisualTransformation(),
                            singleLine = true,
                            colors = authFieldColors(),
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                    else -> {
                        Text(
                            text = "Your password has been updated. You can now sign in with your new password.",
                            fontSize = 14.sp,
                            color = succFg
                        )
                    }
                }

                if (!viewModel.fpError.isNullOrBlank()) {
                    Text(
                        text = viewModel.fpError.orEmpty(),
                        color = MaterialTheme.colorScheme.error,
                        fontSize = 12.sp
                    )
                }
            }
        },
        confirmButton = {
            when (viewModel.fpStep) {
                1 -> ScholarisShinyButton(
                    text = if (viewModel.fpLoading) "Sending..." else "Send Recovery Code",
                    onClick = { viewModel.submitForgotStep1RequestCode() },
                    isLoading = viewModel.fpLoading
                )
                2 -> ScholarisShinyButton(
                    text = if (viewModel.fpLoading) "Checking..." else "Verify Code",
                    onClick = { viewModel.submitForgotStep2VerifyCode() },
                    isLoading = viewModel.fpLoading
                )
                3 -> ScholarisShinyButton(
                    text = if (viewModel.fpLoading) "Saving..." else "Reset Password",
                    onClick = { viewModel.submitForgotStep3ConfirmPassword() },
                    isLoading = viewModel.fpLoading
                )
                else -> ScholarisShinyButton(
                    text = "Done",
                    onClick = { viewModel.closeForgotPassword() }
                )
            }
        },
        dismissButton = {
            if (viewModel.fpStep != 4) {
                TextButton(onClick = { viewModel.closeForgotPassword() }) {
                    Text("Cancel")
                }
            }
        },
        containerColor = MaterialTheme.colorScheme.surface,
        shape = RoundedCornerShape(22.dp)
    )
}

@Composable
private fun RoleTabSelector(
    selectedTab: String,
    onTabSelected: (String) -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .background(MaterialTheme.colorScheme.surfaceVariant, shape = RoundedCornerShape(14.dp))
            .padding(4.dp)
    ) {
        val isStudent = selectedTab == "student"
        val activeSurface = MaterialTheme.colorScheme.surface
        val stuBg by animateColorAsState(if (isStudent) activeSurface else Color.Transparent, tween(220), label = "StuTabBg")
        val facBg by animateColorAsState(if (!isStudent) activeSurface else Color.Transparent, tween(220), label = "FacTabBg")

        Surface(
            modifier = Modifier
                .weight(1f)
                .bounceClick { onTabSelected("student") },
            shape = RoundedCornerShape(11.dp),
            color = stuBg,
            shadowElevation = if (isStudent) 2.dp else 0.dp
        ) {
            Box(
                modifier = Modifier.padding(vertical = 10.dp),
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = "Student",
                    fontSize = 14.sp,
                    fontWeight = if (isStudent) FontWeight.Bold else FontWeight.Medium,
                    color = if (isStudent) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }

        Surface(
            modifier = Modifier
                .weight(1f)
                .bounceClick { onTabSelected("faculty_admin") },
            shape = RoundedCornerShape(11.dp),
            color = facBg,
            shadowElevation = if (!isStudent) 2.dp else 0.dp
        ) {
            Box(
                modifier = Modifier.padding(vertical = 10.dp),
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = "Faculty & Admin",
                    fontSize = 14.sp,
                    fontWeight = if (!isStudent) FontWeight.Bold else FontWeight.Medium,
                    color = if (!isStudent) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
    }
}

@Composable
internal fun authFieldColors() = OutlinedTextFieldDefaults.colors(
    focusedBorderColor = MaterialTheme.colorScheme.primary,
    unfocusedBorderColor = MaterialTheme.colorScheme.outline,
    focusedLabelColor = MaterialTheme.colorScheme.primary,
    unfocusedLabelColor = MaterialTheme.colorScheme.onSurfaceVariant,
    focusedTextColor = MaterialTheme.colorScheme.onSurface,
    unfocusedTextColor = MaterialTheme.colorScheme.onSurface,
    focusedContainerColor = MaterialTheme.colorScheme.surface,
    unfocusedContainerColor = MaterialTheme.colorScheme.surface,
    cursorColor = MaterialTheme.colorScheme.primary
)
