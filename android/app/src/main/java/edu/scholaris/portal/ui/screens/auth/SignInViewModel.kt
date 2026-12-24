package edu.scholaris.portal.ui.screens.auth

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import edu.scholaris.portal.data.repository.AuthRepository
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.util.Calendar
import java.util.Locale

class SignInViewModel(private val authRepository: AuthRepository) : ViewModel() {

    var selectedTab by mutableStateOf("student")
    var identifier by mutableStateOf("")
    var passwordOrDob by mutableStateOf("")
    var rememberMe by mutableStateOf(true)
    var isLoading by mutableStateOf(false)
    var errorMessage by mutableStateOf<String?>(null)
    var newLocationError by mutableStateOf<String?>(null)
    var pendingLocationChallengeId by mutableStateOf<String?>(null)
    private var locationPollJob: Job? = null

    // 2FA & New Location Verification state
    var requiresTwoFactor by mutableStateOf(false)
    var challengeId by mutableStateOf<String?>(null)
    var twoFactorMethod by mutableStateOf<String?>(null)
    var maskedTarget by mutableStateOf<String?>(null)
    var deliveryNote by mutableStateOf<String?>(null)
    var newLoginLocation by mutableStateOf(false)
    var lockVerificationMethod by mutableStateOf(false)
    var twoFactorCode by mutableStateOf("")
    var resendCooldownSeconds by mutableIntStateOf(0)
    var remainingResends by mutableIntStateOf(2)
    private var lastAutoVerifiedCode: String = ""
    private var cooldownJob: Job? = null

    // Human anti-bot verification modal (if triggered by backend)
    var showHumanChallenge by mutableStateOf(false)
    var humanChallengeToken by mutableStateOf("")
    var humanChallengePrompt by mutableStateOf("")
    var humanChallengeAnswer by mutableStateOf("")

    // 3-Step Forgot Password flow matching website
    var showForgotPassword by mutableStateOf(false)
    var fpStep by mutableIntStateOf(1) // 1: Email + Human Check, 2: 6-digit OTP, 3: New Password, 4: Success
    var fpEmail by mutableStateOf("")
    var fpChallengeToken by mutableStateOf("")
    var fpChallengePrompt by mutableStateOf("")
    var fpChallengeAnswer by mutableStateOf("")
    var fpOtpCode by mutableStateOf("")
    var fpNewPassword by mutableStateOf("")
    var fpConfirmPassword by mutableStateOf("")
    var fpLoading by mutableStateOf(false)
    var fpError by mutableStateOf<String?>(null)

    fun calculateAgeFromDob(input: String): Int? {
        val trimmed = input.trim()
        if (!Regex("^\\d{4}-\\d{2}-\\d{2}$").matches(trimmed)) return null
        val parts = trimmed.split("-").mapNotNull { it.toIntOrNull() }
        if (parts.size != 3) return null
        val (year, month, day) = parts
        val now = Calendar.getInstance()
        val curY = now.get(Calendar.YEAR)
        val curM = now.get(Calendar.MONTH) + 1
        val curD = now.get(Calendar.DAY_OF_MONTH)
        var age = curY - year
        if (curM < month || (curM == month && curD < day)) {
            age--
        }
        return if (age in 10..120) age else null
    }

    private fun startResendCooldown(seconds: Int) {
        cooldownJob?.cancel()
        resendCooldownSeconds = seconds.coerceAtLeast(0)
        if (resendCooldownSeconds <= 0) return
        cooldownJob = viewModelScope.launch {
            while (resendCooldownSeconds > 0) {
                delay(1000)
                resendCooldownSeconds = (resendCooldownSeconds - 1).coerceAtLeast(0)
            }
        }
    }

    fun onIdentifierChanged(newVal: String) {
        identifier = newVal
        if (newLocationError != null) {
            newLocationError = null
            pendingLocationChallengeId = null
            locationPollJob?.cancel()
        }
    }

    private fun startLocationPolling(challengeId: String, onSuccess: () -> Unit) {
        locationPollJob?.cancel()
        locationPollJob = viewModelScope.launch {
            repeat(360) {
                delay(2500)
                val status = authRepository.checkLocationVerificationStatus(challengeId)
                if (status.approved && status.valid) {
                    newLocationError = null
                    pendingLocationChallengeId = null
                    errorMessage = null
                    onSuccess()
                    return@launch
                }
                if (status.error == "HTTP 404") {
                    pendingLocationChallengeId = null
                    return@launch
                }
            }
        }
    }

    fun signIn(onSuccess: () -> Unit) {
        val cleanId = identifier.trim()
        val cleanPass = passwordOrDob.trim()
        if (cleanId.isEmpty()) {
            errorMessage = if (selectedTab == "student") {
                "Please enter your Student ID, Email, or +91 Phone Number."
            } else {
                "Please enter your Faculty/Admin ID, Email, or Phone Number."
            }
            return
        }
        if (cleanPass.isEmpty()) {
            errorMessage = "Please enter your Password or Birth Date (YYYY-MM-DD)."
            return
        }
        if (showHumanChallenge && humanChallengeAnswer.isBlank()) {
            errorMessage = "Please answer the quick human verification check first."
            return
        }

        val roleHint = if (selectedTab == "student") "student" else "admin_or_faculty"

        viewModelScope.launch {
            isLoading = true
            errorMessage = null
            newLocationError = null
            val res = authRepository.login(
                identifier = cleanId,
                password = cleanPass,
                preferredRole = roleHint,
                challengeToken = if (showHumanChallenge) humanChallengeToken else null,
                challengeAnswer = if (showHumanChallenge) humanChallengeAnswer.trim() else null,
                honeypot = if (showHumanChallenge) "" else null
            )
            isLoading = false

            if (res.botBlocked) {
                errorMessage = res.error ?: "Please complete the human verification challenge."
                loadLoginHumanChallenge()
                return@launch
            }

            // New login location without 2FA enabled: keep on Sign In screen with inline red alert (Discord style)
            if (res.requiresEmailVerification && !res.requiresTwoFactor && !res.challengeId.isNullOrBlank()) {
                showHumanChallenge = false
                requiresTwoFactor = false
                pendingLocationChallengeId = res.challengeId
                newLocationError = "New login location detected, please check your e-mail."
                startLocationPolling(res.challengeId, onSuccess)
                return@launch
            }

            if (res.requiresTwoFactor && !res.challengeId.isNullOrBlank()) {
                locationPollJob?.cancel()
                pendingLocationChallengeId = null
                newLocationError = null
                showHumanChallenge = false
                humanChallengeAnswer = ""
                requiresTwoFactor = true
                challengeId = res.challengeId
                twoFactorMethod = res.twoFactorMethod
                maskedTarget = res.maskedTarget
                deliveryNote = res.deliveryNote
                newLoginLocation = res.newLoginLocation
                lockVerificationMethod = res.lockVerificationMethod
                remainingResends = res.remainingResends
                twoFactorCode = ""
                lastAutoVerifiedCode = ""
                startResendCooldown(res.cooldownSeconds)
            } else if (res.valid) {
                locationPollJob?.cancel()
                pendingLocationChallengeId = null
                newLocationError = null
                showHumanChallenge = false
                onSuccess()
            } else {
                errorMessage = res.error ?: "Invalid credentials. Please try again."
            }
        }
    }

    private fun loadLoginHumanChallenge() {
        viewModelScope.launch {
            val ch = authRepository.fetchHumanChallenge()
            if (ch.success) {
                humanChallengeToken = ch.challengeToken
                humanChallengePrompt = ch.prompt
                humanChallengeAnswer = ""
                showHumanChallenge = true
            }
        }
    }

    fun onTwoFactorCodeChanged(raw: String, onSuccess: () -> Unit) {
        val digits = raw.filter { it.isDigit() }.take(6)
        twoFactorCode = digits
        errorMessage = null
        if (digits.length < 6) {
            lastAutoVerifiedCode = ""
            return
        }
        if (digits.length == 6 && lastAutoVerifiedCode != digits && !isLoading) {
            lastAutoVerifiedCode = digits
            verifyTwoFactor(onSuccess)
        }
    }

    fun verifyTwoFactor(onSuccess: () -> Unit) {
        val cId = challengeId ?: return
        val code = twoFactorCode.trim()
        if (code.length < 6) {
            errorMessage = "Please enter the 6-digit verification code."
            return
        }

        viewModelScope.launch {
            isLoading = true
            errorMessage = null
            val res = authRepository.verify2Fa(cId, code)
            isLoading = false
            if (res.requiresTwoFactor && !res.challengeId.isNullOrBlank()) {
                challengeId = res.challengeId
                twoFactorMethod = res.twoFactorMethod
                maskedTarget = res.maskedTarget
                deliveryNote = res.deliveryNote
                newLoginLocation = res.newLoginLocation
                lockVerificationMethod = res.lockVerificationMethod
                twoFactorCode = ""
                lastAutoVerifiedCode = ""
                startResendCooldown(res.cooldownSeconds)
            } else if (res.valid) {
                cooldownJob?.cancel()
                onSuccess()
            } else {
                errorMessage = res.error ?: "Invalid verification code."
            }
        }
    }

    fun resendCode(method: String? = null) {
        val cId = challengeId ?: return
        if (resendCooldownSeconds > 0 || remainingResends <= 0 || isLoading) return
        viewModelScope.launch {
            isLoading = true
            errorMessage = null
            val res = authRepository.resend2Fa(cId, method)
            isLoading = false
            if (res.valid || res.twoFactorMethod != null) {
                twoFactorMethod = res.twoFactorMethod ?: twoFactorMethod
                maskedTarget = res.maskedTarget ?: maskedTarget
                deliveryNote = res.deliveryNote ?: deliveryNote
                remainingResends = res.remainingResends
                twoFactorCode = ""
                lastAutoVerifiedCode = ""
                startResendCooldown(res.cooldownSeconds)
            } else {
                errorMessage = res.error ?: "Could not resend code."
                if (res.cooldownSeconds > 0) startResendCooldown(res.cooldownSeconds)
            }
        }
    }

    fun resetTwoFactorFlow() {
        cooldownJob?.cancel()
        requiresTwoFactor = false
        challengeId = null
        twoFactorCode = ""
        lastAutoVerifiedCode = ""
        newLoginLocation = false
        errorMessage = null
    }

    // --- 3-Step Forgot Password Flow ---

    fun openForgotPassword() {
        showForgotPassword = true
        fpStep = 1
        fpEmail = identifier.takeIf { it.contains("@") } ?: ""
        fpChallengeAnswer = ""
        fpOtpCode = ""
        fpNewPassword = ""
        fpConfirmPassword = ""
        fpError = null
        refreshForgotChallenge()
    }

    fun closeForgotPassword() {
        showForgotPassword = false
    }

    fun refreshForgotChallenge() {
        viewModelScope.launch {
            fpLoading = true
            val ch = authRepository.fetchHumanChallenge()
            fpLoading = false
            if (ch.success) {
                fpChallengeToken = ch.challengeToken
                fpChallengePrompt = ch.prompt
                fpChallengeAnswer = ""
            } else {
                fpError = ch.error ?: "Could not load human verification puzzle."
            }
        }
    }

    fun submitForgotStep1RequestCode() {
        val email = fpEmail.trim().lowercase(Locale.ROOT)
        if (!email.contains("@") || !email.contains(".")) {
            fpError = "Please enter your registered email address."
            return
        }
        if (fpChallengeToken.isBlank() || fpChallengeAnswer.isBlank()) {
            fpError = "Please solve the human verification question."
            return
        }
        viewModelScope.launch {
            fpLoading = true
            fpError = null
            val res = authRepository.requestPasswordReset(
                email = email,
                challengeToken = fpChallengeToken,
                challengeAnswer = fpChallengeAnswer.trim()
            )
            fpLoading = false
            if (res.success || res.sent) {
                fpStep = 2
            } else {
                fpError = res.error ?: "Could not send recovery email."
                refreshForgotChallenge()
            }
        }
    }

    fun submitForgotStep2VerifyCode() {
        val code = fpOtpCode.trim()
        if (!Regex("^\\d{6}$").matches(code)) {
            fpError = "Enter the 6-digit verification code sent to your email."
            return
        }
        viewModelScope.launch {
            fpLoading = true
            fpError = null
            val res = authRepository.verifyResetCode(fpEmail.trim(), code)
            fpLoading = false
            if (res.valid || res.success) {
                fpStep = 3
            } else {
                fpError = res.error ?: "Invalid or expired recovery code."
            }
        }
    }

    fun submitForgotStep3ConfirmPassword() {
        val pass = fpNewPassword
        if (pass.length < 8 || !pass.any { it.isLetter() } || !pass.any { it.isDigit() }) {
            fpError = "Password must be at least 8 characters and include 1 letter and 1 number."
            return
        }
        if (pass != fpConfirmPassword) {
            fpError = "Passwords do not match."
            return
        }
        viewModelScope.launch {
            fpLoading = true
            fpError = null
            val res = authRepository.confirmResetPassword(fpEmail.trim(), fpOtpCode.trim(), pass)
            fpLoading = false
            if (res.success) {
                fpStep = 4
            } else {
                fpError = res.error ?: "Could not update password."
            }
        }
    }
}
