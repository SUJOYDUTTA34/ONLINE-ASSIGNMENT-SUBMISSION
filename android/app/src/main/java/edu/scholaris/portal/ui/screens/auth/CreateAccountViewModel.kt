package edu.scholaris.portal.ui.screens.auth

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import edu.scholaris.portal.data.api.DepartmentDto
import edu.scholaris.portal.data.api.RegisterUserRequest
import edu.scholaris.portal.data.repository.AuthRepository
import edu.scholaris.portal.data.repository.PortalRepository
import kotlinx.coroutines.launch
import java.util.UUID

class CreateAccountViewModel(
    private val authRepository: AuthRepository,
    private val portalRepository: PortalRepository
) : ViewModel() {

    var currentStep by mutableStateOf(1) // Step 1 or Step 2

    // Step 1 State
    var name by mutableStateOf("")
    var email by mutableStateOf("")
    var password by mutableStateOf("")
    var passwordVisible by mutableStateOf(false)
    var selectedRole by mutableStateOf("student") // "student" or "faculty"

    // Step 2 State
    var departments by mutableStateOf<List<DepartmentDto>>(emptyList())
    var selectedDepartmentId by mutableStateOf("dept-1")
    var selectedDepartmentName by mutableStateOf("Computer Science Department")
    var studentIdNumber by mutableStateOf("")
    var facultyInviteCode by mutableStateOf("")

    var isLoadingDepartments by mutableStateOf(false)
    var isSubmitting by mutableStateOf(false)
    var errorMessage by mutableStateOf<String?>(null)

    init {
        loadDepartments()
    }

    fun loadDepartments() {
        isLoadingDepartments = true
        viewModelScope.launch {
            val result = portalRepository.getBootstrapData()
            isLoadingDepartments = false
            result.onSuccess { data ->
                if (data.departments.isNotEmpty()) {
                    departments = data.departments
                    selectedDepartmentId = data.departments.first().id
                    selectedDepartmentName = data.departments.first().name
                }
            }
        }
    }

    fun validateStep1(): Boolean {
        if (name.isBlank()) {
            errorMessage = "Please enter your full name."
            return false
        }
        if (email.isBlank() || !email.contains("@")) {
            errorMessage = "Please enter a valid email address."
            return false
        }
        if (password.length < 6) {
            errorMessage = "Password must be at least 6 characters."
            return false
        }
        errorMessage = null
        return true
    }

    fun goToNextStep() {
        if (validateStep1()) {
            currentStep = 2
        }
    }

    fun goToPreviousStep() {
        errorMessage = null
        currentStep = 1
    }

    fun completeRegistration(onSuccess: () -> Unit) {
        if (selectedRole == "student" && studentIdNumber.isBlank()) {
            errorMessage = "Please enter your Student ID number."
            return
        }
        if (selectedRole == "faculty" && facultyInviteCode.isBlank()) {
            errorMessage = "Faculty Invite Code is required for Faculty registration."
            return
        }

        isSubmitting = true
        errorMessage = null

        val userId = "usr-${UUID.randomUUID()}"
        val request = RegisterUserRequest(
            id = userId,
            name = name.trim(),
            email = email.trim(),
            password = password.trim(),
            role = selectedRole,
            departmentId = selectedDepartmentId,
            studentIdNumber = if (selectedRole == "student") studentIdNumber.trim() else null,
            facultyInviteCode = if (selectedRole == "faculty") facultyInviteCode.trim().uppercase() else null
        )

        viewModelScope.launch {
            val result = authRepository.registerUser(request)
            isSubmitting = false
            result.onSuccess { resp ->
                if (resp.success && authRepository.isLoggedIn()) {
                    onSuccess()
                } else {
                    errorMessage = resp.error ?: "Registration failed."
                }
            }.onFailure { ex ->
                errorMessage = ex.message ?: "Network error completing registration."
            }
        }
    }
}
