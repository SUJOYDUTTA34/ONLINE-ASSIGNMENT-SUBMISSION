package edu.scholaris.portal.ui.screens.auth

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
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
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MenuAnchorType
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import edu.scholaris.portal.ui.animation.bounceClick
import edu.scholaris.portal.ui.components.PasswordStrengthMeter
import edu.scholaris.portal.ui.components.ScholarisDatePickerDialog
import edu.scholaris.portal.ui.components.ScholarisLogoHeader
import edu.scholaris.portal.ui.theme.ScholarisBackground
import edu.scholaris.portal.ui.theme.ScholarisBorder
import edu.scholaris.portal.ui.theme.ScholarisButtonHeight
import edu.scholaris.portal.ui.theme.ScholarisCardBorder
import edu.scholaris.portal.ui.theme.ScholarisError
import edu.scholaris.portal.ui.theme.ScholarisPrimary
import edu.scholaris.portal.ui.theme.ScholarisSuccess
import edu.scholaris.portal.ui.theme.ScholarisSuccessDark
import edu.scholaris.portal.ui.theme.ScholarisSurface
import edu.scholaris.portal.ui.theme.ScholarisTextPrimary
import edu.scholaris.portal.ui.theme.ScholarisTextSecondary

@Composable
fun CreateAccountScreen(
    viewModel: CreateAccountViewModel,
    onNavigateToSignIn: () -> Unit,
    onRegistrationSuccess: () -> Unit
) {
    var showReceiptModal by remember { mutableStateOf(false) }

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
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            // Header Bar with Back Button & Official Logo
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                IconButton(onClick = {
                    if (viewModel.currentStep == 2) {
                        viewModel.goToPreviousStep()
                    } else {
                        onNavigateToSignIn()
                    }
                }) {
                    Icon(
                        Icons.Default.ArrowBack,
                        contentDescription = "Back",
                        tint = ScholarisPrimary
                    )
                }

                ScholarisLogoHeader(size = 48.dp)

                Text(
                    text = "Step ${viewModel.currentStep} of 2",
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Bold,
                    color = ScholarisPrimary
                )
            }

            Spacer(modifier = Modifier.height(16.dp))

            // Animated Stepper Progress Bar
            StepperIndicator(currentStep = viewModel.currentStep)

            Spacer(modifier = Modifier.height(20.dp))

            Text(
                text = if (viewModel.currentStep == 1) "Create Your Account" else "Academic & Security Profile",
                fontSize = 24.sp,
                fontWeight = FontWeight.Bold,
                color = ScholarisTextPrimary
            )

            Text(
                text = if (viewModel.currentStep == 1) "Enter your personal contact details" else "Select your department, institutional ID, and password",
                fontSize = 13.sp,
                color = ScholarisTextSecondary,
                modifier = Modifier.padding(top = 4.dp, bottom = 20.dp)
            )

            // Animated Stepper Content Box
            Surface(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(20.dp),
                color = ScholarisSurface,
                shadowElevation = 2.dp,
                border = androidx.compose.foundation.BorderStroke(1.dp, ScholarisCardBorder)
            ) {
                Column(
                    modifier = Modifier.padding(20.dp)
                ) {
                    AnimatedContent(
                        targetState = viewModel.currentStep,
                        transitionSpec = {
                            if (targetState > initialState) {
                                slideInHorizontally { width -> width } + fadeIn() togetherWith
                                        slideOutHorizontally { width -> -width } + fadeOut()
                            } else {
                                slideInHorizontally { width -> -width } + fadeIn() togetherWith
                                        slideOutHorizontally { width -> width } + fadeOut()
                            }
                        },
                        label = "RegistrationStepperTransition"
                    ) { step ->
                        if (step == 1) {
                            Step1Form(viewModel = viewModel)
                        } else {
                            Step2Form(
                                viewModel = viewModel,
                                onComplete = {
                                    viewModel.completeRegistration {
                                        showReceiptModal = true
                                    }
                                }
                            )
                        }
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
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(top = 16.dp)
                            )
                        }
                    }

                    Spacer(modifier = Modifier.height(24.dp))

                    // Action Navigation Buttons
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        if (viewModel.currentStep == 2) {
                            OutlinedButton(
                                onClick = { viewModel.goToPreviousStep() },
                                shape = RoundedCornerShape(14.dp),
                                modifier = Modifier
                                    .weight(1f)
                                    .height(ScholarisButtonHeight)
                            ) {
                                Text("Back", color = ScholarisPrimary)
                            }
                        }

                        Button(
                            onClick = {
                                if (viewModel.currentStep == 1) {
                                    viewModel.goToNextStep()
                                } else {
                                    viewModel.completeRegistration {
                                        showReceiptModal = true
                                    }
                                }
                            },
                            enabled = !viewModel.isSubmitting,
                            shape = RoundedCornerShape(14.dp),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = ScholarisPrimary,
                                contentColor = Color.White
                            ),
                            modifier = Modifier
                                .weight(1f)
                                .height(ScholarisButtonHeight)
                                .bounceClick {
                                    if (viewModel.currentStep == 1) {
                                        viewModel.goToNextStep()
                                    } else {
                                        viewModel.completeRegistration {
                                            showReceiptModal = true
                                        }
                                    }
                                }
                        ) {
                            if (viewModel.isSubmitting) {
                                CircularProgressIndicator(
                                    color = Color.White,
                                    modifier = Modifier.size(22.dp),
                                    strokeWidth = 2.dp
                                )
                            } else {
                                Text(
                                    text = if (viewModel.currentStep == 1) "Next Step" else "Complete Registration",
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 15.sp
                                )
                            }
                        }
                    }
                }
            }

            Spacer(modifier = Modifier.height(24.dp))

            // Sign In Link
            Row(
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "Already have an account? ",
                    color = ScholarisTextSecondary,
                    fontSize = 14.sp
                )
                Text(
                    text = "Sign in",
                    color = ScholarisPrimary,
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Bold,
                    modifier = Modifier.clickable { onNavigateToSignIn() }
                )
            }
        }

        // DatePicker Dialog for DOB
        if (viewModel.showDatePicker) {
            ScholarisDatePickerDialog(
                onDateSelected = { dateStr ->
                    viewModel.dob = dateStr
                    viewModel.errorMessage = null
                },
                onDismiss = { viewModel.showDatePicker = false }
            )
        }

        // Registration Success Receipt Dialog
        if (showReceiptModal && viewModel.registeredInfo != null) {
            val receipt = viewModel.registeredInfo!!
            AlertDialog(
                onDismissRequest = { /* Require user click done */ },
                icon = {
                    Icon(
                        Icons.Default.CheckCircle,
                        contentDescription = null,
                        tint = ScholarisSuccessDark,
                        modifier = Modifier.size(40.dp)
                    )
                },
                title = {
                    Text(
                        text = "Account Created Successfully!",
                        fontWeight = FontWeight.Bold,
                        fontSize = 18.sp,
                        textAlign = TextAlign.Center
                    )
                },
                text = {
                    Column(modifier = Modifier.fillMaxWidth()) {
                        Text(
                            text = "Welcome to Scholaris portal. Your account details:",
                            fontSize = 13.sp,
                            color = ScholarisTextSecondary
                        )

                        Spacer(modifier = Modifier.height(14.dp))

                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .background(ScholarisSuccess, shape = RoundedCornerShape(12.dp))
                                .padding(16.dp)
                        ) {
                            Column {
                                Text(text = "Name: ${receipt.name}", fontWeight = FontWeight.Bold, color = ScholarisSuccessDark)
                                Text(text = "Role: ${receipt.role}", fontSize = 13.sp, color = ScholarisSuccessDark)
                                Text(text = "Institutional ID: ${receipt.idNumber}", fontSize = 13.sp, fontWeight = FontWeight.Bold, color = ScholarisSuccessDark)
                                Text(text = "Department: ${receipt.department}", fontSize = 12.sp, color = ScholarisSuccessDark)
                            }
                        }
                    }
                },
                confirmButton = {
                    Button(
                        onClick = {
                            showReceiptModal = false
                            onRegistrationSuccess()
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = ScholarisPrimary)
                    ) {
                        Text("Go to Portal Dashboard")
                    }
                }
            )
        }
    }
}

@Composable
fun Step1Form(viewModel: CreateAccountViewModel) {
    Column {
        Text(
            text = "Select Account Role",
            fontSize = 13.sp,
            fontWeight = FontWeight.SemiBold,
            color = ScholarisTextSecondary,
            modifier = Modifier.padding(bottom = 8.dp)
        )

        RoleTabSelector(
            selectedTab = if (viewModel.selectedRole == "student") "student" else "faculty_admin",
            onTabSelected = {
                viewModel.selectedRole = if (it == "student") "student" else "faculty"
                viewModel.generateDefaultInstitutionalId()
            }
        )

        Spacer(modifier = Modifier.height(16.dp))

        // Full Name
        OutlinedTextField(
            value = viewModel.name,
            onValueChange = { viewModel.name = it },
            label = { Text("Full Name") },
            leadingIcon = { Icon(Icons.Default.Person, contentDescription = null, tint = ScholarisPrimary) },
            singleLine = true,
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Next),
            colors = OutlinedTextFieldDefaults.colors(
                focusedBorderColor = ScholarisPrimary,
                unfocusedBorderColor = ScholarisBorder
            ),
            shape = RoundedCornerShape(12.dp),
            modifier = Modifier.fillMaxWidth()
        )

        Spacer(modifier = Modifier.height(14.dp))

        // Email
        OutlinedTextField(
            value = viewModel.email,
            onValueChange = { viewModel.email = it },
            label = { Text("Email Address") },
            leadingIcon = { Icon(Icons.Default.Email, contentDescription = null, tint = ScholarisPrimary) },
            singleLine = true,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, imeAction = ImeAction.Next),
            colors = OutlinedTextFieldDefaults.colors(
                focusedBorderColor = ScholarisPrimary,
                unfocusedBorderColor = ScholarisBorder
            ),
            shape = RoundedCornerShape(12.dp),
            modifier = Modifier.fillMaxWidth()
        )

        Spacer(modifier = Modifier.height(14.dp))

        // Date of Birth (DOB) Field with DatePicker Button
        Column(modifier = Modifier.fillMaxWidth()) {
            OutlinedTextField(
                value = viewModel.dob,
                onValueChange = { viewModel.dob = it },
                label = { Text("Date of Birth (YYYY-MM-DD)") },
                placeholder = { Text("e.g. 2004-05-15") },
                leadingIcon = { Icon(Icons.Default.CalendarMonth, contentDescription = null, tint = ScholarisPrimary) },
                trailingIcon = {
                    IconButton(onClick = { viewModel.showDatePicker = true }) {
                        Icon(Icons.Default.CalendarMonth, contentDescription = "Pick Date", tint = ScholarisPrimary)
                    }
                },
                singleLine = true,
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = ScholarisPrimary,
                    unfocusedBorderColor = ScholarisBorder
                ),
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.fillMaxWidth()
            )

            viewModel.calculateAge(viewModel.dob)?.let { age ->
                Text(
                    text = "Age: $age yrs",
                    color = ScholarisPrimary,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                    modifier = Modifier.padding(top = 4.dp, start = 4.dp)
                )
            }
        }

        Spacer(modifier = Modifier.height(14.dp))

        // Mobile Phone Number (+91 10-digit format)
        OutlinedTextField(
            value = viewModel.phone,
            onValueChange = { viewModel.phone = it },
            label = { Text("Mobile Phone Number (+91)") },
            placeholder = { Text("e.g. 9876543210") },
            leadingIcon = { Icon(Icons.Default.Phone, contentDescription = null, tint = ScholarisPrimary) },
            singleLine = true,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone, imeAction = ImeAction.Done),
            colors = OutlinedTextFieldDefaults.colors(
                focusedBorderColor = ScholarisPrimary,
                unfocusedBorderColor = ScholarisBorder
            ),
            shape = RoundedCornerShape(12.dp),
            modifier = Modifier.fillMaxWidth()
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun Step2Form(
    viewModel: CreateAccountViewModel,
    onComplete: () -> Unit
) {
    var deptExpanded by remember { mutableStateOf(false) }
    var semExpanded by remember { mutableStateOf(false) }

    Column {
        // Institutional ID Field
        val idLabel = if (viewModel.selectedRole == "student") "Student ID Number" else "Employee / Faculty ID"
        OutlinedTextField(
            value = viewModel.identifier,
            onValueChange = { viewModel.identifier = it },
            label = { Text(idLabel) },
            leadingIcon = { Icon(Icons.Default.Badge, contentDescription = null, tint = ScholarisPrimary) },
            trailingIcon = {
                IconButton(onClick = { viewModel.generateDefaultInstitutionalId() }) {
                    Icon(Icons.Default.Refresh, contentDescription = "Regenerate ID", tint = ScholarisPrimary)
                }
            },
            singleLine = true,
            colors = OutlinedTextFieldDefaults.colors(
                focusedBorderColor = ScholarisPrimary,
                unfocusedBorderColor = ScholarisBorder
            ),
            shape = RoundedCornerShape(12.dp),
            modifier = Modifier.fillMaxWidth()
        )

        Spacer(modifier = Modifier.height(14.dp))

        // Department Selection Dropdown
        Text(
            text = "Department",
            fontSize = 12.sp,
            fontWeight = FontWeight.SemiBold,
            color = ScholarisTextSecondary,
            modifier = Modifier.padding(bottom = 4.dp)
        )

        ExposedDropdownMenuBox(
            expanded = deptExpanded,
            onExpandedChange = { deptExpanded = !deptExpanded }
        ) {
            OutlinedTextField(
                value = viewModel.selectedDepartmentName,
                onValueChange = {},
                readOnly = true,
                trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = deptExpanded) },
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = ScholarisPrimary,
                    unfocusedBorderColor = ScholarisBorder
                ),
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .menuAnchor(type = MenuAnchorType.PrimaryNotEditable)
            )

            ExposedDropdownMenu(
                expanded = deptExpanded,
                onDismissRequest = { deptExpanded = false }
            ) {
                if (viewModel.departments.isEmpty()) {
                    DropdownMenuItem(
                        text = { Text("Computer Science Department") },
                        onClick = {
                            viewModel.selectedDepartmentId = "dept-1"
                            viewModel.selectedDepartmentName = "Computer Science Department"
                            deptExpanded = false
                        }
                    )
                } else {
                    viewModel.departments.forEach { dept ->
                        DropdownMenuItem(
                            text = { Text(dept.name) },
                            onClick = {
                                viewModel.selectedDepartmentId = dept.id
                                viewModel.selectedDepartmentName = dept.name
                                deptExpanded = false
                            }
                        )
                    }
                }
            }
        }

        Spacer(modifier = Modifier.height(14.dp))

        if (viewModel.selectedRole == "student") {
            // Semester Selector Dropdown (1 to 8)
            Text(
                text = "Semester",
                fontSize = 12.sp,
                fontWeight = FontWeight.SemiBold,
                color = ScholarisTextSecondary,
                modifier = Modifier.padding(bottom = 4.dp)
            )

            ExposedDropdownMenuBox(
                expanded = semExpanded,
                onExpandedChange = { semExpanded = !semExpanded }
            ) {
                OutlinedTextField(
                    value = "Semester ${viewModel.semester}",
                    onValueChange = {},
                    readOnly = true,
                    trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = semExpanded) },
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = ScholarisPrimary,
                        unfocusedBorderColor = ScholarisBorder
                    ),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .menuAnchor(type = MenuAnchorType.PrimaryNotEditable)
                )

                ExposedDropdownMenu(
                    expanded = semExpanded,
                    onDismissRequest = { semExpanded = false }
                ) {
                    (1..8).forEach { sem ->
                        DropdownMenuItem(
                            text = { Text("Semester $sem") },
                            onClick = {
                                viewModel.semester = sem
                                semExpanded = false
                            }
                        )
                    }
                }
            }
        } else {
            // Faculty Invite Code
            OutlinedTextField(
                value = viewModel.facultyInviteCode,
                onValueChange = { viewModel.facultyInviteCode = it },
                label = { Text("Faculty Invite Code (Required)") },
                placeholder = { Text("e.g. FAC-INV-9921") },
                leadingIcon = { Icon(Icons.Default.Key, contentDescription = null, tint = ScholarisPrimary) },
                singleLine = true,
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = ScholarisPrimary,
                    unfocusedBorderColor = ScholarisBorder
                ),
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.fillMaxWidth()
            )
        }

        Spacer(modifier = Modifier.height(14.dp))

        // Password & Confirm Password Row with Strong Password Generator
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = "Account Security",
                fontSize = 13.sp,
                fontWeight = FontWeight.Bold,
                color = ScholarisTextPrimary
            )

            TextButton(onClick = { viewModel.generateStrongPassword() }) {
                Icon(Icons.Default.AutoAwesome, contentDescription = null, tint = ScholarisPrimary, modifier = Modifier.size(16.dp))
                Spacer(modifier = Modifier.width(4.dp))
                Text("Generate Strong Password", fontSize = 12.sp, color = ScholarisPrimary)
            }
        }

        // Password Input
        OutlinedTextField(
            value = viewModel.password,
            onValueChange = { viewModel.password = it },
            label = { Text("Password (min 8 chars)") },
            leadingIcon = { Icon(Icons.Default.Lock, contentDescription = null, tint = ScholarisPrimary) },
            trailingIcon = {
                IconButton(onClick = { viewModel.passwordVisible = !viewModel.passwordVisible }) {
                    Icon(
                        imageVector = if (viewModel.passwordVisible) Icons.Default.VisibilityOff else Icons.Default.Visibility,
                        contentDescription = null,
                        tint = ScholarisTextSecondary
                    )
                }
            },
            singleLine = true,
            visualTransformation = if (viewModel.passwordVisible) VisualTransformation.None else PasswordVisualTransformation(),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Next),
            colors = OutlinedTextFieldDefaults.colors(
                focusedBorderColor = ScholarisPrimary,
                unfocusedBorderColor = ScholarisBorder
            ),
            shape = RoundedCornerShape(12.dp),
            modifier = Modifier.fillMaxWidth()
        )

        // Password Strength Meter
        PasswordStrengthMeter(
            password = viewModel.password,
            modifier = Modifier.padding(top = 10.dp)
        )

        Spacer(modifier = Modifier.height(14.dp))

        // Confirm Password Input
        OutlinedTextField(
            value = viewModel.confirmPassword,
            onValueChange = { viewModel.confirmPassword = it },
            label = { Text("Confirm Password") },
            leadingIcon = { Icon(Icons.Default.Lock, contentDescription = null, tint = ScholarisPrimary) },
            trailingIcon = {
                IconButton(onClick = { viewModel.confirmPasswordVisible = !viewModel.confirmPasswordVisible }) {
                    Icon(
                        imageVector = if (viewModel.confirmPasswordVisible) Icons.Default.VisibilityOff else Icons.Default.Visibility,
                        contentDescription = null,
                        tint = ScholarisTextSecondary
                    )
                }
            },
            singleLine = true,
            visualTransformation = if (viewModel.confirmPasswordVisible) VisualTransformation.None else PasswordVisualTransformation(),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Done),
            colors = OutlinedTextFieldDefaults.colors(
                focusedBorderColor = ScholarisPrimary,
                unfocusedBorderColor = ScholarisBorder
            ),
            shape = RoundedCornerShape(12.dp),
            modifier = Modifier.fillMaxWidth()
        )
    }
}

@Composable
fun StepperIndicator(currentStep: Int) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.Center,
        verticalAlignment = Alignment.CenterVertically
    ) {
        StepCircle(stepNumber = 1, isActive = true, isCompleted = currentStep > 1)
        Box(
            modifier = Modifier
                .width(60.dp)
                .height(3.dp)
                .background(if (currentStep > 1) ScholarisPrimary else ScholarisBorder)
        )
        StepCircle(stepNumber = 2, isActive = currentStep == 2, isCompleted = false)
    }
}

@Composable
fun StepCircle(stepNumber: Int, isActive: Boolean, isCompleted: Boolean) {
    Box(
        modifier = Modifier
            .size(32.dp)
            .background(
                color = if (isActive || isCompleted) ScholarisPrimary else ScholarisBorder,
                shape = CircleShape
            ),
        contentAlignment = Alignment.Center
    ) {
        Text(
            text = stepNumber.toString(),
            color = Color.White,
            fontWeight = FontWeight.Bold,
            fontSize = 14.sp
        )
    }
}
