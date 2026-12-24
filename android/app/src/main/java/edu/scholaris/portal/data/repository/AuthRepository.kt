package edu.scholaris.portal.data.repository

import android.content.Context
import android.content.SharedPreferences
import com.google.gson.Gson
import edu.scholaris.portal.data.api.ApiClient
import edu.scholaris.portal.data.api.ForgotPasswordConfirmDto
import edu.scholaris.portal.data.api.ForgotPasswordRequestDto
import edu.scholaris.portal.data.api.ForgotPasswordVerifyDto
import edu.scholaris.portal.data.api.GenericApiResponse
import edu.scholaris.portal.data.api.HumanChallengeResponse
import edu.scholaris.portal.data.api.RegisterUserRequest
import edu.scholaris.portal.data.api.RegisterUserResponse
import edu.scholaris.portal.data.api.Resend2FaRequest
import edu.scholaris.portal.data.api.UserDto
import edu.scholaris.portal.data.api.Verify2FaRequest
import edu.scholaris.portal.data.api.VerifyCredentialsRequest
import edu.scholaris.portal.data.api.VerifyCredentialsResponse
import edu.scholaris.portal.data.api.VerifyLocationStatusResponse
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.util.TimeZone
import java.util.UUID

class AuthRepository(context: Context) {

    private val prefs: SharedPreferences =
        context.getSharedPreferences("scholaris_auth_prefs", Context.MODE_PRIVATE)
    private val gson = Gson()
    private val api = ApiClient.apiService

    companion object {
        private const val KEY_SESSION_TOKEN = "scholaris_session_token"
        private const val KEY_USER_JSON = "scholaris_user_json"
        private const val KEY_DEVICE_TOKEN = "scholaris_device_token"
    }

    fun getOrCreateDeviceToken(): String {
        val existing = prefs.getString(KEY_DEVICE_TOKEN, null)
        if (!existing.isNullOrBlank()) return existing
        val generated = "and-${UUID.randomUUID()}"
        prefs.edit().putString(KEY_DEVICE_TOKEN, generated).apply()
        return generated
    }

    init {
        val savedToken = prefs.getString(KEY_SESSION_TOKEN, null)
        if (!savedToken.isNullOrBlank()) {
            ApiClient.setAuthToken(savedToken)
        }
    }

    private fun extractErrorMessage(rawBody: String?, fallback: String): String {
        if (rawBody.isNullOrBlank()) return fallback
        return try {
            val json = JSONObject(rawBody)
            json.optString("error").takeIf { it.isNotBlank() }
                ?: json.optString("message").takeIf { it.isNotBlank() }
                ?: fallback
        } catch (_: Exception) {
            fallback
        }
    }

    suspend fun checkSessionWithServer(): Boolean = withContext(Dispatchers.IO) {
        val token = prefs.getString(KEY_SESSION_TOKEN, null)
        if (token.isNullOrBlank()) return@withContext false
        ApiClient.setAuthToken(token)

        try {
            val response = api.checkAuthSession()
            if (response.isSuccessful && response.body()?.authenticated == true) {
                response.body()?.user?.let { serverUser ->
                    saveSession(serverUser, token)
                }
                true
            } else if (response.code() in listOf(401, 403, 404)) {
                logout()
                false
            } else {
                // Keep cached session on transient 5xx / offline errors
                getCurrentUser() != null
            }
        } catch (_: Exception) {
            getCurrentUser() != null
        }
    }

    suspend fun login(
        identifier: String,
        password: String,
        preferredRole: String? = null,
        challengeToken: String? = null,
        challengeAnswer: String? = null,
        honeypot: String? = null
    ): VerifyCredentialsResponse = withContext(Dispatchers.IO) {
        try {
            val response = api.verifyCredentials(
                VerifyCredentialsRequest(
                    identifier = identifier,
                    password = password,
                    timezone = TimeZone.getDefault().id,
                    clientPlatform = "mobile",
                    preferredRole = preferredRole,
                    challengeToken = challengeToken,
                    challengeAnswer = challengeAnswer,
                    honeypot = honeypot,
                    deviceToken = getOrCreateDeviceToken()
                )
            )
            if (response.isSuccessful) {
                val body = response.body()
                    ?: VerifyCredentialsResponse(valid = false, error = "Empty server response")
                if (body.valid && !body.requiresTwoFactor && !body.requiresEmailVerification && body.user != null && !body.sessionToken.isNullOrBlank()) {
                    saveSession(body.user, body.sessionToken)
                }
                body
            } else {
                val raw = response.errorBody()?.string()
                val msg = extractErrorMessage(raw, "Invalid credentials (HTTP ${response.code()})")
                val botBlocked = try {
                    JSONObject(raw ?: "{}").optBoolean("botBlocked", false)
                } catch (_: Exception) {
                    false
                }
                VerifyCredentialsResponse(valid = false, error = msg, botBlocked = botBlocked)
            }
        } catch (e: Exception) {
            VerifyCredentialsResponse(
                valid = false,
                error = "Connection unavailable: ${e.message ?: "Check internet connection"}"
            )
        }
    }

    suspend fun verify2Fa(challengeId: String, code: String): VerifyCredentialsResponse =
        withContext(Dispatchers.IO) {
            try {
                val response = api.verify2Fa(
                    Verify2FaRequest(
                        challengeId = challengeId,
                        code = code,
                        timezone = TimeZone.getDefault().id
                    )
                )
                if (response.isSuccessful) {
                    val body = response.body()
                        ?: VerifyCredentialsResponse(valid = false, error = "Empty server response")
                    if (body.valid && !body.requiresTwoFactor && body.user != null && !body.sessionToken.isNullOrBlank()) {
                        saveSession(body.user, body.sessionToken)
                    }
                    body
                } else {
                    val msg = extractErrorMessage(
                        response.errorBody()?.string(),
                        "Verification failed (HTTP ${response.code()})"
                    )
                    VerifyCredentialsResponse(valid = false, error = msg)
                }
            } catch (e: Exception) {
                VerifyCredentialsResponse(valid = false, error = "Network error: ${e.message}")
            }
        }

    suspend fun resend2Fa(challengeId: String, method: String? = null): VerifyCredentialsResponse =
        withContext(Dispatchers.IO) {
            try {
                val response = api.resend2Fa(Resend2FaRequest(challengeId = challengeId, method = method))
                if (response.isSuccessful) {
                    response.body() ?: VerifyCredentialsResponse(valid = true)
                } else {
                    val raw = response.errorBody()?.string()
                    val msg = extractErrorMessage(raw, "Could not resend code.")
                    val retrySec = try {
                        JSONObject(raw ?: "{}").optInt("retryAfterSeconds", 60)
                    } catch (_: Exception) {
                        60
                    }
                    VerifyCredentialsResponse(valid = false, error = msg, cooldownSeconds = retrySec)
                }
            } catch (e: Exception) {
                VerifyCredentialsResponse(valid = false, error = "Network error: ${e.message}")
            }
        }

    suspend fun checkLocationVerificationStatus(challengeId: String): VerifyLocationStatusResponse =
        withContext(Dispatchers.IO) {
            try {
                val response = api.checkLocationVerificationStatus(challengeId)
                if (response.isSuccessful) {
                    val body = response.body() ?: VerifyLocationStatusResponse()
                    if (body.approved && body.valid && body.user != null && !body.sessionToken.isNullOrBlank()) {
                        saveSession(body.user, body.sessionToken)
                    }
                    body
                } else {
                    VerifyLocationStatusResponse(approved = false, valid = false, error = "HTTP ${response.code()}")
                }
            } catch (_: Exception) {
                VerifyLocationStatusResponse(approved = false, valid = false)
            }
        }

    suspend fun fetchHumanChallenge(): HumanChallengeResponse = withContext(Dispatchers.IO) {
        try {
            val res = api.getHumanChallenge(1)
            if (res.isSuccessful && res.body()?.success == true) {
                res.body()!!
            } else {
                HumanChallengeResponse(success = false, error = "Could not load human verification puzzle.")
            }
        } catch (e: Exception) {
            HumanChallengeResponse(success = false, error = e.message ?: "Network error")
        }
    }

    suspend fun requestPasswordReset(
        email: String,
        challengeToken: String,
        challengeAnswer: String,
        honeypot: String = ""
    ): GenericApiResponse = withContext(Dispatchers.IO) {
        try {
            val res = api.forgotPasswordRequest(
                ForgotPasswordRequestDto(
                    email = email.trim(),
                    timezone = TimeZone.getDefault().id,
                    challengeToken = challengeToken,
                    challengeAnswer = challengeAnswer,
                    honeypot = honeypot
                )
            )
            if (res.isSuccessful) {
                res.body() ?: GenericApiResponse(success = true)
            } else {
                GenericApiResponse(
                    success = false,
                    error = extractErrorMessage(res.errorBody()?.string(), "Reset request failed")
                )
            }
        } catch (e: Exception) {
            GenericApiResponse(success = false, error = e.message ?: "Network error")
        }
    }

    suspend fun verifyResetCode(email: String, code: String): GenericApiResponse =
        withContext(Dispatchers.IO) {
            try {
                val res = api.forgotPasswordVerify(ForgotPasswordVerifyDto(email.trim(), code.trim()))
                if (res.isSuccessful) {
                    res.body() ?: GenericApiResponse(valid = true, success = true)
                } else {
                    GenericApiResponse(
                        success = false,
                        valid = false,
                        error = extractErrorMessage(res.errorBody()?.string(), "Code verification failed")
                    )
                }
            } catch (e: Exception) {
                GenericApiResponse(success = false, valid = false, error = e.message ?: "Network error")
            }
        }

    suspend fun confirmResetPassword(
        email: String,
        code: String,
        newPassword: String
    ): GenericApiResponse = withContext(Dispatchers.IO) {
        try {
            val res = api.forgotPasswordConfirm(
                ForgotPasswordConfirmDto(
                    email = email.trim(),
                    code = code.trim(),
                    newPassword = newPassword,
                    timezone = TimeZone.getDefault().id
                )
            )
            if (res.isSuccessful) {
                res.body() ?: GenericApiResponse(success = true)
            } else {
                GenericApiResponse(
                    success = false,
                    error = extractErrorMessage(res.errorBody()?.string(), "Could not update password")
                )
            }
        } catch (e: Exception) {
            GenericApiResponse(success = false, error = e.message ?: "Network error")
        }
    }

    suspend fun registerUser(
        request: RegisterUserRequest
    ): RegisterUserResponse = withContext(Dispatchers.IO) {
        try {
            val enrichedRequest = if (request.deviceToken.isNullOrBlank()) {
                request.copy(deviceToken = getOrCreateDeviceToken())
            } else {
                request
            }
            val response = api.registerUser(enrichedRequest)
            if (response.isSuccessful) {
                val body = response.body()
                    ?: RegisterUserResponse(success = false, error = "Empty server response")
                if (body.success && !body.sessionToken.isNullOrBlank()) {
                    val user = UserDto(
                        id = request.id,
                        name = request.name,
                        email = request.email,
                        role = request.role,
                        departmentId = request.departmentId,
                        studentIdNumber = body.institutionalId ?: request.studentIdNumber,
                        employeeIdNumber = request.employeeIdNumber ?: if (request.role != "student") body.institutionalId else null,
                        phone = request.phone,
                        dob = request.dob,
                        semester = request.semester,
                        program = request.program,
                        facultyInviteCode = request.facultyInviteCode,
                        status = "active"
                    )
                    saveSession(user, body.sessionToken)
                }
                body
            } else {
                val msg = extractErrorMessage(
                    response.errorBody()?.string(),
                    "Registration failed (HTTP ${response.code()})"
                )
                RegisterUserResponse(success = false, error = msg)
            }
        } catch (e: Exception) {
            RegisterUserResponse(
                success = false,
                error = "Connection unavailable: ${e.message ?: "Check internet connection"}"
            )
        }
    }

    fun saveSession(user: UserDto, sessionToken: String) {
        ApiClient.setAuthToken(sessionToken)
        prefs.edit()
            .putString(KEY_SESSION_TOKEN, sessionToken)
            .putString(KEY_USER_JSON, gson.toJson(user))
            .apply()
    }

    fun updateStoredUser(user: UserDto) {
        prefs.edit()
            .putString(KEY_USER_JSON, gson.toJson(user))
            .apply()
    }

    fun getCurrentUser(): UserDto? {
        val json = prefs.getString(KEY_USER_JSON, null) ?: return null
        return try {
            gson.fromJson(json, UserDto::class.java)
        } catch (_: Exception) {
            null
        }
    }

    fun getSessionToken(): String? = prefs.getString(KEY_SESSION_TOKEN, null)

    fun isLoggedIn(): Boolean = !getSessionToken().isNull_or_blank() && getCurrentUser() != null

    suspend fun logoutRemote() = withContext(Dispatchers.IO) {
        val u = getCurrentUser()
        if (u != null) {
            runCatching {
                api.notifyLogout(mapOf("userId" to u.id, "email" to u.email))
            }
        }
        logout()
    }

    fun logout() {
        ApiClient.setAuthToken(null)
        prefs.edit()
            .remove(KEY_SESSION_TOKEN)
            .remove(KEY_USER_JSON)
            .apply()
    }

    private fun String?.isNull_or_blank(): Boolean = this == null || this.trim().isEmpty()
}
