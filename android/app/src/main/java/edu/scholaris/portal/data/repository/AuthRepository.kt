package edu.scholaris.portal.data.repository

import android.content.Context
import android.content.SharedPreferences
import com.google.gson.Gson
import edu.scholaris.portal.data.api.ApiClient
import edu.scholaris.portal.data.api.RegisterUserRequest
import edu.scholaris.portal.data.api.RegisterUserResponse
import edu.scholaris.portal.data.api.UserDto
import edu.scholaris.portal.data.api.Verify2FaRequest
import edu.scholaris.portal.data.api.VerifyCredentialsRequest
import edu.scholaris.portal.data.api.VerifyCredentialsResponse
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

class AuthRepository(context: Context) {

    private val prefs: SharedPreferences =
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    private val gson = Gson()

    init {
        val savedToken = prefs.getString(KEY_SESSION_TOKEN, null)
        if (!savedToken.isNull_or_blank()) {
            ApiClient.setAuthToken(savedToken)
        }
    }

    suspend fun checkSessionWithServer(): Boolean = withContext(Dispatchers.IO) {
        val token = getSessionToken()
        if (token.isNull_or_blank()) return@withContext false

        try {
            val response = ApiClient.apiService.checkAuthSession()
            if (response.isSuccessful && response.body() != null) {
                val body = response.body()!!
                if (!body.authenticated || body.user == null || body.user.status == "inactive") {
                    logout()
                    false
                } else {
                    saveSession(body.user, token!!)
                    true
                }
            } else if (response.code() == 401 || response.code() == 403 || response.code() == 404) {
                logout()
                false
            } else {
                true
            }
        } catch (e: Exception) {
            true
        }
    }

    suspend fun login(
        identifier: String,
        password: String,
        preferredRole: String? = null
    ): Result<VerifyCredentialsResponse> = withContext(Dispatchers.IO) {
        try {
            val response = ApiClient.apiService.verifyCredentials(
                VerifyCredentialsRequest(
                    identifier = identifier.trim(),
                    password = password,
                    clientPlatform = "mobile",
                    preferredRole = preferredRole
                )
            )

            if (response.isSuccessful && response.body() != null) {
                val body = response.body()!!
                if (body.valid && body.sessionToken != null && body.user != null) {
                    saveSession(body.user, body.sessionToken)
                }
                Result.success(body)
            } else {
                val errorMsg = response.errorBody()?.string() ?: "Login failed (HTTP ${response.code()})"
                Result.failure(Exception(errorMsg))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun verify2Fa(
        challengeId: String,
        code: String
    ): Result<VerifyCredentialsResponse> = withContext(Dispatchers.IO) {
        try {
            val response = ApiClient.apiService.verify2Fa(
                Verify2FaRequest(challengeId = challengeId, code = code.trim())
            )
            if (response.isSuccessful && response.body() != null) {
                val body = response.body()!!
                if (body.valid && body.sessionToken != null && body.user != null) {
                    saveSession(body.user, body.sessionToken)
                }
                Result.success(body)
            } else {
                Result.failure(Exception("Invalid verification code or expired session."))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun registerUser(
        request: RegisterUserRequest
    ): Result<RegisterUserResponse> = withContext(Dispatchers.IO) {
        try {
            val response = ApiClient.apiService.registerUser(request)
            if (response.isSuccessful && response.body() != null) {
                val body = response.body()!!
                if (body.success) {
                    val token = body.sessionToken
                    val newUser = UserDto(
                        id = request.id,
                        name = request.name,
                        email = request.email,
                        role = request.role,
                        departmentId = request.departmentId,
                        studentIdNumber = request.studentIdNumber ?: body.institutionalId,
                        employeeIdNumber = if (request.role != "student") request.studentIdNumber ?: body.institutionalId else null
                    )
                    if (token != null) {
                        saveSession(newUser, token)
                    }
                }
                Result.success(body)
            } else {
                val err = response.errorBody()?.string() ?: "Registration failed."
                Result.failure(Exception(err))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    fun saveSession(user: UserDto, sessionToken: String) {
        ApiClient.setAuthToken(sessionToken)
        prefs.edit()
            .putString(KEY_SESSION_TOKEN, sessionToken)
            .putString(KEY_USER_JSON, gson.toJson(user))
            .apply()
    }

    fun getCurrentUser(): UserDto? {
        val userJson = prefs.getString(KEY_USER_JSON, null) ?: return null
        return try {
            gson.fromJson(userJson, UserDto::class.java)
        } catch (e: Exception) {
            null
        }
    }

    fun getSessionToken(): String? = prefs.getString(KEY_SESSION_TOKEN, null)

    fun isLoggedIn(): Boolean = !getSessionToken().isNull_or_blank() && getCurrentUser() != null

    fun logout() {
        ApiClient.setAuthToken(null)
        prefs.edit().clear().apply()
    }

    companion object {
        private const val PREFS_NAME = "scholaris_auth_prefs"
        private const val KEY_SESSION_TOKEN = "session_token"
        private const val KEY_USER_JSON = "user_json"
    }
}

private fun String?.isNull_or_blank(): Boolean = this == null || this.trim().isEmpty()
