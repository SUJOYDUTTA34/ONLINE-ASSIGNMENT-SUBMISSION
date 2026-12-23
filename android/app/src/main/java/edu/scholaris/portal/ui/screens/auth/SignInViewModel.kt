package edu.scholaris.portal.ui.screens.auth

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import edu.scholaris.portal.data.repository.AuthRepository
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale

class SignInViewModel(
    private val authRepository: AuthRepository
) : ViewModel() {

    var selectedRoleTab by mutableStateOf("student") // "student" or "faculty_admin"
    var identifier by mutableStateOf("")
    var passwordOrDob by mutableStateOf("")
    var rememberMe by mutableStateOf(true)
    var passwordVisible by mutableStateOf(false)
    var showDatePicker by mutableStateOf(false)

    var isLoading by mutableStateOf(false)
    var errorMessage by mutableStateOf<String?>(null)

    // 2FA State
    var requiresTwoFactor by mutableStateOf(false)
    var challengeId by mutableStateOf<String?>(null)
    var twoFactorCode by mutableStateOf("")
    var twoFactorError by mutableStateOf<String?>(null)
    var is2FaLoading by mutableStateOf(false)

    // Forgot Password Dialog
    var showForgotPasswordDialog by mutableStateOf(false)

    fun login(onSuccess: () -> Unit) {
        if (identifier.isBlank()) {
            errorMessage = if (selectedRoleTab == "student") {
                "Please enter your Student ID, Email, or Phone."
            } else {
                "Please enter your Teacher/Admin ID, Email, or Phone."
            }
            return
        }

        if (passwordOrDob.isBlank()) {
            errorMessage = "Please enter your Password or Birth Date (YYYY-MM-DD)."
            return
        }

        isLoading = true
        errorMessage = null

        viewModelScope.launch {
            val preferredRole = if (selectedRoleTab == "faculty_admin") "admin_or_faculty" else "student"
            val result = authRepository.login(identifier, passwordOrDob, preferredRole)

            isLoading = false
            result.onSuccess { response ->
                if (response.requiresTwoFactor && response.challengeId != null) {
                    requiresTwoFactor = true
                    challengeId = response.challengeId
                } else if (response.valid && authRepository.isLoggedIn()) {
                    onSuccess()
                } else {
                    errorMessage = parseUserFriendlyError(response.error) ?: "Invalid credentials. Check your ID and Password/DOB."
                }
            }.onFailure { ex ->
                errorMessage = parseUserFriendlyError(ex.message)
            }
        }
    }

    fun submitTwoFactorCode(onSuccess: () -> Unit) {
        val cid = challengeId ?: return
        if (twoFactorCode.isBlank() || twoFactorCode.length < 6) {
            twoFactorError = "Enter 6-digit verification code."
            return
        }

        is2FaLoading = true
        twoFactorError = null

        viewModelScope.launch {
            val result = authRepository.verify2Fa(cid, twoFactorCode)
            is2FaLoading = false
            result.onSuccess { resp ->
                if (resp.valid && authRepository.isLoggedIn()) {
                    requiresTwoFactor = false
                    onSuccess()
                } else {
                    twoFactorError = parseUserFriendlyError(resp.error) ?: "Invalid verification code."
                }
            }.onFailure { ex ->
                twoFactorError = parseUserFriendlyError(ex.message)
            }
        }
    }

    fun togglePasswordVisibility() {
        passwordVisible = !passwordVisible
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

    fun clearErrors() {
        errorMessage = null
        twoFactorError = null
    }

    private fun parseUserFriendlyError(raw: String?): String? {
        if (raw.isNullOrBlank()) return null
        if (raw.contains("botBlocked") || raw.contains("I'm not a robot")) {
            return "Incorrect password or birth date. Please check your details and try again."
        }
        if (raw.contains("\"error\":")) {
            try {
                val match = Regex("\"error\"\\s*:\\s*\"([^\"]+)\"").find(raw)
                if (match != null) {
                    return match.groupValues[1]
                }
            } catch (e: Exception) { }
        }
        return raw.replace("{", "").replace("}", "").replace("\"", "").trim()
    }
}
