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
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale
import java.util.UUID
import kotlin.random.Random

data class RegisteredReceiptInfo(
    val name: String,
    val email: String,
    val role: String,
    val idNumber: String,
    val department: String
)

class CreateAccountViewModel(
    private val authRepository: AuthRepository,
    private val portalRepository: PortalRepository
) : ViewModel() {

    var currentStep by mutableStateOf(1) // Step 1 or Step 2

    // Step 1 State
    var name by mutableStateOf("")
    var email by mutableStateOf("")
    var dob by mutableStateOf("")
    var phone by mutableStateOf("")
    var showDatePicker by mutableStateOf(false)
    var selectedRole by mutableStateOf("student") // "student" or "faculty"

    // Step 2 State
    var identifier by mutableStateOf("")
    var departments by mutableStateOf<List<DepartmentDto>>(emptyList())
    var selectedDepartmentId by mutableStateOf("dept-1")
    var selectedDepartmentName by mutableStateOf("Computer Science Department")
    var semester by mutableStateOf(1)
    var facultyInviteCode by mutableStateOf("")
    var password by mutableStateOf("")
    var confirmPassword by mutableStateOf("")
    var passwordVisible by mutableStateOf(false)
    var confirmPasswordVisible by mutableStateOf(false)

    var isLoadingDepartments by mutableStateOf(false)
    var isSubmitting by mutableStateOf(false)
    var errorMessage by mutableStateOf<String?>(null)

    // Registration Receipt Dialog
    var registeredInfo by mutableStateOf<RegisteredReceiptInfo?>(null)

    init {
        loadDepartments()
        generateDefaultInstitutionalId()
    }

    fun generateDefaultInstitutionalId() {
        val prefix = if (selectedRole == "student") "STU" else "FAC"
        val year = Calendar.getInstance().get(Calendar.YEAR)
        val rand = Random.nextInt(1000, 9999)
        identifier = "$prefix-$year-$rand"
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

    fun generateStrongPassword() {
        val chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*"
        val pass = (1..12).map { chars[Random.nextInt(chars.length)] }.joinToString("")
        password = pass
        confirmPassword = pass
        passwordVisible = true
        confirmPasswordVisible = true
    }

    fun calculateAge(dobString: String): Int? {
        if (dobString.isBlank() || !Regex("^\\d{4}-\\d{2}-\\d{2}$").matches(dobString.trim())) return null
        return try {
            val sdf = SimpleDateFormat("yyyy-MM-dd", Locale.US)
            val birthDate = sdf.parse(dobString.trim()) ?: return null
            val dobCal = Calendar.getInstance().apply { time = birthDate }
            val today = Calendar.getInstance()
            var age = today.get(Calendar.YEAR) - dobCal.get(Calendar.YEAR)
            if (today.get(Calendar.DAY_OF_YEAR) < dobCal.get(Calendar.DAY_OF_YEAR)) {
                age--
            }
            if (age in 1..120) age else null
        } catch (e: Exception) {
            null
        }
    }

    fun validateStep1(): Boolean {
        if (name.isBlank() || name.trim().length < 2) {
            errorMessage = "Please enter your full name."
            return false
        }
        if (email.isBlank() || !email.contains("@")) {
            errorMessage = "Please enter a valid email address."
            return false
        }
        if (dob.isBlank() || !Regex("^\\d{4}-\\d{2}-\\d{2}$").matches(dob.trim())) {
            errorMessage = "Please select a valid Date of Birth (YYYY-MM-DD)."
            return false
        }
        val phoneDigits = phone.replace(Regex("\\D"), "")
        if (phoneDigits.isNotEmpty() && phoneDigits.length != 10) {
            errorMessage = "Mobile number must be 10 digits or left blank."
            return false
        }
        errorMessage = null
        return true
    }

    fun goToNextStep() {
        if (validateStep1()) {
            if (identifier.isBlank()) {
                generateDefaultInstitutionalId()
            }
            currentStep = 2
        }
    }

    fun goToPreviousStep() {
        errorMessage = null
        currentStep = 1
    }

    fun completeRegistration(onSuccess: () -> Unit) {
        if (selectedRole == "faculty" && facultyInviteCode.isBlank()) {
            errorMessage = "Faculty Invite Code is required for Faculty registration."
            return
        }

        if (password.length < 8 || !password.any { it.isLetter() } || !password.any { it.isDigit() }) {
            errorMessage = "Password must be at least 8 characters and include at least 1 letter and 1 number."
            return
        }

        if (password != confirmPassword) {
            errorMessage = "Passwords do not match."
            return
        }

        isSubmitting = true
        errorMessage = null

        val finalId = identifier.ifBlank { "STU-${System.currentTimeMillis()}" }
        val userId = "usr-${UUID.randomUUID()}"
        val request = RegisterUserRequest(
            id = userId,
            name = name.trim(),
            email = email.trim(),
            password = password.trim(),
            role = selectedRole,
            departmentId = selectedDepartmentId,
            studentIdNumber = finalId,
            facultyInviteCode = if (selectedRole == "faculty") facultyInviteCode.trim().uppercase() else null
        )

        viewModelScope.launch {
            val result = authRepository.registerUser(request)
            isSubmitting = false
            result.onSuccess { resp ->
                if (resp.success && authRepository.isLoggedIn()) {
                    registeredInfo = RegisteredReceiptInfo(
                        name = name.trim(),
                        email = email.trim(),
                        role = if (selectedRole == "student") "Student" else "Faculty Member",
                        idNumber = resp.institutionalId ?: finalId,
                        department = selectedDepartmentName
                    )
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
