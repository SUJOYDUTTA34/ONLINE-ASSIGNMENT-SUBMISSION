package edu.scholaris.portal.data.api

import com.google.gson.annotations.SerializedName

data class VerifyCredentialsRequest(
    val identifier: String,
    val password: String,
    val timezone: String = "UTC",
    val clientPlatform: String = "mobile",
    val preferredRole: String? = null
)

data class VerifyCredentialsResponse(
    val valid: Boolean = false,
    val user: UserDto? = null,
    val sessionToken: String? = null,
    val requiresTwoFactor: Boolean = false,
    val challengeId: String? = null,
    val twoFactorMethod: String? = null,
    val maskedTarget: String? = null,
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

data class RegisterUserRequest(
    val id: String,
    val name: String,
    val email: String,
    val password: String,
    val role: String, // "student" or "faculty"
    val departmentId: String,
    val studentIdNumber: String? = null,
    val facultyInviteCode: String? = null,
    val status: String = "active"
)

data class RegisterUserResponse(
    val success: Boolean = false,
    val sessionToken: String? = null,
    val institutionalId: String? = null,
    val error: String? = null
)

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
    val notifications: List<NotificationDto> = emptyList()
)

data class UserDto(
    val id: String,
    val name: String,
    val email: String,
    val role: String = "student",
    val avatarUrl: String? = null,
    val departmentId: String? = null,
    val departmentName: String? = null,
    val studentIdNumber: String? = null,
    val employeeIdNumber: String? = null,
    val twoFactorEnabled: Boolean = false,
    val twoFactorMethod: String? = null,
    val phone: String? = null,
    val status: String = "active",
    val joinedDate: String? = null
)

data class DepartmentDto(
    val id: String,
    val name: String,
    val code: String = "",
    val head: String? = null,
    val status: String = "active"
)

data class CourseDto(
    val id: String,
    val courseCode: String = "",
    val courseName: String = "",
    val departmentId: String? = null,
    val departmentName: String? = null,
    val facultyId: String? = null,
    val facultyName: String? = null,
    val description: String = "",
    val credits: Int = 3,
    val status: String = "active"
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
    val createdAt: String = ""
)

data class SubmissionDto(
    val id: String,
    val assignmentId: String,
    val studentId: String,
    val studentName: String = "",
    val studentEmail: String = "",
    val studentIdNumber: String? = null,
    val fileKey: String? = null,
    val fileName: String? = null,
    val fileSize: String? = null,
    val mimeType: String? = null,
    val submissionDate: String? = null,
    val status: String = "submitted",
    val version: Int = 1,
    val receiptId: String? = null,
    val grade: Double? = null,
    val feedback: String? = null
)

data class NotificationDto(
    val id: String,
    val userId: String = "",
    val title: String = "",
    val message: String = "",
    val read: Boolean = false,
    val createdAt: String = ""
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
    val error: String? = null
)

data class CreateSubmissionRequest(
    val id: String,
    val assignmentId: String,
    val studentId: String,
    val studentName: String,
    val studentEmail: String,
    val studentIdNumber: String? = null,
    val fileKey: String,
    val fileName: String,
    val fileSize: String,
    val mimeType: String,
    val submissionDate: String,
    val status: String = "submitted",
    val version: Int = 1,
    val receiptId: String
)

data class GenericApiResponse(
    val success: Boolean = false,
    val message: String? = null,
    val error: String? = null
)
