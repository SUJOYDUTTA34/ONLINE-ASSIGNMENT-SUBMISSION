package edu.scholaris.portal.data.api

import okhttp3.MultipartBody
import okhttp3.RequestBody
import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.DELETE
import retrofit2.http.GET
import retrofit2.http.Multipart
import retrofit2.http.PATCH
import retrofit2.http.POST
import retrofit2.http.Part
import retrofit2.http.Path
import retrofit2.http.Query

interface ScholarisApiService {

    // --- Authentication, 2FA, & Recovery ---

    @GET("api/db/auth/human-challenge")
    suspend fun getHumanChallenge(
        @Query("count") count: Int = 1
    ): Response<HumanChallengeResponse>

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
    ): Response<VerifyCredentialsResponse>

    @GET("api/db/auth/verify-login-location/status")
    suspend fun checkLocationVerificationStatus(
        @Query("challengeId") challengeId: String
    ): Response<VerifyLocationStatusResponse>

    @POST("api/db/auth/logout-event")
    suspend fun notifyLogout(
        @Body body: Map<String, String>
    ): Response<GenericApiResponse>

    @POST("api/db/auth/forgot-password-request")
    suspend fun forgotPasswordRequest(
        @Body request: ForgotPasswordRequestDto
    ): Response<GenericApiResponse>

    @POST("api/db/auth/forgot-password-verify")
    suspend fun forgotPasswordVerify(
        @Body request: ForgotPasswordVerifyDto
    ): Response<GenericApiResponse>

    @POST("api/db/auth/forgot-password-confirm")
    suspend fun forgotPasswordConfirm(
        @Body request: ForgotPasswordConfirmDto
    ): Response<GenericApiResponse>

    @POST("api/db/users")
    suspend fun registerUser(
        @Body request: RegisterUserRequest
    ): Response<RegisterUserResponse>

    @POST("api/db/users")
    suspend fun upsertUser(
        @Body request: UserUpsertRequest
    ): Response<RegisterUserResponse>

    @DELETE("api/db/users/{id}")
    suspend fun deleteUser(
        @Path("id") userId: String
    ): Response<GenericApiResponse>

    @GET("api/db/auth/session")
    suspend fun checkAuthSession(): Response<SessionStatusResponse>

    // --- Portal Bootstrap, Live Activity, & Statistics ---

    @GET("api/db/bootstrap")
    suspend fun getBootstrap(
        @Query("t") timestamp: Long = System.currentTimeMillis()
    ): Response<BootstrapApiResponse>

    @GET("api/db/live-activity")
    suspend fun getLiveActivity(): Response<LiveActivityResponse>

    @GET("api/db/portal-statistics")
    suspend fun getPortalStatistics(): Response<PortalStatisticsResponse>

    // --- Feedback Hub ---

    @GET("api/db/feedback")
    suspend fun getFeedbacks(): Response<FeedbackActionResponse>

    @POST("api/db/feedback")
    suspend fun createFeedback(
        @Body request: CreateFeedbackRequest
    ): Response<FeedbackActionResponse>

    @POST("api/db/feedback/{id}/reply")
    suspend fun replyToFeedback(
        @Path("id") feedbackId: String,
        @Body request: FeedbackReplyRequest
    ): Response<FeedbackActionResponse>

    @DELETE("api/db/feedback/{id}")
    suspend fun deleteFeedback(
        @Path("id") feedbackId: String
    ): Response<GenericApiResponse>

    // --- Courses & Materials ---

    @POST("api/db/courses")
    suspend fun upsertCourse(
        @Body request: CourseUpsertRequest
    ): Response<GenericApiResponse>

    @DELETE("api/db/courses/{id}")
    suspend fun deleteCourse(
        @Path("id") courseId: String
    ): Response<GenericApiResponse>

    @Multipart
    @POST("api/files/upload")
    suspend fun uploadCourseDocument(
        @Part file: MultipartBody.Part,
        @Part("courseId") courseId: RequestBody,
        @Part("courseCode") courseCode: RequestBody,
        @Part("courseName") courseName: RequestBody,
        @Part("docName") docName: RequestBody
    ): Response<SubmitAssignmentResponse>

    // --- Assignments & Submissions & Grading ---

    @POST("api/db/assignments")
    suspend fun upsertAssignment(
        @Body request: AssignmentUpsertRequest
    ): Response<GenericApiResponse>

    @DELETE("api/db/assignments/{id}")
    suspend fun deleteAssignment(
        @Path("id") assignmentId: String
    ): Response<GenericApiResponse>

    @Multipart
    @POST("api/assignments/{assignmentId}/submit")
    suspend fun uploadAssignmentFile(
        @Path("assignmentId") assignmentId: String,
        @Part file: MultipartBody.Part,
        @Part("assignmentTitle") assignmentTitle: RequestBody,
        @Part("courseId") courseId: RequestBody,
        @Part("courseCode") courseCode: RequestBody,
        @Part("courseName") courseName: RequestBody,
        @Part("submissionId") submissionId: RequestBody,
        @Part("receiptId") receiptId: RequestBody,
        @Part("version") version: RequestBody,
        @Part("allowedTypes") allowedTypes: RequestBody,
        @Part("maxFileSizeMb") maxFileSizeMb: RequestBody
    ): Response<SubmitAssignmentResponse>

    @POST("api/db/submissions")
    suspend fun createSubmissionRecord(
        @Body request: CreateSubmissionRequest
    ): Response<GenericApiResponse>

    @DELETE("api/db/submissions/{id}")
    suspend fun deleteSubmission(
        @Path("id") submissionId: String
    ): Response<GenericApiResponse>

    @POST("api/db/submissions/{id}/grade")
    suspend fun gradeSubmission(
        @Path("id") submissionId: String,
        @Body request: GradeSubmissionRequest
    ): Response<GenericApiResponse>

    // --- Notifications ---

    @GET("api/db/notifications")
    suspend fun getNotifications(): Response<NotificationsListResponse>

    @PATCH("api/db/notifications/{id}/read")
    suspend fun markNotificationRead(
        @Path("id") notifId: String
    ): Response<GenericApiResponse>

    @PATCH("api/db/notifications/read-all")
    suspend fun markAllNotificationsRead(): Response<GenericApiResponse>

    @DELETE("api/db/notifications/{id}")
    suspend fun deleteNotification(
        @Path("id") notifId: String
    ): Response<GenericApiResponse>

    // --- Account Security, Password, 2FA, Telegram, Deletion ---

    @PATCH("api/db/users/{id}/password")
    suspend fun changePassword(
        @Path("id") userId: String,
        @Body request: ChangePasswordRequest
    ): Response<GenericApiResponse>

    @PATCH("api/db/users/{id}/two-factor")
    suspend fun toggleTwoFactor(
        @Path("id") userId: String,
        @Body request: ToggleTwoFactorRequest
    ): Response<ToggleTwoFactorResponse>

    @POST("api/db/users/{id}/telegram/connect-start")
    suspend fun startTelegramConnect(
        @Path("id") userId: String
    ): Response<TelegramConnectStartResponse>

    @POST("api/db/users/{id}/telegram/connect-verify")
    suspend fun verifyTelegramConnect(
        @Path("id") userId: String,
        @Body request: TelegramConnectVerifyRequest
    ): Response<TelegramConnectVerifyResponse>

    @POST("api/db/users/{id}/telegram/disconnect")
    suspend fun disconnectTelegram(
        @Path("id") userId: String
    ): Response<GenericApiResponse>

    @GET("api/db/account-deletion-requests")
    suspend fun getAccountDeletionRequests(): Response<AccountDeletionRequestsResponse>

    @POST("api/db/account-deletion-requests")
    suspend fun createAccountDeletionRequest(
        @Body body: CreateDeletionRequestBody
    ): Response<AccountDeletionRequestsResponse>

    @PATCH("api/db/account-deletion-requests/{id}/review")
    suspend fun reviewAccountDeletionRequest(
        @Path("id") requestId: String,
        @Body body: ReviewDeletionRequestBody
    ): Response<GenericApiResponse>

    @POST("api/db/users/{id}/complete-deletion")
    suspend fun completeAccountDeletion(
        @Path("id") userId: String,
        @Body body: Map<String, String> = mapOf("timezone" to "UTC")
    ): Response<GenericApiResponse>

    @GET("api/db/deleted-accounts")
    suspend fun getDeletedAccounts(): Response<DeletedAccountsResponse>

    // --- Admin Directory, Invites, & Telemetry ---

    @POST("api/db/departments")
    suspend fun upsertDepartment(
        @Body body: DepartmentUpsertRequest
    ): Response<GenericApiResponse>

    @DELETE("api/db/departments/{id}")
    suspend fun deleteDepartment(
        @Path("id") departmentId: String
    ): Response<GenericApiResponse>

    @GET("api/db/admin/faculty-invites")
    suspend fun getFacultyInvites(): Response<FacultyInvitesListResponse>

    @POST("api/db/admin/faculty-invites/generate")
    suspend fun generateFacultyInvite(): Response<FacultyInviteGenerateResponse>

    @PATCH("api/db/admin/faculty-invites/{id}/revoke")
    suspend fun revokeFacultyInvite(
        @Path("id") inviteId: String
    ): Response<GenericApiResponse>

    @DELETE("api/db/admin/faculty-invites/{id}")
    suspend fun deleteFacultyInvite(
        @Path("id") inviteId: String
    ): Response<GenericApiResponse>

    @GET("api/db/visitor-logs")
    suspend fun getVisitorLogs(): Response<VisitorLogsResponse>

    @GET("api/db/login-sessions")
    suspend fun getLoginSessions(): Response<LoginSessionsResponse>

    // --- Support / Contact Authority ---

    @POST("api/email/inquiry")
    suspend fun submitInquiry(
        @Body body: InquiryRequest
    ): Response<GenericApiResponse>
}
