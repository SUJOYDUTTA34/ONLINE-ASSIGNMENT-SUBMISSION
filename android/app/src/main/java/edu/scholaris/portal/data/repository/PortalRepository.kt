package edu.scholaris.portal.data.repository

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import android.webkit.MimeTypeMap
import edu.scholaris.portal.data.api.AccountDeletionRequestDto
import edu.scholaris.portal.data.api.ApiClient
import edu.scholaris.portal.data.api.AssignmentDto
import edu.scholaris.portal.data.api.AssignmentUpsertRequest
import edu.scholaris.portal.data.api.BootstrapDataDto
import edu.scholaris.portal.data.api.ChangePasswordRequest
import edu.scholaris.portal.data.api.CourseDocumentDto
import edu.scholaris.portal.data.api.CourseDto
import edu.scholaris.portal.data.api.CourseUpsertRequest
import edu.scholaris.portal.data.api.CreateDeletionRequestBody
import edu.scholaris.portal.data.api.CreateFeedbackRequest
import edu.scholaris.portal.data.api.CreateSubmissionRequest
import edu.scholaris.portal.data.api.DeletedAccountDto
import edu.scholaris.portal.data.api.DepartmentDto
import edu.scholaris.portal.data.api.DepartmentUpsertRequest
import edu.scholaris.portal.data.api.FacultyInviteGenerateResponse
import edu.scholaris.portal.data.api.FacultyInvitesListResponse
import edu.scholaris.portal.data.api.FeedbackReplyRequest
import edu.scholaris.portal.data.api.GradeSubmissionRequest
import edu.scholaris.portal.data.api.InquiryRequest
import edu.scholaris.portal.data.api.LoginSessionDto
import edu.scholaris.portal.data.api.NotificationDto
import edu.scholaris.portal.data.api.PortalFeedbackDto
import edu.scholaris.portal.data.api.ReviewDeletionRequestBody
import edu.scholaris.portal.data.api.SubmissionFileDto
import edu.scholaris.portal.data.api.SubmitAssignmentResponse
import edu.scholaris.portal.data.api.TelegramConnectStartResponse
import edu.scholaris.portal.data.api.TelegramConnectVerifyRequest
import edu.scholaris.portal.data.api.TelegramConnectVerifyResponse
import edu.scholaris.portal.data.api.ToggleTwoFactorRequest
import edu.scholaris.portal.data.api.ToggleTwoFactorResponse
import edu.scholaris.portal.data.api.UserDto
import edu.scholaris.portal.data.api.UserUpsertRequest
import edu.scholaris.portal.data.api.VisitorLogDto
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.MultipartBody
import okhttp3.Request
import okhttp3.RequestBody.Companion.asRequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.UUID

class PortalRepository(private val context: Context) {

    private val api = ApiClient.apiService
    private val _bootstrapFlow = MutableStateFlow<BootstrapDataDto?>(null)
    val bootstrapFlow: StateFlow<BootstrapDataDto?> = _bootstrapFlow.asStateFlow()

    @Volatile
    private var cachedData: BootstrapDataDto? = null

    private fun extractError(raw: String?, fallback: String): String {
        if (raw.isNullOrBlank()) return fallback
        return try {
            val obj = JSONObject(raw)
            obj.optString("error").takeIf { it.isNotBlank() }
                ?: obj.optString("message").takeIf { it.isNotBlank() }
                ?: fallback
        } catch (_: Exception) {
            fallback
        }
    }

    fun getCachedData(): BootstrapDataDto? = cachedData

    suspend fun getBootstrapData(forceRefresh: Boolean = false): Result<BootstrapDataDto> =
        withContext(Dispatchers.IO) {
            if (!forceRefresh && cachedData != null) {
                return@withContext Result.success(cachedData!!)
            }
            try {
                val response = api.getBootstrap()
                if (response.isSuccessful) {
                    val data = response.body()?.data
                    if (data != null) {
                        cachedData = data
                        _bootstrapFlow.value = data
                        Result.success(data)
                    } else {
                        Result.failure(Exception("Portal returned empty payload."))
                    }
                } else {
                    Result.failure(Exception(extractError(response.errorBody()?.string(), "Failed to sync portal (HTTP ${response.code()})")))
                }
            } catch (e: Exception) {
                if (cachedData != null && !forceRefresh) {
                    Result.success(cachedData!!)
                } else {
                    Result.failure(e)
                }
            }
        }

    // --- Submissions & Vault Uploads ---

    suspend fun submitAssignment(
        assignment: AssignmentDto,
        user: UserDto,
        fileUri: Uri?,
        fileName: String?,
        submissionUrl: String? = null,
        comments: String? = null,
        existingVersion: Int = 0
    ): Result<SubmitAssignmentResponse> = withContext(Dispatchers.IO) {
        val subId = "sub-${System.currentTimeMillis()}-${UUID.randomUUID().toString().take(6)}"
        val receiptId = "REC-${System.currentTimeMillis().toString(36).uppercase()}-${UUID.randomUUID().toString().take(4).uppercase()}"
        val nowIso = isoNowUtc()
        val nextVersion = existingVersion + 1

        try {
            if (fileUri != null && !fileName.isNullOrBlank()) {
                val tempFile = createTempFileFromUri(context, fileUri, fileName)
                    ?: return@withContext Result.failure(Exception("Unable to read selected file from storage."))
                val mimeType = context.contentResolver.getType(fileUri)
                    ?: MimeTypeMap.getSingleton()
                        .getMimeTypeFromExtension(tempFile.extension.lowercase())
                    ?: "application/octet-stream"

                val requestFile = tempFile.asRequestBody(mimeType.toMediaTypeOrNull())
                val body = MultipartBody.Part.createFormData("assignmentFile", tempFile.name, requestFile)
                val textType = "text/plain".toMediaTypeOrNull()

                val uploadResponse = api.uploadAssignmentFile(
                    assignmentId = assignment.id,
                    file = body,
                    assignmentTitle = assignment.title.toRequestBody(textType),
                    courseId = assignment.courseId.toRequestBody(textType),
                    courseCode = assignment.courseCode.toRequestBody(textType),
                    courseName = assignment.courseName.toRequestBody(textType),
                    submissionId = subId.toRequestBody(textType),
                    receiptId = receiptId.toRequestBody(textType),
                    version = nextVersion.toString().toRequestBody(textType),
                    allowedTypes = (assignment.allowedFileTypes.takeIf { it.isNotEmpty() }?.joinToString(",") ?: "all").toRequestBody(textType),
                    maxFileSizeMb = assignment.maxFileSizeMb.toString().toRequestBody(textType)
                )

                tempFile.delete()

                if (!uploadResponse.isSuccessful || uploadResponse.body()?.success != true) {
                    val err = extractError(uploadResponse.errorBody()?.string(), uploadResponse.body()?.message ?: "Upload failed (HTTP ${uploadResponse.code()})")
                    return@withContext Result.failure(Exception(err))
                }

                val uploadResult = uploadResponse.body()!!
                val fKey = uploadResult.fileKey ?: uploadResult.metadata?.fileKey ?: ""
                val fName = uploadResult.filename ?: uploadResult.metadata?.originalName ?: fileName
                val fSize = uploadResult.fileSize ?: uploadResult.metadata?.sizeFormatted ?: formatFileSize(tempFile.length())
                val fMime = uploadResult.mimeType ?: mimeType
                val fUrl = uploadResult.metadata?.url ?: if (fKey.isNotBlank()) "/api/files/download/$fKey" else null

                val createRes = api.createSubmissionRecord(
                    CreateSubmissionRequest(
                        id = uploadResult.submissionId ?: subId,
                        assignmentId = assignment.id,
                        assignmentTitle = assignment.title,
                        courseId = assignment.courseId,
                        courseCode = assignment.courseCode,
                        courseName = assignment.courseName,
                        studentId = user.id,
                        studentName = user.name,
                        studentEmail = user.email,
                        studentIdNumber = user.studentIdNumber,
                        fileKey = fKey,
                        fileName = fName,
                        fileSize = fSize,
                        mimeType = fMime,
                        submittedAt = nowIso,
                        status = "submitted",
                        version = nextVersion,
                        receiptId = uploadResult.receiptId ?: receiptId,
                        comments = comments,
                        submissionUrl = submissionUrl,
                        files = listOf(
                            SubmissionFileDto(
                                id = "sf-${UUID.randomUUID().toString().take(8)}",
                                name = fName,
                                size = fSize,
                                type = fMime,
                                url = fUrl,
                                fileKey = fKey
                            )
                        )
                    )
                )

                if (!createRes.isSuccessful || createRes.body()?.success != true) {
                    return@withContext Result.failure(
                        Exception(extractError(createRes.errorBody()?.string(), "Failed to save submission record."))
                    )
                }

                getBootstrapData(forceRefresh = true)
                return@withContext Result.success(uploadResult)
            } else if (!submissionUrl.isNullOrBlank()) {
                val createRes = api.createSubmissionRecord(
                    CreateSubmissionRequest(
                        id = subId,
                        assignmentId = assignment.id,
                        assignmentTitle = assignment.title,
                        courseId = assignment.courseId,
                        courseCode = assignment.courseCode,
                        courseName = assignment.courseName,
                        studentId = user.id,
                        studentName = user.name,
                        studentEmail = user.email,
                        studentIdNumber = user.studentIdNumber,
                        fileName = submissionUrl,
                        submittedAt = nowIso,
                        status = "submitted",
                        version = nextVersion,
                        receiptId = receiptId,
                        comments = comments,
                        submissionUrl = submissionUrl,
                        files = emptyList()
                    )
                )
                if (!createRes.isSuccessful || createRes.body()?.success != true) {
                    return@withContext Result.failure(
                        Exception(extractError(createRes.errorBody()?.string(), "Could not submit link."))
                    )
                }
                getBootstrapData(forceRefresh = true)
                return@withContext Result.success(
                    SubmitAssignmentResponse(success = true, receiptId = receiptId, submissionId = subId, filename = submissionUrl)
                )
            } else {
                return@withContext Result.failure(Exception("Select a file or provide a repository/document URL."))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun retractSubmission(submissionId: String): Result<Unit> = withContext(Dispatchers.IO) {
        try {
            val res = api.deleteSubmission(submissionId)
            if (res.isSuccessful && res.body()?.success == true) {
                getBootstrapData(forceRefresh = true)
                Result.success(Unit)
            } else {
                Result.failure(Exception(extractError(res.errorBody()?.string(), "Cannot retract submission.")))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun gradeSubmission(request: GradeSubmissionRequest): Result<Unit> = withContext(Dispatchers.IO) {
        try {
            val res = api.gradeSubmission(request.submissionId, request)
            if (res.isSuccessful && res.body()?.success == true) {
                getBootstrapData(forceRefresh = true)
                Result.success(Unit)
            } else {
                Result.failure(Exception(extractError(res.errorBody()?.string(), "Failed to publish grade.")))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    // --- Courses & Assignments ---

    suspend fun toggleCourseEnrollment(course: CourseDto, studentId: String, enroll: Boolean): Result<Unit> =
        withContext(Dispatchers.IO) {
            val updatedIds = if (enroll) {
                (course.enrolledStudentIds + studentId).distinct()
            } else {
                course.enrolledStudentIds.filter { it != studentId }
            }
            upsertCourse(
                CourseUpsertRequest(
                    id = course.id,
                    courseCode = course.courseCode,
                    courseName = course.courseName,
                    departmentId = course.departmentId ?: "dept-1",
                    departmentName = course.departmentName,
                    facultyId = course.facultyId,
                    facultyName = course.facultyName,
                    facultyIds = course.facultyIds,
                    facultyNames = course.facultyNames,
                    enrolledStudentIds = updatedIds,
                    description = course.description,
                    credits = course.credits,
                    semester = course.semester,
                    status = course.status,
                    documents = course.documents
                )
            )
        }

    suspend fun upsertCourse(request: CourseUpsertRequest): Result<Unit> = withContext(Dispatchers.IO) {
        try {
            val res = api.upsertCourse(request)
            if (res.isSuccessful && res.body()?.success == true) {
                getBootstrapData(forceRefresh = true)
                Result.success(Unit)
            } else {
                Result.failure(Exception(extractError(res.errorBody()?.string(), "Failed to save course.")))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun uploadCourseDocument(
        course: CourseDto,
        fileUri: Uri,
        fileName: String,
        uploader: UserDto
    ): Result<Unit> = withContext(Dispatchers.IO) {
        try {
            val tempFile = createTempFileFromUri(context, fileUri, fileName)
                ?: return@withContext Result.failure(Exception("Could not read selected file."))
            val mimeType = context.contentResolver.getType(fileUri)
                ?: MimeTypeMap.getSingleton().getMimeTypeFromExtension(tempFile.extension.lowercase())
                ?: "application/pdf"
            val part = MultipartBody.Part.createFormData(
                "file",
                tempFile.name,
                tempFile.asRequestBody(mimeType.toMediaTypeOrNull())
            )
            val textType = "text/plain".toMediaTypeOrNull()
            val upRes = api.uploadCourseDocument(
                file = part,
                courseId = course.id.toRequestBody(textType),
                courseCode = course.courseCode.toRequestBody(textType),
                courseName = course.courseName.toRequestBody(textType),
                docName = tempFile.name.toRequestBody(textType)
            )
            tempFile.delete()
            if (!upRes.isSuccessful || upRes.body()?.success != true) {
                return@withContext Result.failure(
                    Exception(extractError(upRes.errorBody()?.string(), "Failed to upload document."))
                )
            }
            val meta = upRes.body()!!
            val fKey = meta.fileKey ?: meta.metadata?.fileKey ?: ""
            val doc = CourseDocumentDto(
                id = "cdoc-${System.currentTimeMillis()}",
                name = tempFile.name,
                fileName = tempFile.name,
                size = meta.fileSize ?: meta.metadata?.sizeFormatted ?: formatFileSize(tempFile.length()),
                type = mimeType,
                url = meta.metadata?.url ?: if (fKey.isNotBlank()) "/api/files/download/$fKey" else null,
                fileKey = fKey,
                uploadedById = uploader.id,
                uploadedByName = uploader.name,
                uploadedAt = isoNowUtc()
            )
            upsertCourse(
                CourseUpsertRequest(
                    id = course.id,
                    courseCode = course.courseCode,
                    courseName = course.courseName,
                    departmentId = course.departmentId ?: "dept-1",
                    departmentName = course.departmentName,
                    facultyId = course.facultyId,
                    facultyName = course.facultyName,
                    facultyIds = course.facultyIds,
                    facultyNames = course.facultyNames,
                    enrolledStudentIds = course.enrolledStudentIds,
                    description = course.description,
                    credits = course.credits,
                    semester = course.semester,
                    status = course.status,
                    documents = listOf(doc) + course.documents
                )
            )
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun upsertAssignment(request: AssignmentUpsertRequest): Result<Unit> = withContext(Dispatchers.IO) {
        try {
            val res = api.upsertAssignment(request)
            if (res.isSuccessful && res.body()?.success == true) {
                getBootstrapData(forceRefresh = true)
                Result.success(Unit)
            } else {
                Result.failure(Exception(extractError(res.errorBody()?.string(), "Failed to publish assignment.")))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun deleteAssignment(assignmentId: String): Result<Unit> = withContext(Dispatchers.IO) {
        try {
            val res = api.deleteAssignment(assignmentId)
            if (res.isSuccessful && res.body()?.success == true) {
                getBootstrapData(forceRefresh = true)
                Result.success(Unit)
            } else {
                Result.failure(Exception(extractError(res.errorBody()?.string(), "Could not delete assignment.")))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    // --- Feedback Hub ---

    suspend fun getFeedbacks(): Result<List<PortalFeedbackDto>> = withContext(Dispatchers.IO) {
        try {
            val res = api.getFeedbacks()
            if (res.isSuccessful && res.body()?.success == true) {
                Result.success(res.body()?.feedbacks.orEmpty())
            } else {
                Result.failure(Exception(extractError(res.errorBody()?.string(), "Failed to load feedback.")))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun submitFeedback(request: CreateFeedbackRequest): Result<PortalFeedbackDto?> =
        withContext(Dispatchers.IO) {
            try {
                val res = api.createFeedback(request)
                if (res.isSuccessful && res.body()?.success == true) {
                    getBootstrapData(forceRefresh = true)
                    Result.success(res.body()?.feedback)
                } else {
                    Result.failure(Exception(extractError(res.errorBody()?.string(), "Could not publish feedback.")))
                }
            } catch (e: Exception) {
                Result.failure(e)
            }
        }

    suspend fun replyToFeedback(feedbackId: String, reply: String): Result<PortalFeedbackDto?> =
        withContext(Dispatchers.IO) {
            try {
                val res = api.replyToFeedback(feedbackId, FeedbackReplyRequest(reply))
                if (res.isSuccessful && res.body()?.success == true) {
                    getBootstrapData(forceRefresh = true)
                    Result.success(res.body()?.feedback)
                } else {
                    Result.failure(Exception(extractError(res.errorBody()?.string(), "Could not post reply.")))
                }
            } catch (e: Exception) {
                Result.failure(e)
            }
        }

    suspend fun deleteFeedback(feedbackId: String): Result<Unit> = withContext(Dispatchers.IO) {
        try {
            val res = api.deleteFeedback(feedbackId)
            if (res.isSuccessful && res.body()?.success == true) {
                getBootstrapData(forceRefresh = true)
                Result.success(Unit)
            } else {
                Result.failure(Exception(extractError(res.errorBody()?.string(), "Could not delete feedback.")))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    // --- Notifications ---

    suspend fun fetchNotifications(): Result<List<NotificationDto>> = withContext(Dispatchers.IO) {
        try {
            val res = api.getNotifications()
            if (res.isSuccessful && res.body()?.success == true) {
                Result.success(res.body()?.notifications.orEmpty())
            } else {
                Result.failure(Exception(extractError(res.errorBody()?.string(), "Failed to fetch notifications.")))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun markNotificationRead(id: String): Result<Unit> = withContext(Dispatchers.IO) {
        try {
            val res = api.markNotificationRead(id)
            if (res.isSuccessful) {
                getBootstrapData(forceRefresh = true)
                Result.success(Unit)
            } else {
                Result.failure(Exception("Could not mark notification read."))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun markAllNotificationsRead(): Result<Unit> = withContext(Dispatchers.IO) {
        try {
            val res = api.markAllNotificationsRead()
            if (res.isSuccessful) {
                getBootstrapData(forceRefresh = true)
                Result.success(Unit)
            } else {
                Result.failure(Exception("Failed to mark all notifications read."))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun deleteNotification(id: String): Result<Unit> = withContext(Dispatchers.IO) {
        try {
            val res = api.deleteNotification(id)
            if (res.isSuccessful) {
                getBootstrapData(forceRefresh = true)
                Result.success(Unit)
            } else {
                Result.failure(Exception("Failed to remove notification."))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    // --- Users, Profile, Password, 2FA, Telegram, Account Deletion ---

    suspend fun upsertUser(request: UserUpsertRequest): Result<Unit> = withContext(Dispatchers.IO) {
        try {
            val res = api.upsertUser(request)
            if (res.isSuccessful && res.body()?.success == true) {
                getBootstrapData(forceRefresh = true)
                Result.success(Unit)
            } else {
                Result.failure(Exception(extractError(res.errorBody()?.string(), "Could not save user profile.")))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun deleteUser(userId: String): Result<Unit> = withContext(Dispatchers.IO) {
        try {
            val res = api.deleteUser(userId)
            if (res.isSuccessful && res.body()?.success == true) {
                getBootstrapData(forceRefresh = true)
                Result.success(Unit)
            } else {
                Result.failure(Exception(extractError(res.errorBody()?.string(), "Could not delete user.")))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun changePassword(userId: String, currentPass: String, newPass: String): Result<Unit> =
        withContext(Dispatchers.IO) {
            try {
                val res = api.changePassword(userId, ChangePasswordRequest(currentPass, newPass))
                if (res.isSuccessful && res.body()?.success == true) {
                    Result.success(Unit)
                } else {
                    Result.failure(Exception(extractError(res.errorBody()?.string(), "Password change failed.")))
                }
            } catch (e: Exception) {
                Result.failure(e)
            }
        }

    suspend fun toggleTwoFactor(
        userId: String,
        enabled: Boolean,
        method: String,
        phone: String? = null
    ): Result<ToggleTwoFactorResponse> = withContext(Dispatchers.IO) {
        try {
            val res = api.toggleTwoFactor(userId, ToggleTwoFactorRequest(enabled, method, phone))
            if (res.isSuccessful && res.body()?.success == true) {
                getBootstrapData(forceRefresh = true)
                Result.success(res.body()!!)
            } else {
                Result.failure(Exception(extractError(res.errorBody()?.string(), "2FA update failed.")))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun startTelegramConnect(userId: String): Result<TelegramConnectStartResponse> =
        withContext(Dispatchers.IO) {
            try {
                val res = api.startTelegramConnect(userId)
                if (res.isSuccessful && res.body()?.success == true) {
                    Result.success(res.body()!!)
                } else {
                    Result.failure(Exception(extractError(res.errorBody()?.string(), "Could not start Telegram pairing.")))
                }
            } catch (e: Exception) {
                Result.failure(e)
            }
        }

    suspend fun verifyTelegramConnect(
        userId: String,
        username: String?,
        code: String?
    ): Result<TelegramConnectVerifyResponse> = withContext(Dispatchers.IO) {
        try {
            val res = api.verifyTelegramConnect(userId, TelegramConnectVerifyRequest(telegramUsername = username, code = code))
            if (res.isSuccessful && res.body()?.success == true) {
                getBootstrapData(forceRefresh = true)
                Result.success(res.body()!!)
            } else {
                Result.failure(Exception(extractError(res.errorBody()?.string(), "Could not verify Telegram pairing.")))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun disconnectTelegram(userId: String): Result<Unit> = withContext(Dispatchers.IO) {
        try {
            val res = api.disconnectTelegram(userId)
            if (res.isSuccessful && res.body()?.success == true) {
                getBootstrapData(forceRefresh = true)
                Result.success(Unit)
            } else {
                Result.failure(Exception(extractError(res.errorBody()?.string(), "Could not unlink Telegram.")))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun getAccountDeletionRequests(): Result<List<AccountDeletionRequestDto>> =
        withContext(Dispatchers.IO) {
            try {
                val res = api.getAccountDeletionRequests()
                if (res.isSuccessful && res.body()?.success == true) {
                    Result.success(res.body()?.requests.orEmpty())
                } else {
                    Result.failure(Exception("Could not load deletion requests."))
                }
            } catch (e: Exception) {
                Result.failure(e)
            }
        }

    suspend fun requestAccountDeletion(body: CreateDeletionRequestBody): Result<AccountDeletionRequestDto?> =
        withContext(Dispatchers.IO) {
            try {
                val res = api.createAccountDeletionRequest(body)
                if (res.isSuccessful && res.body()?.success == true) {
                    Result.success(res.body()?.request)
                } else {
                    Result.failure(Exception(extractError(res.errorBody()?.string(), "Failed to submit deletion request.")))
                }
            } catch (e: Exception) {
                Result.failure(e)
            }
        }

    suspend fun reviewDeletionRequest(requestId: String, decision: String): Result<Unit> =
        withContext(Dispatchers.IO) {
            try {
                val res = api.reviewAccountDeletionRequest(requestId, ReviewDeletionRequestBody(decision))
                if (res.isSuccessful && res.body()?.success == true) {
                    getBootstrapData(forceRefresh = true)
                    Result.success(Unit)
                } else {
                    Result.failure(Exception(extractError(res.errorBody()?.string(), "Review failed.")))
                }
            } catch (e: Exception) {
                Result.failure(e)
            }
        }

    suspend fun completeAccountDeletion(userId: String): Result<Unit> = withContext(Dispatchers.IO) {
        try {
            val res = api.completeAccountDeletion(userId)
            if (res.isSuccessful && res.body()?.success == true) {
                Result.success(Unit)
            } else {
                Result.failure(Exception(extractError(res.errorBody()?.string(), "Account deletion could not be completed.")))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun getDeletedAccounts(): Result<List<DeletedAccountDto>> = withContext(Dispatchers.IO) {
        try {
            val res = api.getDeletedAccounts()
            if (res.isSuccessful && res.body()?.success == true) {
                Result.success(res.body()?.deletedAccounts.orEmpty())
            } else {
                Result.failure(Exception("Could not load deleted accounts."))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    // --- Admin Directory, Invites, & Logs ---

    suspend fun upsertDepartment(request: DepartmentUpsertRequest): Result<Unit> =
        withContext(Dispatchers.IO) {
            try {
                val res = api.upsertDepartment(request)
                if (res.isSuccessful && res.body()?.success == true) {
                    getBootstrapData(forceRefresh = true)
                    Result.success(Unit)
                } else {
                    Result.failure(Exception(extractError(res.errorBody()?.string(), "Could not save department.")))
                }
            } catch (e: Exception) {
                Result.failure(e)
            }
        }

    suspend fun deleteDepartment(id: String): Result<Unit> = withContext(Dispatchers.IO) {
        try {
            val res = api.deleteDepartment(id)
            if (res.isSuccessful && res.body()?.success == true) {
                getBootstrapData(forceRefresh = true)
                Result.success(Unit)
            } else {
                Result.failure(Exception(extractError(res.errorBody()?.string(), "Could not delete department.")))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun getFacultyInvites(): Result<FacultyInvitesListResponse> = withContext(Dispatchers.IO) {
        try {
            val res = api.getFacultyInvites()
            if (res.isSuccessful && res.body()?.success == true) {
                Result.success(res.body()!!)
            } else {
                Result.failure(Exception(extractError(res.errorBody()?.string(), "Could not load invite codes.")))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun generateFacultyInvite(): Result<FacultyInviteGenerateResponse> =
        withContext(Dispatchers.IO) {
            try {
                val res = api.generateFacultyInvite()
                if (res.isSuccessful && res.body()?.success == true) {
                    Result.success(res.body()!!)
                } else {
                    Result.failure(Exception(extractError(res.errorBody()?.string(), "Could not generate invite code.")))
                }
            } catch (e: Exception) {
                Result.failure(e)
            }
        }

    suspend fun revokeFacultyInvite(id: String): Result<Unit> = withContext(Dispatchers.IO) {
        try {
            val res = api.revokeFacultyInvite(id)
            if (res.isSuccessful && res.body()?.success == true) {
                Result.success(Unit)
            } else {
                Result.failure(Exception(extractError(res.errorBody()?.string(), "Could not revoke invite code.")))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun deleteFacultyInvite(id: String): Result<Unit> = withContext(Dispatchers.IO) {
        try {
            val res = api.deleteFacultyInvite(id)
            if (res.isSuccessful && res.body()?.success == true) {
                Result.success(Unit)
            } else {
                Result.failure(Exception(extractError(res.errorBody()?.string(), "Could not delete invite code.")))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun getVisitorLogs(): Result<List<VisitorLogDto>> = withContext(Dispatchers.IO) {
        try {
            val res = api.getVisitorLogs()
            if (res.isSuccessful && res.body()?.success == true) {
                Result.success(res.body()?.visitors.orEmpty())
            } else {
                Result.failure(Exception("Could not load visitor telemetry."))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun getLoginSessions(): Result<List<LoginSessionDto>> = withContext(Dispatchers.IO) {
        try {
            val res = api.getLoginSessions()
            if (res.isSuccessful && res.body()?.success == true) {
                Result.success(res.body()?.sessions.orEmpty())
            } else {
                Result.failure(Exception("Could not load login sessions."))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun submitInquiry(request: InquiryRequest): Result<Unit> = withContext(Dispatchers.IO) {
        try {
            val res = api.submitInquiry(request)
            if (res.isSuccessful && res.body()?.success == true) {
                Result.success(Unit)
            } else {
                Result.failure(Exception(extractError(res.errorBody()?.string(), "Could not send inquiry.")))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    // --- Native Protected File Downloads (OkHttp with Bearer token -> local file for Share / Open) ---

    suspend fun downloadFileToCache(
        fileKeyOrUrl: String,
        displayFileName: String
    ): Result<File> = withContext(Dispatchers.IO) {
        try {
            val targetPath = if (fileKeyOrUrl.startsWith("http") || fileKeyOrUrl.startsWith("/")) {
                fileKeyOrUrl
            } else {
                "/api/files/download/$fileKeyOrUrl"
            }
            val fullUrl = ApiClient.resolveAbsoluteUrl(targetPath)
            val request = Request.Builder().url(fullUrl).get().build()
            ApiClient.okHttpClient.newCall(request).execute().use { response ->
                if (!response.isSuccessful) {
                    return@withContext Result.failure(Exception("Download failed (HTTP ${response.code})"))
                }
                val body = response.body ?: return@withContext Result.failure(Exception("Empty file response"))
                val safeName = displayFileName.replace(Regex("[^a-zA-Z0-9._-]"), "_")
                val dir = File(context.cacheDir, "downloads").apply { mkdirs() }
                val dest = File(dir, safeName)
                body.byteStream().use { input ->
                    FileOutputStream(dest).use { output ->
                        input.copyTo(output)
                    }
                }
                Result.success(dest)
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    // --- Helpers ---

    private fun createTempFileFromUri(context: Context, uri: Uri, fileName: String): File? {
        return try {
            val inputStream = context.contentResolver.openInputStream(uri) ?: return null
            val safeName = fileName.replace(Regex("[^a-zA-Z0-9._-]"), "_")
            val tempFile = File(context.cacheDir, safeName)
            FileOutputStream(tempFile).use { output ->
                inputStream.use { input ->
                    input.copyTo(output)
                }
            }
            tempFile
        } catch (_: Exception) {
            null
        }
    }

    private fun formatFileSize(bytes: Long): String = when {
        bytes < 1024 -> "$bytes B"
        bytes < 1024 * 1024 -> String.format(Locale.US, "%.1f KB", bytes / 1024.0)
        else -> String.format(Locale.US, "%.2f MB", bytes / (1024.0 * 1024.0))
    }

    companion object {
        fun resolveUriFileName(context: Context, uri: Uri): String {
            var name = "coursework_${System.currentTimeMillis()}"
            context.contentResolver.query(uri, null, null, null, null)?.use { cursor ->
                if (cursor.moveToFirst()) {
                    val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                    if (idx >= 0) {
                        val candidate = cursor.getString(idx)
                        if (!candidate.isNullOrBlank()) name = candidate
                    }
                }
            }
            return name
        }

        fun isoNowUtc(): String {
            val sdf = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
            sdf.timeZone = TimeZone.getTimeZone("UTC")
            return sdf.format(Date())
        }
    }
}
