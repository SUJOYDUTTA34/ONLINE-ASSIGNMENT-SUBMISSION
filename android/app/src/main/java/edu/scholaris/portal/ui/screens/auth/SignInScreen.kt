package edu.scholaris.portal.ui.screens.auth

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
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
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Badge
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.Email
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import edu.scholaris.portal.ui.animation.bounceClick
import edu.scholaris.portal.ui.components.ScholarisDatePickerDialog
import edu.scholaris.portal.ui.components.ScholarisLogoHeader
import edu.scholaris.portal.ui.theme.ScholarisBackground
import edu.scholaris.portal.ui.theme.ScholarisBorder
import edu.scholaris.portal.ui.theme.ScholarisButtonHeight
import edu.scholaris.portal.ui.theme.ScholarisCardBorder
import edu.scholaris.portal.ui.theme.ScholarisError
import edu.scholaris.portal.ui.theme.ScholarisPrimary
import edu.scholaris.portal.ui.theme.ScholarisSurface
import edu.scholaris.portal.ui.theme.ScholarisTextPrimary
import edu.scholaris.portal.ui.theme.ScholarisTextSecondary

@Composable
fun SignInScreen(
    viewModel: SignInViewModel,
    onNavigateToCreateAccount: () -> Unit,
    onSignInSuccess: () -> Unit
) {
    val focusManager = LocalFocusManager.current

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(ScholarisBackground)
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(24.dp)
                .verticalScroll(rememberScrollState()),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center
        ) {
            // Official Scholaris Image Logo Header
            ScholarisLogoHeader(size = 76.dp)

            Spacer(modifier = Modifier.height(16.dp))

            Text(
                text = "Welcome back",
                fontSize = 28.sp,
                fontWeight = FontWeight.Bold,
                color = ScholarisTextPrimary
            )

            Text(
                text = "Sign in to access your Scholaris portal",
                fontSize = 14.sp,
                color = ScholarisTextSecondary,
                modifier = Modifier.padding(top = 4.dp, bottom = 24.dp)
            )

            // Main Auth Form Card
            Surface(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(20.dp),
                color = ScholarisSurface,
                shadowElevation = 2.dp,
                border = androidx.compose.foundation.BorderStroke(1.dp, ScholarisCardBorder)
            ) {
                Column(
                    modifier = Modifier.padding(24.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    // Role Tabs: Student vs Teacher / Faculty / Admin
                    RoleTabSelector(
                        selectedTab = viewModel.selectedRoleTab,
                        onTabSelected = { viewModel.selectedRoleTab = it }
                    )

                    Spacer(modifier = Modifier.height(20.dp))

                    // Identifier Field (Student ID / Teacher ID / Email / Phone)
                    val isStudent = viewModel.selectedRoleTab == "student"
                    val labelText = if (isStudent) "Student ID, Email, or Phone" else "Teacher / Admin ID, Email, or Phone"
                    val placeholderText = if (isStudent) "e.g. STU-2025-XXXX, email, or +91..." else "e.g. FAC-2025-XXXX, email, or +91..."
                    val leadingIconVector = if (isStudent) Icons.Default.Badge else Icons.Default.Person

                    OutlinedTextField(
                        value = viewModel.identifier,
                        onValueChange = {
                            viewModel.identifier = it
                            viewModel.clearErrors()
                        },
                        label = { Text(labelText) },
                        placeholder = { Text(placeholderText, fontSize = 13.sp) },
                        leadingIcon = {
                            Icon(
                                imageVector = leadingIconVector,
                                contentDescription = null,
                                tint = ScholarisPrimary
                            )
                        },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(
                            keyboardType = KeyboardType.Email,
                            imeAction = ImeAction.Next
                        ),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = ScholarisPrimary,
                            unfocusedBorderColor = ScholarisBorder
                        ),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth()
                    )

                    Spacer(modifier = Modifier.height(16.dp))

                    // Dual Password / Date of Birth (DOB) Field
                    Column(modifier = Modifier.fillMaxWidth()) {
                        OutlinedTextField(
                            value = viewModel.passwordOrDob,
                            onValueChange = {
                                viewModel.passwordOrDob = it
                                viewModel.clearErrors()
                            },
                            label = { Text("Password or Birth Date (YYYY-MM-DD)") },
                            placeholder = { Text("Enter password or 2004-05-15", fontSize = 13.sp) },
                            leadingIcon = {
                                Icon(
                                    Icons.Default.Lock,
                                    contentDescription = null,
                                    tint = ScholarisPrimary
                                )
                            },
                            trailingIcon = {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    // DatePicker Trigger Icon Button
                                    IconButton(onClick = { viewModel.showDatePicker = true }) {
                                        Icon(
                                            Icons.Default.CalendarMonth,
                                            contentDescription = "Pick Birth Date",
                                            tint = ScholarisPrimary
                                        )
                                    }
                                    // Password Visibility Toggle
                                    IconButton(onClick = { viewModel.togglePasswordVisibility() }) {
                                        Icon(
                                            imageVector = if (viewModel.passwordVisible) Icons.Default.VisibilityOff else Icons.Default.Visibility,
                                            contentDescription = "Toggle password visibility",
                                            tint = ScholarisTextSecondary
                                        )
                                    }
                                }
                            },
                            singleLine = true,
                            visualTransformation = if (viewModel.passwordVisible) VisualTransformation.None else PasswordVisualTransformation(),
                            keyboardOptions = KeyboardOptions(
                                keyboardType = KeyboardType.Password,
                                imeAction = ImeAction.Done
                            ),
                            keyboardActions = KeyboardActions(
                                onDone = {
                                    focusManager.clearFocus()
                                    viewModel.login(onSignInSuccess)
                                }
                            ),
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedBorderColor = ScholarisPrimary,
                                unfocusedBorderColor = ScholarisBorder
                            ),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.fillMaxWidth()
                        )

                        // Age feedback calculation if DOB is entered
                        viewModel.calculateAge(viewModel.passwordOrDob)?.let { age ->
                            Text(
                                text = "Age: $age yrs",
                                color = ScholarisPrimary,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.SemiBold,
                                modifier = Modifier.padding(top = 4.dp, start = 4.dp)
                            )
                        }
                    }

                    Spacer(modifier = Modifier.height(8.dp))

                    // Remember Me & Forgot Password Row
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier.clickable { viewModel.rememberMe = !viewModel.rememberMe }
                        ) {
                            Checkbox(
                                checked = viewModel.rememberMe,
                                onCheckedChange = { viewModel.rememberMe = it },
                                colors = CheckboxDefaults.colors(checkedColor = ScholarisPrimary)
                            )
                            Text(
                                text = "Remember me",
                                fontSize = 13.sp,
                                color = ScholarisTextSecondary
                            )
                        }

                        Text(
                            text = "Forgot password?",
                            color = ScholarisPrimary,
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Medium,
                            modifier = Modifier.clickable {
                                viewModel.showForgotPasswordDialog = true
                            }
                        )
                    }

                    // Error Banner
                    AnimatedVisibility(
                        visible = viewModel.errorMessage != null,
                        enter = fadeIn(),
                        exit = fadeOut()
                    ) {
                        viewModel.errorMessage?.let { err ->
                            Text(
                                text = err,
                                color = ScholarisError,
                                fontSize = 13.sp,
                                textAlign = TextAlign.Center,
                                modifier = Modifier.padding(top = 12.dp)
                            )
                        }
                    }

                    Spacer(modifier = Modifier.height(20.dp))

                    // Primary 54dp Sign In Button with Press Scale Animation
                    Button(
                        onClick = {
                            focusManager.clearFocus()
                            viewModel.login(onSignInSuccess)
                        },
                        enabled = !viewModel.isLoading,
                        shape = RoundedCornerShape(14.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = ScholarisPrimary,
                            contentColor = Color.White
                        ),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(ScholarisButtonHeight)
                            .bounceClick {
                                focusManager.clearFocus()
                                viewModel.login(onSignInSuccess)
                            }
                    ) {
                        if (viewModel.isLoading) {
                            CircularProgressIndicator(
                                color = Color.White,
                                modifier = Modifier.size(24.dp),
                                strokeWidth = 2.dp
                            )
                        } else {
                            Text(
                                text = "Sign In",
                                fontSize = 16.sp,
                                fontWeight = FontWeight.Bold
                            )
                        }
                    }
                }
            }

            Spacer(modifier = Modifier.height(24.dp))

            // Create Account Link
            Row(
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "Don't have an account? ",
                    color = ScholarisTextSecondary,
                    fontSize = 14.sp
                )
                Text(
                    text = "Create account",
                    color = ScholarisPrimary,
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Bold,
                    modifier = Modifier.clickable { onNavigateToCreateAccount() }
                )
            }
        }

        // DatePicker Dialog
        if (viewModel.showDatePicker) {
            ScholarisDatePickerDialog(
                onDateSelected = { dateStr ->
                    viewModel.passwordOrDob = dateStr
                    viewModel.clearErrors()
                },
                onDismiss = { viewModel.showDatePicker = false }
            )
        }

        // 2FA Verification Dialog
        if (viewModel.requiresTwoFactor) {
            AlertDialog(
                onDismissRequest = { /* Require code */ },
                title = { Text("Two-Step Verification", fontWeight = FontWeight.Bold) },
                text = {
                    Column {
                        Text(
                            text = "Enter the 6-digit verification code sent to your registered email or phone.",
                            fontSize = 14.sp,
                            color = ScholarisTextSecondary
                        )
                        Spacer(modifier = Modifier.height(16.dp))
                        OutlinedTextField(
                            value = viewModel.twoFactorCode,
                            onValueChange = { viewModel.twoFactorCode = it },
                            label = { Text("6-Digit Code") },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedBorderColor = ScholarisPrimary,
                                unfocusedBorderColor = ScholarisBorder
                            ),
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.fillMaxWidth()
                        )
                        viewModel.twoFactorError?.let { err ->
                            Text(
                                text = err,
                                color = ScholarisError,
                                fontSize = 12.sp,
                                modifier = Modifier.padding(top = 8.dp)
                            )
                        }
                    }
                },
                confirmButton = {
                    Button(
                        onClick = { viewModel.submitTwoFactorCode(onSignInSuccess) },
                        enabled = !viewModel.is2FaLoading,
                        colors = ButtonDefaults.buttonColors(containerColor = ScholarisPrimary)
                    ) {
                        if (viewModel.is2FaLoading) {
                            CircularProgressIndicator(
                                color = Color.White,
                                modifier = Modifier.size(18.dp),
                                strokeWidth = 2.dp
                            )
                        } else {
                            Text("Verify Code")
                        }
                    }
                },
                dismissButton = {
                    TextButton(onClick = { viewModel.requiresTwoFactor = false }) {
                        Text("Cancel", color = ScholarisTextSecondary)
                    }
                }
            )
        }

        // Forgot Password Dialog
        if (viewModel.showForgotPasswordDialog) {
            AlertDialog(
                onDismissRequest = { viewModel.showForgotPasswordDialog = false },
                title = { Text("Reset Password", fontWeight = FontWeight.Bold) },
                text = {
                    Text(
                        text = "You can reset your password using your registered email address or contact your institutional department administrator.",
                        fontSize = 14.sp,
                        color = ScholarisTextSecondary
                    )
                },
                confirmButton = {
                    TextButton(onClick = { viewModel.showForgotPasswordDialog = false }) {
                        Text("OK", color = ScholarisPrimary)
                    }
                }
            )
        }
    }
}

@Composable
fun RoleTabSelector(
    selectedTab: String,
    onTabSelected: (String) -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .background(ScholarisBackground, shape = RoundedCornerShape(12.dp))
            .border(1.dp, ScholarisBorder, shape = RoundedCornerShape(12.dp))
            .padding(4.dp)
    ) {
        val isStudent = selectedTab == "student"
        Box(
            modifier = Modifier
                .weight(1f)
                .height(42.dp)
                .background(
                    color = if (isStudent) ScholarisPrimary else Color.Transparent,
                    shape = RoundedCornerShape(8.dp)
                )
                .clickable { onTabSelected("student") },
            contentAlignment = Alignment.Center
        ) {
            Text(
                text = "Student",
                color = if (isStudent) Color.White else ScholarisTextSecondary,
                fontWeight = if (isStudent) FontWeight.Bold else FontWeight.Medium,
                fontSize = 14.sp
            )
        }

        val isFacultyAdmin = selectedTab == "faculty_admin"
        Box(
            modifier = Modifier
                .weight(1f)
                .height(42.dp)
                .background(
                    color = if (isFacultyAdmin) ScholarisPrimary else Color.Transparent,
                    shape = RoundedCornerShape(8.dp)
                )
                .clickable { onTabSelected("faculty_admin") },
            contentAlignment = Alignment.Center
        ) {
            Text(
                text = "Teacher / Admin",
                color = if (isFacultyAdmin) Color.White else ScholarisTextSecondary,
                fontWeight = if (isFacultyAdmin) FontWeight.Bold else FontWeight.Medium,
                fontSize = 14.sp
            )
        }
    }
}
