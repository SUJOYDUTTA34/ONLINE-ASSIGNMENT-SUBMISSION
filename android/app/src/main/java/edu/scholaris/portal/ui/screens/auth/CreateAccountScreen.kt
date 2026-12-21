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
import androidx.compose.material.icons.filled.Badge
import androidx.compose.material.icons.filled.Email
import androidx.compose.material.icons.filled.Key
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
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
fun CreateAccountScreen(
    viewModel: CreateAccountViewModel,
    onNavigateToSignIn: () -> Unit,
    onRegistrationSuccess: () -> Unit
) {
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
            // Header with Back Button
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 16.dp),
                verticalAlignment = Alignment.CenterVertically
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
                Spacer(modifier = Modifier.weight(1f))
                Text(
                    text = "Step ${viewModel.currentStep} of 2",
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Bold,
                    color = ScholarisPrimary
                )
            }

            Spacer(modifier = Modifier.height(16.dp))

            // Animated Stepper Indicator Bar
            StepperIndicator(currentStep = viewModel.currentStep)

            Spacer(modifier = Modifier.height(24.dp))

            Text(
                text = if (viewModel.currentStep == 1) "Create Your Account" else "Academic Profile",
                fontSize = 26.sp,
                fontWeight = FontWeight.Bold,
                color = ScholarisTextPrimary
            )

            Text(
                text = if (viewModel.currentStep == 1) "Enter your basic account information" else "Select your department and institutional details",
                fontSize = 14.sp,
                color = ScholarisTextSecondary,
                modifier = Modifier.padding(top = 4.dp, bottom = 24.dp)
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
                    modifier = Modifier.padding(24.dp)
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
                                onComplete = { viewModel.completeRegistration(onRegistrationSuccess) }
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

                    // Navigation Action Buttons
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
                                    viewModel.completeRegistration(onRegistrationSuccess)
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
                        ) {
                            if (viewModel.isSubmitting) {
                                CircularProgressIndicator(
                                    color = Color.White,
                                    modifier = Modifier.size(22.dp),
                                    strokeWidth = 2.dp
                                )
                            } else {
                                Text(
                                    text = if (viewModel.currentStep == 1) "Next Step" else "Create Account",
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

        RoleSelector(
            selectedRole = viewModel.selectedRole,
            onRoleSelected = { viewModel.selectedRole = it }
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

        // Password
        OutlinedTextField(
            value = viewModel.password,
            onValueChange = { viewModel.password = it },
            label = { Text("Password (min 6 chars)") },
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

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun Step2Form(
    viewModel: CreateAccountViewModel,
    onComplete: () -> Unit
) {
    var expanded by remember { mutableStateOf(false) }

    Column {
        Text(
            text = "Department",
            fontSize = 13.sp,
            fontWeight = FontWeight.SemiBold,
            color = ScholarisTextSecondary,
            modifier = Modifier.padding(bottom = 6.dp)
        )

        ExposedDropdownMenuBox(
            expanded = expanded,
            onExpandedChange = { expanded = !expanded }
        ) {
            OutlinedTextField(
                value = viewModel.selectedDepartmentName,
                onValueChange = {},
                readOnly = true,
                trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = expanded) },
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = ScholarisPrimary,
                    unfocusedBorderColor = ScholarisBorder
                ),
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .menuAnchor()
            )

            ExposedDropdownMenu(
                expanded = expanded,
                onDismissRequest = { expanded = false }
            ) {
                if (viewModel.departments.isEmpty()) {
                    DropdownMenuItem(
                        text = { Text("Computer Science Department") },
                        onClick = {
                            viewModel.selectedDepartmentId = "dept-1"
                            viewModel.selectedDepartmentName = "Computer Science Department"
                            expanded = false
                        }
                    )
                } else {
                    viewModel.departments.forEach { dept ->
                        DropdownMenuItem(
                            text = { Text(dept.name) },
                            onClick = {
                                viewModel.selectedDepartmentId = dept.id
                                viewModel.selectedDepartmentName = dept.name
                                expanded = false
                            }
                        )
                    }
                }
            }
        }

        Spacer(modifier = Modifier.height(16.dp))

        if (viewModel.selectedRole == "student") {
            // Student ID Number
            OutlinedTextField(
                value = viewModel.studentIdNumber,
                onValueChange = { viewModel.studentIdNumber = it },
                label = { Text("Student ID Number") },
                placeholder = { Text("e.g. STU-2025-8842") },
                leadingIcon = { Icon(Icons.Default.Badge, contentDescription = null, tint = ScholarisPrimary) },
                singleLine = true,
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = ScholarisPrimary,
                    unfocusedBorderColor = ScholarisBorder
                ),
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.fillMaxWidth()
            )
        } else {
            // Faculty Invite Code
            OutlinedTextField(
                value = viewModel.facultyInviteCode,
                onValueChange = { viewModel.facultyInviteCode = it },
                label = { Text("Faculty Invite Code") },
                placeholder = { Text("e.g. FAC-INV-9921") },
                leadingIcon = { Icon(Icons.Default.Key, contentDescription = null, tint = ScholarisPrimary) },
                singleLine = true,
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = ScholarisPrimary,
                    unfocusedBorderColor = ScholarisBorder
                ),
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.fillMaxWidth()
            )
        }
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
