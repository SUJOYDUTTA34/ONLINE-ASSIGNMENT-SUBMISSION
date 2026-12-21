package edu.scholaris.portal.ui.screens.auth

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import edu.scholaris.portal.data.repository.AuthRepository
import kotlinx.coroutines.launch

class SignInViewModel(
    private val authRepository: AuthRepository
) : ViewModel() {

    var email by mutableStateOf("")
    var password by mutableStateOf("")
    var selectedRole by mutableStateOf("student") // "student" or "faculty"
    var passwordVisible by mutableStateOf(false)

    var isLoading by mutableStateOf(false)
    var errorMessage by mutableStateOf<String?>(null)

    // 2FA State
    var requiresTwoFactor by mutableStateOf(false)
    var challengeId by mutableStateOf<String?>(null)
    var twoFactorCode by mutableStateOf("")
    var twoFactorError by mutableStateOf<String?>(null)
    var is2FaLoading by mutableStateOf(false)

    // Forgot Password State
    var showForgotPasswordDialog by mutableStateOf(false)

    fun login(onSuccess: () -> Unit) {
        if (email.isBlank() || password.isBlank()) {
            errorMessage = "Please enter email and password."
            return
        }

        isLoading = true
        errorMessage = null

        viewModelScope.launch {
            val roleParam = if (selectedRole == "faculty") "admin_or_faculty" else "student"
            val result = authRepository.login(email, password, roleParam)

            isLoading = false
            result.onSuccess { response ->
                if (response.requiresTwoFactor && response.challengeId != null) {
                    requiresTwoFactor = true
                    challengeId = response.challengeId
                } else if (response.valid && authRepository.isLoggedIn()) {
                    onSuccess()
                } else {
                    errorMessage = response.error ?: "Invalid email or password."
                }
            }.onFailure { ex ->
                errorMessage = ex.message ?: "Authentication failed. Check connection."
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
                    twoFactorError = resp.error ?: "Invalid code."
                }
            }.onFailure { ex ->
                twoFactorError = ex.message ?: "Verification failed."
            }
        }
    }

    fun togglePasswordVisibility() {
        passwordVisible = !passwordVisible
    }

    fun clearErrors() {
        errorMessage = null
        twoFactorError = null
    }
}
