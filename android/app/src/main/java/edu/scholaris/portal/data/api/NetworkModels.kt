package edu.scholaris.portal.data.api

import com.google.gson.JsonDeserializationContext
import com.google.gson.JsonDeserializer
import com.google.gson.JsonElement
import com.google.gson.JsonParseException
import com.google.gson.annotations.JsonAdapter
import com.google.gson.annotations.SerializedName
import java.lang.reflect.Type

// --- Auth & Verification Models ---

data class VerifyCredentialsRequest(
    val identifier: String,
    val password: String,
    val timezone: String = "UTC",
    val clientPlatform: String = "mobile",
    val preferredRole: String? = null,
    val challengeToken: String? = null,
    val challengeAnswer: String? = null,
    val honeypot: String? = null,
    val deviceToken: String? = null
)

data class VerifyCredentialsResponse(
    val valid: Boolean = false,
    val user: UserDto? = null,
    val sessionToken: String? = null,
    val requiresTwoFactor: Boolean = false,
    val challengeId: String? = null,
    val twoFactorMethod: String? = null,
    val maskedTarget: String? = null,
    val error: String? = null,
    val newLoginLocation: Boolean = false,
    val lockVerificationMethod: Boolean = false,
    val deliveryNote: String? = null,
    val cooldownSeconds: Int = 60,
    val remainingResends: Int = 2,
    val deliveredChannels: List<String> = emptyList(),
    val smsFallbackUsed: Boolean = false,
    val botBlocked: Boolean = false,
    val requiresEmailVerification: Boolean = false
)

data class VerifyLocationStatusResponse(
    val approved: Boolean = false,
    val valid: Boolean = false,
    val user: UserDto? = null,
    val sessionToken: String? = null,
    val error: String? = null
)

data class SessionStatusResponse(
    @SerializedName(value = "authenticated", alternate = ["success"])
    val authenticated: Boolean = false,
    val user: UserDto? = null,
    val error: String? = null
)

data class Verify2FaRequest(
    val challengeId: String,
    val code: String,
    val timezone: String = "UTC"
)

data class Resend2FaRequest(
    val challengeId: String,
    val method: String? = null
)

data class HumanChallengeResponse(
    val success: Boolean = false,
    val challengeToken: String = "",
    val prompt: String = "",
    val error: String? = null
)

data class ForgotPasswordRequestDto(
    val email: String,
    val timezone: String = "UTC",
    val challengeToken: String,
    val challengeAnswer: String,
    val honeypot: String = ""
)

data class ForgotPasswordVerifyDto(
    val email: String,
    val code: String
)

data class ForgotPasswordConfirmDto(
    val email: String,
    val code: String,
    val newPassword: String,
    val timezone: String = "UTC"
)

data class RegisterUserRequest(
    val id: String,
    val name: String,
    val email: String,
    val password: String,
    val role: String, // "student" or "faculty"
    val departmentId: String,
    val studentIdNumber: String? = null,
    val facultyInviteCode: String? = null,
    val status: String = "active",
    val dob: String? = null,
    val phone: String? = null,
    val semester: Int? = null,
    val employeeIdNumber: String? = null,
    val program: String? = null,
    val designation: String? = null,
    val bio: String? = null,
    val alternateEmail: String? = null,
    val avatar: String? = null,
    val timezone: String = "UTC",
    val deviceToken: String? = null
)

data class RegisterUserResponse(
    val success: Boolean = false,
    val sessionToken: String? = null,
    val institutionalId: String? = null,
    val error: String? = null,
    val welcomeEmailSent: Boolean? = null,
    val approvalNotice: String? = null
)

// --- Bootstrap & Core Entity Models ---

data class BootstrapApiResponse(
    val success: Boolean = false,
    val authenticated: Boolean = false,
    val mode: String? = null,
    val data: BootstrapDataDto? = null,
    val error: String? = null
)

data class BootstrapDataDto(
    val departments: List<DepartmentDto> = emptyList(),
    val users: List<UserDto> = emptyList(),
    val courses: List<CourseDto> = emptyList(),
    val assignments: List<AssignmentDto> = emptyList(),
    val submissions: List<SubmissionDto> = emptyList(),
    val notifications: List<NotificationDto> = emptyList(),
    val portalFeedback: List<PortalFeedbackDto> = emptyList(),
    val auditLogs: List<AuditLogDto> = emptyList()
)

data class UserDto(
    val id: String,
    val name: String,
    val email: String,
    val role: String = "student",
    @SerializedName("avatarUrl", alternate = ["avatar"])
    val avatarUrl: String? = null,
    val departmentId: String? = null,
    val departmentName: String? = null,
    val studentIdNumber: String? = null,
    val employeeIdNumber: String? = null,
    val twoFactorEnabled: Boolean = false,
    val twoFactorMethod: String? = null,
    val phone: String? = null,
    val status: String = "active",
    val joinedDate: String? = null,
    val dob: String? = null,
    val semester: Int? = null,
    val program: String? = null,
    val designation: String? = null,
    val bio: String? = null,
    val alternateEmail: String? = null,
    val facultyInviteCode: String? = null,
    val telegramChatId: String? = null,
    val telegramUsername: String? = null,
    val telegramConnected: Boolean = false,
    val enrolledCourseIds: List<String> = emptyList(),
    val lastLogin: String? = null
)

data class UserUpsertRequest(
    val id: String,
    val name: String,
    val email: String,
    val role: String? = null,
    val status: String? = null,
    val departmentId: String? = null,
    val departmentName: String? = null,
    val phone: String? = null,
    val alternateEmail: String? = null,
    val dob: String? = null,
    val semester: Int? = null,
    val program: String? = null,
    val designation: String? = null,
    val bio: String? = null,
    @SerializedName("avatarUrl")
    val avatarUrl: String? = null,
    val avatar: String? = null,
    val studentIdNumber: String? = null,
    val employeeIdNumber: String? = null,
    val password: String? = null,
    val timezone: String = "UTC"
)

data class DepartmentDto(
    val id: String,
    val name: String,
    val code: String = "",
    @SerializedName("head", alternate = ["headOfDepartment"])
    val head: String? = null,
    val status: String = "active",
    val building: String? = null,
    val description: String? = null
)

data class CourseDocumentDto(
    val id: String = "",
    val name: String = "",
    val fileName: String? = null,
    val size: String = "",
    val type: String = "",
    val url: String? = null,
    val fileKey: String? = null,
    val uploadedById: String? = null,
    val uploadedByName: String? = null,
    val uploadedAt: String? = null
)

data class CourseDto(
    val id: String,
    @SerializedName("courseCode", alternate = ["code"])
    val courseCode: String = "",
    @SerializedName("courseName", alternate = ["title"])
    val courseName: String = "",
    val departmentId: String? = null,
    val departmentName: String? = null,
    val facultyId: String? = null,
    val facultyName: String? = null,
    val description: String = "",
    val credits: Int = 3,
    val status: String = "active",
    val semester: Int = 1,
    val facultyIds: List<String> = emptyList(),
    val facultyNames: List<String> = emptyList(),
    val enrolledStudentIds: List<String> = emptyList(),
    val documents: List<CourseDocumentDto> = emptyList()
)

data class AssignmentResourceDto(
    val id: String = "",
    val name: String = "",
    val size: String = "",
    val type: String = "",
    val url: String? = null,
    val fileKey: String? = null
)

data class AssignmentDto(
    val id: String,
    val courseId: String = "",
    val courseCode: String = "",
    val courseName: String = "",
    val facultyId: String = "",
    val facultyName: String = "",
    val title: String = "",
    val description: String = "",
    val instructions: String = "",
    val maxMarks: Int = 100,
    val publishedAt: String = "",
    val dueAt: String = "",
    val allowedFileTypes: List<String> = emptyList(),
    val maxFileSizeMb: Int = 100,
    val status: String = "published",
    val createdAt: String = "",
    val allowLateSubmission: Boolean = true,
    val latePenaltyPercentPerDay: Int = 0,
    val allowResubmission: Boolean = true,
    val maxResubmissions: Int = 3,
    val resources: List<AssignmentResourceDto> = emptyList()
)

data class SubmissionFileDto(
    val id: String = "",
    val name: String = "",
    val size: String = "",
    val type: String = "",
    val url: String? = null,
    val fileKey: String? = null
)

data class GradeAuditEntryDto(
    val id: String = "",
    val action: String = "",
    val changedBy: String? = null,
    val oldMarks: Double? = null,
    val newMarks: Double? = null,
    val at: String = ""
)

data class GradeDto(
    val id: String = "",
    val submissionId: String = "",
    val assignmentId: String = "",
    val studentId: String = "",
    val facultyId: String = "",
    val facultyName: String? = null,
    val marksObtained: Double = 0.0,
    val maxMarks: Double = 100.0,
    val percentage: Double = 0.0,
    val feedback: String? = null,
    val internalNotes: String? = null,
    val privateNotes: String? = null,
    val gradedAt: String = "",
    val auditTrail: List<GradeAuditEntryDto> = emptyList()
)

/**
 * Accepts both backend structured Grade objects and legacy plain numeric grades without crashing Gson.
 */
class GradeDtoTypeAdapter : JsonDeserializer<GradeDto?> {
    override fun deserialize(
        json: JsonElement?,
        typeOfT: Type?,
        context: JsonDeserializationContext?
    ): GradeDto? {
        if (json == null || json.isJsonNull) return null
        return try {
            when {
                json.isJsonObject -> {
                    val obj = json.asJsonObject
                    val marks = obj.get("marksObtained")?.takeIf { !it.isJsonNull }?.asDouble ?: 0.0
                    val max = obj.get("maxMarks")?.takeIf { !it.isJsonNull }?.asDouble ?: 100.0
                    val pct = obj.get("percentage")?.takeIf { !it.isJsonNull }?.asDouble
                        ?: if (max > 0) (marks / max) * 100.0 else 0.0
                    GradeDto(
                        id = obj.get("id")?.takeIf { !it.isJsonNull }?.asString ?: "",
                        submissionId = obj.get("submissionId")?.takeIf { !it.isJsonNull }?.asString ?: "",
                        assignmentId = obj.get("assignmentId")?.takeIf { !it.isJsonNull }?.asString ?: "",
                        studentId = obj.get("studentId")?.takeIf { !it.isJsonNull }?.asString ?: "",
                        facultyId = obj.get("facultyId")?.takeIf { !it.isJsonNull }?.asString ?: "",
                        facultyName = obj.get("facultyName")?.takeIf { !it.isJsonNull }?.asString,
                        marksObtained = marks,
                        maxMarks = max,
                        percentage = pct,
                        feedback = obj.get("feedback")?.takeIf { !it.isJsonNull }?.asString,
                        internalNotes = obj.get("internalNotes")?.takeIf { !it.isJsonNull }?.asString,
                        privateNotes = obj.get("privateNotes")?.takeIf { !it.isJsonNull }?.asString,
                        gradedAt = obj.get("gradedAt")?.takeIf { !it.isJsonNull }?.asString ?: ""
                    )
                }
                json.isJsonPrimitive && json.asJsonPrimitive.isNumber -> {
                    val numeric = json.asDouble
                    GradeDto(marksObtained = numeric, maxMarks = 100.0, percentage = numeric)
                }
                else -> null
            }
        } catch (_: Exception) {
            throw JsonParseException("Unable to parse grade payload")
        }
    }
}

data class SubmissionDto(
    val id: String,
    val assignmentId: String = "",
    val assignmentTitle: String = "",
    val courseId: String = "",
    val courseCode: String = "",
    val courseName: String = "",
    val studentId: String = "",
    val studentName: String = "",
    val studentEmail: String? = null,
    val studentIdNumber: String? = null,
    val fileKey: String? = null,
    val fileName: String? = null,
    val fileSize: String? = null,
    val mimeType: String? = null,
    @SerializedName("submittedAt", alternate = ["submissionDate"])
    val submissionDate: String? = null,
    val status: String = "submitted",
    val version: Int = 1,
    val receiptId: String? = null,
    @JsonAdapter(GradeDtoTypeAdapter::class)
    val grade: GradeDto? = null,
    val feedback: String? = null,
    val comments: String? = null,
    val submissionUrl: String? = null,
    val lateByMinutes: Int = 0,
    val files: List<SubmissionFileDto> = emptyList()
) {
    val effectiveFileName: String
        get() = fileName?.takeIf { it.isNotBlank() }
            ?: files.firstOrNull()?.name?.takeIf { it.isNotBlank() }
            ?: submissionUrl?.takeIf { it.isNotBlank() }
            ?: "Coursework Submission"

    val effectiveFileKey: String?
        get() = fileKey?.takeIf { it.isNotBlank() } ?: files.firstOrNull()?.fileKey

    val effectiveFileUrl: String?
        get() = files.firstOrNull()?.url ?: submissionUrl

    val effectiveFileSize: String?
        get() = fileSize?.takeIf { it.isNotBlank() } ?: files.firstOrNull()?.size

    val effectiveSubmittedAt: String
        get() = submissionDate?.takeIf { it.isNotBlank() } ?: ""

    val effectiveFeedback: String?
        get() = grade?.feedback?.takeIf { it.isNotBlank() } ?: feedback?.takeIf { it.isNotBlank() }

    val marksValue: Double?
        get() = grade?.marksObtained
}

data class NotificationDto(
    val id: String,
    val userId: String? = null,
    val roleScope: String? = null,
    val title: String = "",
    val message: String = "",
    val type: String = "system",
    @SerializedName("isRead", alternate = ["read"])
    val read: Boolean = false,
    val actionTab: String? = null,
    val createdAt: String = ""
)

data class PortalFeedbackDto(
    val id: String,
    val authorId: String? = null,
    val authorName: String = "",
    val authorRole: String = "student",
    val authorLabel: String? = null,
    val courseId: String? = null,
    val courseCode: String? = null,
    val courseName: String? = null,
    val facultyId: String? = null,
    val facultyName: String? = null,
    val category: String = "faculty_review",
    val rating: Int = 5,
    val message: String = "",
    val isAnonymous: Boolean = false,
    val facultyReply: String? = null,
    val repliedById: String? = null,
    val repliedByName: String? = null,
    val repliedAt: String? = null,
    val source: String? = null,
    val createdAt: String = ""
)

data class CreateFeedbackRequest(
    val authorName: String? = null,
    val courseId: String? = null,
    val courseCode: String? = null,
    val courseName: String? = null,
    val facultyId: String? = null,
    val facultyName: String? = null,
    val category: String = "faculty_review",
    val rating: Int = 5,
    val message: String,
    val isAnonymous: Boolean = false
)

data class FeedbackReplyRequest(
    val reply: String
)

data class FeedbackActionResponse(
    val success: Boolean = false,
    val feedbacks: List<PortalFeedbackDto> = emptyList(),
    val feedback: PortalFeedbackDto? = null,
    val error: String? = null
)

data class LiveActivityStatsDto(
    val totalStudents: Int = 0,
    val totalFaculty: Int = 0,
    val totalCourses: Int = 0,
    val totalAssignments: Int = 0,
    val totalSubmissions: Int = 0,
    val totalFeedback: Int = 0
)

data class LiveActivityDataDto(
    val updatedAt: String = "",
    val stats: LiveActivityStatsDto = LiveActivityStatsDto(),
    val courses: List<CourseDto> = emptyList(),
    val feedbacks: List<PortalFeedbackDto> = emptyList()
)

data class LiveActivityResponse(
    val success: Boolean = false,
    val data: LiveActivityDataDto? = null,
    val error: String? = null
)

data class PortalStatisticsDto(
    val totalStudents: Int = 0,
    val totalFaculty: Int = 0,
    val totalAssignments: Int = 0,
    val totalCourses: Int = 0,
    val totalSubmissions: Int = 0
)

data class PortalStatisticsResponse(
    val success: Boolean = false,
    val stats: PortalStatisticsDto? = null,
    val error: String? = null
)

data class SubmitAssignmentResponse(
    val success: Boolean = false,
    val message: String? = null,
    val fileKey: String? = null,
    val storedFilename: String? = null,
    val filename: String? = null,
    val fileSize: String? = null,
    val mimeType: String? = null,
    val submissionId: String? = null,
    val receiptId: String? = null,
    val sha256Hash: String? = null,
    val error: String? = null,
    val metadata: UploadedFileMetaDto? = null
)

data class UploadedFileMetaDto(
    val fileKey: String = "",
    val originalName: String = "",
    val storedFilename: String = "",
    val sizeFormatted: String = "",
    val mimeType: String = "",
    val url: String? = null
)

data class CreateSubmissionRequest(
    val id: String,
    val assignmentId: String,
    val assignmentTitle: String? = null,
    val courseId: String? = null,
    val courseCode: String? = null,
    val courseName: String? = null,
    val studentId: String,
    val studentName: String,
    val studentEmail: String,
    val studentIdNumber: String? = null,
    val fileKey: String = "",
    val fileName: String = "",
    val fileSize: String = "",
    val mimeType: String = "application/octet-stream",
    val submittedAt: String,
    val status: String = "submitted",
    val version: Int = 1,
    val receiptId: String,
    val comments: String? = null,
    val submissionUrl: String? = null,
    val files: List<SubmissionFileDto> = emptyList()
)

data class GradeSubmissionRequest(
    val id: String,
    val submissionId: String,
    val assignmentId: String,
    val studentId: String,
    val facultyId: String,
    val facultyName: String,
    val marksObtained: Double,
    val maxMarks: Double,
    val percentage: Double,
    val feedback: String,
    val internalNotes: String? = null,
    val privateNotes: String? = null,
    val gradedAt: String,
    val auditTrail: List<GradeAuditEntryDto> = emptyList()
)

data class CourseUpsertRequest(
    val id: String,
    val courseCode: String,
    val courseName: String,
    val departmentId: String = "dept-1",
    val departmentName: String? = null,
    val facultyId: String? = null,
    val facultyName: String? = null,
    val facultyIds: List<String> = emptyList(),
    val facultyNames: List<String> = emptyList(),
    val enrolledStudentIds: List<String> = emptyList(),
    val description: String = "",
    val credits: Int = 3,
    val semester: Int = 1,
    val status: String = "active",
    val documents: List<CourseDocumentDto> = emptyList()
)

data class AssignmentUpsertRequest(
    val id: String,
    val courseId: String,
    val courseCode: String,
    val courseName: String,
    val facultyId: String,
    val facultyName: String,
    val title: String,
    val description: String,
    val instructions: String,
    val maxMarks: Int = 100,
    val publishedAt: String,
    val dueAt: String,
    val allowLateSubmission: Boolean = true,
    val latePenaltyPercentPerDay: Int = 5,
    val allowResubmission: Boolean = true,
    val maxResubmissions: Int = 3,
    val allowedFileTypes: List<String> = listOf("pdf", "docx", "zip"),
    val maxFileSizeMb: Int = 50,
    val status: String = "published",
    val createdAt: String
)

data class NotificationsListResponse(
    val success: Boolean = false,
    val notifications: List<NotificationDto> = emptyList(),
    val error: String? = null
)

data class ChangePasswordRequest(
    val currentPassword: String,
    val newPassword: String
)

data class ToggleTwoFactorRequest(
    val twoFactorEnabled: Boolean,
    val twoFactorMethod: String,
    val phone: String? = null
)

data class ToggleTwoFactorResponse(
    val success: Boolean = false,
    val twoFactorEnabled: Boolean = false,
    val twoFactorMethod: String = "email",
    val phone: String? = null,
    val error: String? = null
)

data class TelegramConnectStartResponse(
    val success: Boolean = false,
    val verificationCode: String? = null,
    val botUsername: String? = null,
    val botUrl: String? = null,
    val expiresInMinutes: Int = 10,
    val error: String? = null
)

data class TelegramConnectVerifyRequest(
    val telegramUsername: String? = null,
    val chatId: String? = null,
    val code: String? = null
)

data class TelegramConnectVerifyResponse(
    val success: Boolean = false,
    val telegramConnected: Boolean = false,
    val telegramUsername: String? = null,
    val telegramChatId: String? = null,
    val error: String? = null
)

data class AccountDeletionRequestDto(
    val id: String,
    val userId: String? = null,
    val userName: String = "",
    val userEmail: String = "",
    val userRole: String = "student",
    val studentIdNumber: String? = null,
    val reason: String? = null,
    val status: String = "pending",
    val requestedAt: String = "",
    val reviewedBy: String? = null,
    val reviewedByName: String? = null,
    val reviewedAt: String? = null,
    val completedAt: String? = null
)

data class CreateDeletionRequestBody(
    val userId: String,
    val userName: String,
    val userEmail: String,
    val userRole: String,
    val studentIdNumber: String? = null,
    val reason: String
)

data class ReviewDeletionRequestBody(
    val decision: String // "approved" or "rejected"
)

data class AccountDeletionRequestsResponse(
    val success: Boolean = false,
    val requests: List<AccountDeletionRequestDto> = emptyList(),
    val alreadyExists: Boolean = false,
    val request: AccountDeletionRequestDto? = null,
    val error: String? = null
)

data class DeletedAccountDto(
    val id: String,
    val originalUserId: String? = null,
    val userName: String = "",
    val userEmail: String = "",
    val userRole: String = "",
    val studentIdNumber: String? = null,
    val departmentName: String? = null,
    val deletionStatus: String = "deleted",
    val approvedBy: String? = null,
    val deletedAt: String = ""
)

data class DeletedAccountsResponse(
    val success: Boolean = false,
    val deletedAccounts: List<DeletedAccountDto> = emptyList(),
    val error: String? = null
)

data class FacultyInviteDto(
    val id: String,
    val code: String,
    val status: String = "active",
    val createdByAdminId: String? = null,
    val createdByAdminName: String? = null,
    val usedByUserId: String? = null,
    val usedByName: String? = null,
    val usedByEmail: String? = null,
    val createdAt: String = "",
    val usedAt: String? = null
)

data class FacultyInviteQuotaDto(
    val date: String = "",
    val generatedToday: Int = 0,
    val maxPerDay: Int = 3,
    val remainingToday: Int = 3,
    val remainingLockSeconds: Int = 0,
    val locked: Boolean = false
)

data class FacultyInvitesListResponse(
    val success: Boolean = false,
    val invites: List<FacultyInviteDto> = emptyList(),
    val quota: FacultyInviteQuotaDto? = null,
    val error: String? = null
)

data class FacultyInviteGenerateResponse(
    val success: Boolean = false,
    val invite: FacultyInviteDto? = null,
    val quota: FacultyInviteQuotaDto? = null,
    val locked: Boolean = false,
    val error: String? = null
)

data class DepartmentUpsertRequest(
    val id: String,
    val name: String,
    val code: String,
    val head: String = "Department Head",
    val headOfDepartment: String = "Department Head",
    val building: String? = null,
    val status: String = "active"
)

data class AuditLogDto(
    val id: String = "",
    val userId: String = "",
    val userName: String = "",
    val userRole: String = "",
    val action: String = "",
    val targetEntity: String? = null,
    val details: String = "",
    val ipAddress: String? = null,
    val status: String? = null,
    val timestamp: String = ""
)

data class VisitorLogDto(
    val id: String = "",
    val ipAddress: String? = null,
    val deviceType: String? = null,
    val browser: String? = null,
    val os: String? = null,
    val country: String? = null,
    val city: String? = null,
    val pageUrl: String? = null,
    val visitedAt: String? = null
)

data class VisitorLogsResponse(
    val success: Boolean = false,
    val visitors: List<VisitorLogDto> = emptyList(),
    val error: String? = null
)

data class LoginSessionDto(
    val id: String = "",
    val userId: String? = null,
    val userEmail: String? = null,
    val userName: String? = null,
    val userRole: String? = null,
    val ipAddress: String? = null,
    val deviceInfo: String? = null,
    val location: String? = null,
    val sessionStatus: String? = null,
    val loginAt: String? = null
)

data class LoginSessionsResponse(
    val success: Boolean = false,
    val sessions: List<LoginSessionDto> = emptyList(),
    val error: String? = null
)

data class InquiryRequest(
    val fullName: String,
    val email: String,
    val studentId: String = "",
    val category: String,
    val urgency: String,
    val subject: String,
    val message: String
)

data class GenericApiResponse(
    val success: Boolean = false,
    val valid: Boolean = false,
    val sent: Boolean = false,
    val message: String? = null,
    val error: String? = null
)
