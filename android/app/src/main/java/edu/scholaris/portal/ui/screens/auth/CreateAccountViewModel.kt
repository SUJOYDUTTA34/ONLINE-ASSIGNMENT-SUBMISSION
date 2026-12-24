package edu.scholaris.portal.ui.screens.auth

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import edu.scholaris.portal.data.api.DepartmentDto
import edu.scholaris.portal.data.api.RegisterUserRequest
import edu.scholaris.portal.data.repository.AuthRepository
import edu.scholaris.portal.data.repository.PortalRepository
import kotlinx.coroutines.launch
import java.security.SecureRandom
import java.util.Calendar
import java.util.TimeZone
import java.util.UUID

data class RegistrationReceiptInfo(
    val name: String,
    val email: String,
    val roleLabel: String,
    val institutionalId: String,
    val departmentName: String,
    val welcomeEmailSent: Boolean?,
    val approvalNotice: String?
)

class CreateAccountViewModel(
    private val authRepository: AuthRepository,
    private val portalRepository: PortalRepository
) : ViewModel() {

    var currentStep by mutableIntStateOf(1)
    var selectedRole by mutableStateOf("student") // "student" | "faculty"

    // Step 1 fields matching website
    var fullName by mutableStateOf("")
    var email by mutableStateOf("")
    var dob by mutableStateOf("")
    var phone by mutableStateOf("")
    var departmentId by mutableStateOf("dept-1")

    // Step 2 fields matching website
    var semester by mutableIntStateOf(1)
    var facultyInviteCode by mutableStateOf("")
    var customInstitutionalId by mutableStateOf(generateInstitutionalId("student"))
    var password by mutableStateOf("")
    var confirmPassword by mutableStateOf("")
    var acceptedTerms by mutableStateOf(true)

    var departments by mutableStateOf(
        listOf(
            DepartmentDto("dept-1", "Computer Science Department", "CS"),
            DepartmentDto("dept-2", "BCA Department", "BCA"),
            DepartmentDto("dept-3", "Information Technology", "IT"),
            DepartmentDto("dept-4", "Electronics & Communication", "ECE"),
            DepartmentDto("dept-5", "Business Administration", "BBA")
        )
    )

    var isLoading by mutableStateOf(false)
    var errorMessage by mutableStateOf<String?>(null)
    var registrationReceipt by mutableStateOf<RegistrationReceiptInfo?>(null)

    init {
        viewModelScope.launch {
            portalRepository.getBootstrapData(forceRefresh = false).onSuccess { data ->
                if (data.departments.isNotEmpty()) {
                    departments = data.departments
                    if (departments.none { it.id == departmentId }) {
                        departmentId = departments.first().id
                    }
                }
            }
        }
    }

    fun selectRole(role: String) {
        if (selectedRole != role) {
            selectedRole = role
            customInstitutionalId = generateInstitutionalId(role)
            errorMessage = null
        }
    }

    fun regenerateId() {
        customInstitutionalId = generateInstitutionalId(selectedRole)
    }

    fun generateStrongPassword() {
        val upper = "ABCDEFGHJKLMNPQRSTUVWXYZ"
        val lower = "abcdefghijkmnopqrstuvwxyz"
        val digits = "23456789"
        val symbols = "@#$%&*!"
        val all = upper + lower + digits + symbols
        val rng = SecureRandom()
        val chars = mutableListOf(
            upper[rng.nextInt(upper.length)],
            lower[rng.nextInt(lower.length)],
            digits[rng.nextInt(digits.length)],
            symbols[rng.nextInt(symbols.length)]
        )
        repeat(8) { chars.add(all[rng.nextInt(all.length)]) }
        chars.shuffle(rng)
        val generated = chars.joinToString("")
        password = generated
        confirmPassword = generated
    }

    fun calculateAge(dobString: String): Int? {
        val trimmed = dobString.trim()
        if (!Regex("^\\d{4}-\\d{2}-\\d{2}$").matches(trimmed)) return null
        val parts = trimmed.split("-").mapNotNull { it.toIntOrNull() }
        if (parts.size != 3) return null
        val now = Calendar.getInstance()
        var age = now.get(Calendar.YEAR) - parts[0]
        val curM = now.get(Calendar.MONTH) + 1
        val curD = now.get(Calendar.DAY_OF_MONTH)
        if (curM < parts[1] || (curM == parts[1] && curD < parts[2])) age--
        return if (age in 10..120) age else null
    }

    fun nextStep() {
        errorMessage = null
        if (fullName.trim().length < 2) {
            errorMessage = "Please enter your full name."
            return
        }
        val cleanEmail = email.trim()
        if (!cleanEmail.contains("@") || !cleanEmail.contains(".")) {
            errorMessage = "Please enter a valid institutional or personal email address."
            return
        }
        val cleanDob = dob.trim()
        if (!Regex("^\\d{4}-\\d{2}-\\d{2}$").matches(cleanDob) || (calculateAge(cleanDob) ?: 0) < 14) {
            errorMessage = "Please select a valid Birth Date (minimum age 14 years)."
            return
        }
        val phoneDigits = phone.replace(Regex("^\\+91\\s*"), "").filter { it.isDigit() }
        if (phoneDigits.isNotEmpty() && phoneDigits.length != 10) {
            errorMessage = "Mobile number must be exactly 10 digits, or leave it blank."
            return
        }
        currentStep = 2
    }

    fun createAccount() {
        errorMessage = null
        if (selectedRole == "faculty" && facultyInviteCode.trim().isEmpty()) {
            errorMessage = "An Admin-generated Faculty Invite Code (SCH-FAC-...) is required for Faculty accounts."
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
        if (!acceptedTerms) {
            errorMessage = "Please confirm the institutional academic integrity terms."
            return
        }

        val phoneDigits = phone.replace(Regex("^\\+91\\s*"), "").filter { it.isDigit() }
        val normalizedPhone = if (phoneDigits.length == 10) "+91 $phoneDigits" else null
        val effectiveId = customInstitutionalId.trim().ifBlank { generateInstitutionalId(selectedRole) }
        val userId = "user-${selectedRole.take(3)}-${System.currentTimeMillis()}-${UUID.randomUUID().toString().take(4)}"

        viewModelScope.launch {
            isLoading = true
            val res = authRepository.registerUser(
                RegisterUserRequest(
                    id = userId,
                    name = fullName.trim(),
                    email = email.trim(),
                    password = password,
                    role = selectedRole,
                    departmentId = departmentId,
                    studentIdNumber = if (selectedRole == "student") effectiveId else null,
                    employeeIdNumber = if (selectedRole == "faculty") effectiveId else null,
                    facultyInviteCode = if (selectedRole == "faculty") facultyInviteCode.trim().uppercase() else null,
                    status = "active",
                    dob = dob.trim(),
                    phone = normalizedPhone,
                    semester = if (selectedRole == "student") semester else null,
                    program = if (selectedRole == "student") "Undergraduate Degree" else "Department Faculty",
                    timezone = TimeZone.getDefault().id
                )
            )
            isLoading = false

            if (res.success) {
                val deptName = departments.firstOrNull { it.id == departmentId }?.name ?: "Computer Science Department"
                registrationReceipt = RegistrationReceiptInfo(
                    name = fullName.trim(),
                    email = email.trim(),
                    roleLabel = if (selectedRole == "student") "Student" else "Faculty Member",
                    institutionalId = res.institutionalId ?: effectiveId,
                    departmentName = deptName,
                    welcomeEmailSent = res.welcomeEmailSent,
                    approvalNotice = res.approvalNotice
                )
            } else {
                errorMessage = res.error ?: "Account registration failed."
            }
        }
    }

    private fun generateInstitutionalId(role: String): String {
        val year = Calendar.getInstance().get(Calendar.YEAR)
        val suffix = (1000..9999).random()
        return if (role == "faculty") "FAC-$year-$suffix" else "STU-$year-$suffix"
    }
}
