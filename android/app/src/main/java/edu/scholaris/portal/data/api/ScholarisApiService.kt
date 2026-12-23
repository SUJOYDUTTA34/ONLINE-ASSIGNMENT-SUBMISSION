package edu.scholaris.portal.data.api

import okhttp3.MultipartBody
import okhttp3.RequestBody
import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.Multipart
import retrofit2.http.POST
import retrofit2.http.Part
import retrofit2.http.Path
import retrofit2.http.Query

interface ScholarisApiService {

    @POST("api/db/auth/verify-credentials")
    suspend fun verifyCredentials(
        @Body request: VerifyCredentialsRequest
    ): Response<VerifyCredentialsResponse>

    @POST("api/db/auth/verify-login-2fa")
    suspend fun verify2Fa(
        @Body request: Verify2FaRequest
    ): Response<VerifyCredentialsResponse>

    @POST("api/db/auth/resend-login-2fa")
    suspend fun resend2Fa(
        @Body request: Resend2FaRequest
    ): Response<GenericApiResponse>

    @POST("api/db/users")
    suspend fun registerUser(
        @Body request: RegisterUserRequest
    ): Response<RegisterUserResponse>

    @GET("api/db/auth/session")
    suspend fun checkAuthSession(): Response<SessionStatusResponse>

    @GET("api/db/bootstrap")
    suspend fun getBootstrap(
        @Query("_t") timestamp: Long = System.currentTimeMillis()
    ): Response<BootstrapApiResponse>

    @Multipart
    @POST("api/assignments/{assignmentId}/submit")
    suspend fun uploadAssignmentFile(
        @Path("assignmentId") assignmentId: String,
        @Part assignmentFile: MultipartBody.Part,
        @Part("userName") userName: RequestBody,
        @Part("userEmail") userEmail: RequestBody,
        @Part("assignmentTitle") assignmentTitle: RequestBody,
        @Part("courseId") courseId: RequestBody,
        @Part("courseCode") courseCode: RequestBody,
        @Part("courseName") courseName: RequestBody,
        @Part("studentIdNumber") studentIdNumber: RequestBody
    ): Response<SubmitAssignmentResponse>

    @POST("api/db/submissions")
    suspend fun createSubmissionRecord(
        @Body request: CreateSubmissionRequest
    ): Response<GenericApiResponse>
}
