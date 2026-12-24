package edu.scholaris.portal.ui.screens.dashboard

import android.content.Context
import android.net.Uri
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import edu.scholaris.portal.data.api.AccountDeletionRequestDto
import edu.scholaris.portal.data.api.AssignmentDto
import edu.scholaris.portal.data.api.AssignmentUpsertRequest
import edu.scholaris.portal.data.api.AuditLogDto
import edu.scholaris.portal.data.api.CourseDto
import edu.scholaris.portal.data.api.CourseUpsertRequest
import edu.scholaris.portal.data.api.CreateFeedbackRequest
import edu.scholaris.portal.data.api.DeletedAccountDto
import edu.scholaris.portal.data.api.DepartmentDto
import edu.scholaris.portal.data.api.DepartmentUpsertRequest
import edu.scholaris.portal.data.api.FacultyInviteDto
import edu.scholaris.portal.data.api.FacultyInviteQuotaDto
import edu.scholaris.portal.data.api.GradeAuditEntryDto
import edu.scholaris.portal.data.api.GradeSubmissionRequest
import edu.scholaris.portal.data.api.InquiryRequest
import edu.scholaris.portal.data.api.LoginSessionDto
import edu.scholaris.portal.data.api.NotificationDto
import edu.scholaris.portal.data.api.PortalFeedbackDto
import edu.scholaris.portal.data.api.SubmissionDto
import edu.scholaris.portal.data.api.UserDto
import edu.scholaris.portal.data.api.UserUpsertRequest
import edu.scholaris.portal.data.api.VisitorLogDto
import edu.scholaris.portal.data.repository.AuthRepository
import edu.scholaris.portal.data.repository.PortalRepository
import edu.scholaris.portal.util.NativePortalHelpers
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import java.util.TimeZone
import java.util.UUID

class DashboardViewModel(
    private val authRepository: AuthRepository,
    private val portalRepository: PortalRepository
) : ViewModel() {

    var isLoading by mutableStateOf(false)
    var isActionRunning by mutableStateOf(false)
    var errorMessage by mutableStateOf<String?>(null)
    var noticeMessage by mutableStateOf<String?>(null)

    var courses by mutableStateOf<List<CourseDto>>(emptyList())
    var assignments by mutableStateOf<List<AssignmentDto>>(emptyList())
    var submissions by mutableStateOf<List<SubmissionDto>>(emptyList())
    var notifications by mutableStateOf<List<NotificationDto>>(emptyList())
    var departments by mutableStateOf<List<DepartmentDto>>(emptyList())
    var users by mutableStateOf<List<UserDto>>(emptyList())
    var feedbacks by mutableStateOf<List<PortalFeedbackDto>>(emptyList())
    var auditLogs by mutableStateOf<List<AuditLogDto>>(emptyList())

    // Role-specific live telemetry
    var facultyInvites by mutableStateOf<List<FacultyInviteDto>>(emptyList())
    var inviteQuota by mutableStateOf<FacultyInviteQuotaDto?>(null)
    var deletionRequests by mutableStateOf<List<AccountDeletionRequestDto>>(emptyList())
    var deletedAccounts by mutableStateOf<List<DeletedAccountDto>>(emptyList())
    var visitorLogs by mutableStateOf<List<VisitorLogDto>>(emptyList())
    var loginSessions by mutableStateOf<List<LoginSessionDto>>(emptyList())

    var selectedCourseIdFilter by mutableStateOf<String?>(null)

    var currentUser by mutableStateOf(authRepository.getCurrentUser())
        private set

    val unreadNotificationCount: Int
        get() = notifications.count { !it.read }

    init {
        loadPortalData(forceRefresh = true)
        startRealtimeSyncLoop()
    }

    private fun startRealtimeSyncLoop() {
        viewModelScope.launch {
            while (isActive) {
                delay(18_000)
                if (authRepository.isLoggedIn()) {
                    loadPortalData(forceRefresh = true, silent = true)
                }
            }
        }
    }

    fun clearBanners() {
        errorMessage = null
        noticeMessage = null
    }

    fun showNotice(msg: String) {
        noticeMessage = msg
    }

    fun loadPortalData(forceRefresh: Boolean = true, silent: Boolean = false) {
        currentUser = authRepository.getCurrentUser()
        viewModelScope.launch {
            if (!silent) isLoading = true
            errorMessage = null
            val res = portalRepository.getBootstrapData(forceRefresh = forceRefresh)
            if (!silent) isLoading = false

            res.onSuccess { data ->
                courses = data.courses
                assignments = data.assignments
                submissions = data.submissions
                notifications = data.notifications
                departments = data.departments
                users = data.users
                feedbacks = data.portalFeedback
                auditLogs = data.auditLogs

                val me = authRepository.getCurrentUser()
                val syncedSelf = me?.let { local -> data.users.firstOrNull { it.id == local.id } }
                if (syncedSelf != null) {
                    currentUser = syncedSelf
                    authRepository.updateStoredUser(syncedSelf)
                }

                if (currentUser?.role == "admin") {
                    refreshAdminExtras()
                }
            }.onFailure { err ->
                if (!silent) errorMessage = err.message ?: "Failed to sync with server."
            }
        }
    }

    fun refreshFeedbacks() {
        viewModelScope.launch {
            portalRepository.getFeedbacks().onSuccess { list ->
                feedbacks = list
            }
        }
    }

    fun postFeedback(
        course: CourseDto?,
        category: String,
        rating: Int,
        message: String,
        isAnonymous: Boolean,
        onDone: () -> Unit = {}
    ) {
        val me = currentUser ?: return
        viewModelScope.launch {
            isActionRunning = true
            val res = portalRepository.submitFeedback(
                CreateFeedbackRequest(
                    authorName = me.name,
                    courseId = course?.id,
                    courseCode = course?.courseCode,
                    courseName = course?.courseName,
                    facultyId = course?.facultyId,
                    facultyName = course?.facultyName,
                    category = category,
                    rating = rating,
                    message = message.trim(),
                    isAnonymous = isAnonymous
                )
            )
            isActionRunning = false
            res.onSuccess {
                refreshFeedbacks()
                loadPortalData(forceRefresh = true, silent = true)
                noticeMessage = "Feedback published in real time!"
                onDone()
            }.onFailure {
                errorMessage = it.message ?: "Could not publish feedback."
            }
        }
    }

    fun replyToFeedback(feedbackId: String, reply: String, onDone: () -> Unit = {}) {
        viewModelScope.launch {
            isActionRunning = true
            val res = portalRepository.replyToFeedback(feedbackId, reply.trim())
            isActionRunning = false
            res.onSuccess {
                refreshFeedbacks()
                noticeMessage = "Faculty reply posted!"
                onDone()
            }.onFailure {
                errorMessage = it.message ?: "Could not publish reply."
            }
        }
    }

    fun deleteFeedback(feedbackId: String) {
        viewModelScope.launch {
            isActionRunning = true
            portalRepository.deleteFeedback(feedbackId).onSuccess {
                feedbacks = feedbacks.filterNot { it.id == feedbackId }
                noticeMessage = "Feedback removed."
            }.onFailure {
                errorMessage = it.message
            }
            isActionRunning = false
        }
    }

    // --- Courses & Enrollments & Docs ---

    fun toggleEnrollCourse(course: CourseDto) {
        val me = currentUser ?: return
        val currentlyEnrolled = course.enrolledStudentIds.contains(me.id) || me.enrolledCourseIds.contains(course.id)
        viewModelScope.launch {
            isActionRunning = true
            portalRepository.toggleCourseEnrollment(course, me.id, enroll = !currentlyEnrolled).onSuccess {
                noticeMessage = if (!currentlyEnrolled) {
                    "Enrolled in ${course.courseCode}"
                } else {
                    "Unenrolled from ${course.courseCode}"
                }
                loadPortalData(forceRefresh = true, silent = true)
            }.onFailure {
                errorMessage = it.message
            }
            isActionRunning = false
        }
    }

    fun saveCourse(
        courseCode: String,
        courseName: String,
        departmentId: String,
        credits: Int,
        semester: Int,
        description: String,
        onDone: () -> Unit = {}
    ) {
        val me = currentUser ?: return
        val dept = departments.firstOrNull { it.id == departmentId }
        val courseId = "course-${System.currentTimeMillis()}"
        viewModelScope.launch {
            isActionRunning = true
            portalRepository.upsertCourse(
                CourseUpsertRequest(
                    id = courseId,
                    courseCode = courseCode.trim().uppercase(),
                    courseName = courseName.trim(),
                    departmentId = departmentId,
                    departmentName = dept?.name,
                    facultyId = me.id,
                    facultyName = me.name,
                    facultyIds = listOf(me.id),
                    facultyNames = listOf(me.name),
                    description = description.trim(),
                    credits = credits,
                    semester = semester,
                    status = "active"
                )
            ).onSuccess {
                noticeMessage = "Course $courseCode published."
                loadPortalData(forceRefresh = true, silent = true)
                onDone()
            }.onFailure {
                errorMessage = it.message
            }
            isActionRunning = false
        }
    }

    fun uploadCourseDocument(context: Context, course: CourseDto, uri: Uri) {
        val me = currentUser ?: return
        val fileName = PortalRepository.resolveUriFileName(context, uri)
        viewModelScope.launch {
            isActionRunning = true
            portalRepository.uploadCourseDocument(course, uri, fileName, me).onSuccess {
                noticeMessage = "Uploaded \"$fileName\" to ${course.courseCode}"
                loadPortalData(forceRefresh = true, silent = true)
            }.onFailure {
                errorMessage = it.message
            }
            isActionRunning = false
        }
    }

    // --- Assignments & Grading ---

    fun publishAssignment(
        course: CourseDto,
        title: String,
        description: String,
        instructions: String,
        maxMarks: Int,
        dueAtIso: String,
        allowLate: Boolean,
        allowResubmission: Boolean,
        allowedFileTypes: List<String>,
        onDone: () -> Unit = {}
    ) {
        val me = currentUser ?: return
        val nowIso = PortalRepository.isoNowUtc()
        viewModelScope.launch {
            isActionRunning = true
            portalRepository.upsertAssignment(
                AssignmentUpsertRequest(
                    id = "asg-${System.currentTimeMillis()}-${UUID.randomUUID().toString().take(4)}",
                    courseId = course.id,
                    courseCode = course.courseCode,
                    courseName = course.courseName,
                    facultyId = me.id,
                    facultyName = me.name,
                    title = title.trim(),
                    description = description.trim(),
                    instructions = instructions.trim(),
                    maxMarks = maxMarks.coerceIn(1, 500),
                    publishedAt = nowIso,
                    dueAt = dueAtIso,
                    allowLateSubmission = allowLate,
                    latePenaltyPercentPerDay = if (allowLate) 5 else 0,
                    allowResubmission = allowResubmission,
                    maxResubmissions = if (allowResubmission) 3 else 1,
                    allowedFileTypes = allowedFileTypes.ifEmpty { listOf("all") },
                    maxFileSizeMb = 50,
                    status = "published",
                    createdAt = nowIso
                )
            ).onSuccess {
                noticeMessage = "Assignment published to ${course.courseCode}!"
                loadPortalData(forceRefresh = true, silent = true)
                onDone()
            }.onFailure {
                errorMessage = it.message
            }
            isActionRunning = false
        }
    }

    fun deleteAssignment(assignmentId: String) {
        viewModelScope.launch {
            isActionRunning = true
            portalRepository.deleteAssignment(assignmentId).onSuccess {
                noticeMessage = "Assignment deleted."
                loadPortalData(forceRefresh = true, silent = true)
            }.onFailure {
                errorMessage = it.message
            }
            isActionRunning = false
        }
    }

    fun gradeSubmission(
        submission: SubmissionDto,
        marksObtained: Double,
        maxMarks: Double,
        feedback: String,
        internalNotes: String,
        onDone: () -> Unit = {}
    ) {
        val me = currentUser ?: return
        val nowIso = PortalRepository.isoNowUtc()
        val pct = if (maxMarks > 0) (marksObtained / maxMarks) * 100.0 else 0.0
        val gradeId = submission.grade?.id?.takeIf { it.isNotBlank() } ?: "grd-${System.currentTimeMillis()}"
        viewModelScope.launch {
            isActionRunning = true
            portalRepository.gradeSubmission(
                GradeSubmissionRequest(
                    id = gradeId,
                    submissionId = submission.id,
                    assignmentId = submission.assignmentId,
                    studentId = submission.studentId,
                    facultyId = me.id,
                    facultyName = me.name,
                    marksObtained = marksObtained,
                    maxMarks = maxMarks,
                    percentage = pct,
                    feedback = feedback.trim(),
                    internalNotes = internalNotes.trim().ifBlank { null },
                    privateNotes = null,
                    gradedAt = nowIso,
                    auditTrail = listOf(
                        GradeAuditEntryDto(
                            id = "gat-${System.currentTimeMillis()}",
                            action = if (submission.grade != null) "Grade Updated" else "Grade Published",
                            changedBy = me.name,
                            oldMarks = submission.marksValue,
                            newMarks = marksObtained,
                            at = nowIso
                        )
                    )
                )
            ).onSuccess {
                noticeMessage = "Grade saved for ${submission.studentName}!"
                loadPortalData(forceRefresh = true, silent = true)
                onDone()
            }.onFailure {
                errorMessage = it.message
            }
            isActionRunning = false
        }
    }

    fun retractSubmission(submissionId: String) {
        viewModelScope.launch {
            isActionRunning = true
            portalRepository.retractSubmission(submissionId).onSuccess {
                noticeMessage = "Submission retracted."
                loadPortalData(forceRefresh = true, silent = true)
            }.onFailure {
                errorMessage = it.message
            }
            isActionRunning = false
        }
    }

    // --- Notifications ---

    fun markNotificationRead(id: String) {
        viewModelScope.launch {
            portalRepository.markNotificationRead(id).onSuccess {
                notifications = notifications.map { if (it.id == id) it.copy(read = true) else it }
            }
        }
    }

    fun markAllNotificationsRead() {
        viewModelScope.launch {
            portalRepository.markAllNotificationsRead().onSuccess {
                notifications = notifications.map { it.copy(read = true) }
                noticeMessage = "All notifications marked as read."
            }
        }
    }

    fun deleteNotification(id: String) {
        viewModelScope.launch {
            portalRepository.deleteNotification(id).onSuccess {
                notifications = notifications.filterNot { it.id == id }
            }
        }
    }

    // --- Profile Editing ---

    fun saveOwnProfile(
        name: String,
        phone: String?,
        alternateEmail: String?,
        dob: String?,
        semester: Int?,
        designation: String?,
        bio: String?,
        avatarDataUri: String? = null,
        onDone: () -> Unit = {}
    ) {
        val me = currentUser ?: return
        viewModelScope.launch {
            isActionRunning = true
            val finalAvatar = avatarDataUri ?: me.avatarUrl
            portalRepository.upsertUser(
                UserUpsertRequest(
                    id = me.id,
                    name = name.trim(),
                    email = me.email,
                    phone = phone?.trim()?.takeIf { it.isNotBlank() },
                    alternateEmail = alternateEmail?.trim()?.takeIf { it.isNotBlank() },
                    dob = dob?.trim()?.takeIf { it.isNotBlank() },
                    semester = if (me.role == "student") semester else null,
                    designation = if (me.role != "student") designation?.trim() else null,
                    bio = bio?.trim(),
                    avatarUrl = finalAvatar,
                    avatar = finalAvatar,
                    timezone = TimeZone.getDefault().id
                )
            ).onSuccess {
                val updated = me.copy(
                    name = name.trim(),
                    phone = phone?.trim()?.takeIf { it.isNotBlank() },
                    alternateEmail = alternateEmail?.trim()?.takeIf { it.isNotBlank() },
                    dob = dob?.trim()?.takeIf { it.isNotBlank() },
                    semester = if (me.role == "student") semester else me.semester,
                    designation = if (me.role != "student") designation?.trim() else me.designation,
                    bio = bio?.trim(),
                    avatarUrl = finalAvatar
                )
                currentUser = updated
                authRepository.updateStoredUser(updated)
                noticeMessage = "Profile changes synced cleanly!"
                onDone()
            }.onFailure {
                errorMessage = it.message ?: "Could not save profile."
            }
            isActionRunning = false
        }
    }

    // --- Contact Authority ---

    fun sendInquiry(
        fullName: String,
        email: String,
        studentId: String,
        category: String,
        urgency: String,
        subject: String,
        message: String,
        onDone: () -> Unit = {}
    ) {
        viewModelScope.launch {
            isActionRunning = true
            portalRepository.submitInquiry(
                InquiryRequest(
                    fullName = fullName.trim(),
                    email = email.trim(),
                    studentId = studentId.trim(),
                    category = category,
                    urgency = urgency,
                    subject = subject.trim(),
                    message = message.trim()
                )
            ).onSuccess {
                noticeMessage = "Inquiry delivered to Institutional Support."
                onDone()
            }.onFailure {
                errorMessage = it.message ?: "Unable to send inquiry."
            }
            isActionRunning = false
        }
    }

    // --- Admin Actions ---

    fun refreshAdminExtras() {
        viewModelScope.launch {
            portalRepository.getFacultyInvites().onSuccess { res ->
                facultyInvites = res.invites
                inviteQuota = res.quota
            }
            portalRepository.getAccountDeletionRequests().onSuccess { deletionRequests = it }
            portalRepository.getDeletedAccounts().onSuccess { deletedAccounts = it }
            portalRepository.getVisitorLogs().onSuccess { visitorLogs = it }
            portalRepository.getLoginSessions().onSuccess { loginSessions = it }
        }
    }

    fun generateFacultyInvite() {
        viewModelScope.launch {
            isActionRunning = true
            portalRepository.generateFacultyInvite().onSuccess { res ->
                res.invite?.let { facultyInvites = listOf(it) + facultyInvites }
                inviteQuota = res.quota ?: inviteQuota
                noticeMessage = "Generated Invite Code: ${res.invite?.code}"
            }.onFailure {
                errorMessage = it.message
                refreshAdminExtras()
            }
            isActionRunning = false
        }
    }

    fun revokeFacultyInvite(id: String) {
        viewModelScope.launch {
            isActionRunning = true
            portalRepository.revokeFacultyInvite(id).onSuccess {
                noticeMessage = "Invite code revoked."
                refreshAdminExtras()
            }.onFailure { errorMessage = it.message }
            isActionRunning = false
        }
    }

    fun deleteFacultyInvite(id: String) {
        viewModelScope.launch {
            isActionRunning = true
            portalRepository.deleteFacultyInvite(id).onSuccess {
                facultyInvites = facultyInvites.filterNot { it.id == id }
                noticeMessage = "Invite entry deleted."
            }.onFailure { errorMessage = it.message }
            isActionRunning = false
        }
    }

    fun adminToggleUserStatus(user: UserDto) {
        val nextStatus = if (user.status == "active") "inactive" else "active"
        viewModelScope.launch {
            isActionRunning = true
            portalRepository.upsertUser(
                UserUpsertRequest(
                    id = user.id,
                    name = user.name,
                    email = user.email,
                    role = user.role,
                    status = nextStatus,
                    departmentId = user.departmentId
                )
            ).onSuccess {
                noticeMessage = "${user.name} marked $nextStatus."
                loadPortalData(forceRefresh = true, silent = true)
            }.onFailure { errorMessage = it.message }
            isActionRunning = false
        }
    }

    fun adminCreateUser(
        name: String,
        email: String,
        role: String,
        departmentId: String,
        password: String,
        onDone: () -> Unit = {}
    ) {
        viewModelScope.launch {
            isActionRunning = true
            portalRepository.upsertUser(
                UserUpsertRequest(
                    id = "user-${role.take(3)}-${System.currentTimeMillis()}",
                    name = name.trim(),
                    email = email.trim(),
                    role = role,
                    status = "active",
                    departmentId = departmentId,
                    password = password
                )
            ).onSuccess {
                noticeMessage = "Created $role account for $name."
                loadPortalData(forceRefresh = true, silent = true)
                onDone()
            }.onFailure { errorMessage = it.message }
            isActionRunning = false
        }
    }

    fun adminSaveDepartment(name: String, code: String, head: String, onDone: () -> Unit = {}) {
        viewModelScope.launch {
            isActionRunning = true
            portalRepository.upsertDepartment(
                DepartmentUpsertRequest(
                    id = "dept-${code.lowercase().take(8)}-${System.currentTimeMillis().toString().takeLast(3)}",
                    name = name.trim(),
                    code = code.trim().uppercase(),
                    head = head.trim().ifBlank { "Department Head" },
                    headOfDepartment = head.trim().ifBlank { "Department Head" }
                )
            ).onSuccess {
                noticeMessage = "Department $code saved."
                loadPortalData(forceRefresh = true, silent = true)
                onDone()
            }.onFailure { errorMessage = it.message }
            isActionRunning = false
        }
    }

    fun adminDeleteDepartment(id: String) {
        viewModelScope.launch {
            isActionRunning = true
            portalRepository.deleteDepartment(id).onSuccess {
                noticeMessage = "Department deleted."
                loadPortalData(forceRefresh = true, silent = true)
            }.onFailure { errorMessage = it.message }
            isActionRunning = false
        }
    }

    fun adminReviewDeletionRequest(requestId: String, decision: String) {
        viewModelScope.launch {
            isActionRunning = true
            portalRepository.reviewDeletionRequest(requestId, decision).onSuccess {
                noticeMessage = "Deletion request $decision."
                refreshAdminExtras()
            }.onFailure { errorMessage = it.message }
            isActionRunning = false
        }
    }

    fun downloadAndOpenFile(context: Context, keyOrUrl: String, fileName: String) {
        viewModelScope.launch {
            isActionRunning = true
            portalRepository.downloadFileToCache(keyOrUrl, fileName).onSuccess { file ->
                NativePortalHelpers.openFileWithSystemViewer(context, file)
            }.onFailure {
                errorMessage = it.message ?: "Failed to download file."
            }
            isActionRunning = false
        }
    }
}
