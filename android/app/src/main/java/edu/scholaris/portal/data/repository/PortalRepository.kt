package edu.scholaris.portal.data.repository

import android.content.Context
import android.net.Uri
import edu.scholaris.portal.data.api.ApiClient
import edu.scholaris.portal.data.api.AssignmentDto
import edu.scholaris.portal.data.api.BootstrapDataDto
import edu.scholaris.portal.data.api.CourseDto
import edu.scholaris.portal.data.api.CreateSubmissionRequest
import edu.scholaris.portal.data.api.DepartmentDto
import edu.scholaris.portal.data.api.NotificationDto
import edu.scholaris.portal.data.api.SubmissionDto
import edu.scholaris.portal.data.api.SubmitAssignmentResponse
import edu.scholaris.portal.data.api.UserDto
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.MultipartBody
import okhttp3.RequestBody.Companion.asRequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.File
import java.io.FileOutputStream
import java.io.InputStream
import java.util.UUID

class PortalRepository(private val context: Context) {

    @Volatile
    private var cachedData: BootstrapDataDto? = null

    suspend fun getBootstrapData(forceRefresh: Boolean = false): Result<BootstrapDataDto> =
        withContext(Dispatchers.IO) {
            if (!forceRefresh && cachedData != null) {
                return@withContext Result.success(cachedData!!)
            }
            try {
                val response = ApiClient.apiService.getBootstrap()
                if (response.isSuccessful && response.body() != null) {
                    val body = response.body()!!
                    if (body.data != null) {
                        cachedData = body.data
                        Result.success(body.data)
                    } else {
                        Result.failure(Exception(body.error ?: "Invalid payload from server"))
                    }
                } else {
                    Result.failure(Exception("Failed to fetch data (HTTP ${response.code()})"))
                }
            } catch (e: Exception) {
                Result.failure(e)
            }
        }

    fun getCachedData(): BootstrapDataDto? = cachedData

    suspend fun submitAssignment(
        assignment: AssignmentDto,
        currentUser: UserDto,
        fileUri: Uri,
        originalFileName: String,
        mimeType: String
    ): Result<SubmitAssignmentResponse> = withContext(Dispatchers.IO) {
        try {
            // Write URI to temporary file for upload
            val tempFile = createTempFileFromUri(context, fileUri, originalFileName)
                ?: return@withContext Result.failure(Exception("Could not read chosen file."))

            val mediaType = (mimeType.ifEmpty { "application/octet-stream" }).toMediaTypeOrNull()
            val requestFile = tempFile.asRequestBody(mediaType)
            val bodyPart = MultipartBody.Part.createFormData("assignmentFile", originalFileName, requestFile)

            val studentIdNum = currentUser.studentIdNumber
                ?: currentUser.employeeIdNumber
                ?: "STU-${System.currentTimeMillis()}"

            val userNamePart = currentUser.name.toRequestBody("text/plain".toMediaTypeOrNull())
            val userEmailPart = currentUser.email.toRequestBody("text/plain".toMediaTypeOrNull())
            val assignmentTitlePart = assignment.title.toRequestBody("text/plain".toMediaTypeOrNull())
            val courseIdPart = assignment.courseId.toRequestBody("text/plain".toMediaTypeOrNull())
            val courseCodePart = assignment.courseCode.toRequestBody("text/plain".toMediaTypeOrNull())
            val courseNamePart = assignment.courseName.toRequestBody("text/plain".toMediaTypeOrNull())
            val studentIdNumberPart = studentIdNum.toRequestBody("text/plain".toMediaTypeOrNull())

            val uploadResponse = ApiClient.apiService.uploadAssignmentFile(
                assignmentId = assignment.id,
                assignmentFile = bodyPart,
                userName = userNamePart,
                userEmail = userEmailPart,
                assignmentTitle = assignmentTitlePart,
                courseId = courseIdPart,
                courseCode = courseCodePart,
                courseName = courseNamePart,
                studentIdNumber = studentIdNumberPart
            )

            // Clean up temp file
            tempFile.delete()

            if (uploadResponse.isSuccessful && uploadResponse.body() != null) {
                val uploadResult = uploadResponse.body()!!
                if (uploadResult.success) {
                    val submissionId = uploadResult.submissionId ?: "sub-${UUID.randomUUID()}"
                    val receiptId = uploadResult.receiptId ?: "REC-${System.currentTimeMillis()}"
                    val fileKey = uploadResult.fileKey ?: uploadResult.storedFilename ?: originalFileName
                    val fileSizeFormatted = uploadResult.fileSize ?: formatFileSize(tempFile.length())

                    // Record DB entry
                    val dbResult = ApiClient.apiService.createSubmissionRecord(
                        CreateSubmissionRequest(
                            id = submissionId,
                            assignmentId = assignment.id,
                            studentId = currentUser.id,
                            studentName = currentUser.name,
                            studentEmail = currentUser.email,
                            studentIdNumber = studentIdNum,
                            fileKey = fileKey,
                            fileName = originalFileName,
                            fileSize = fileSizeFormatted,
                            mimeType = mimeType,
                            submissionDate = java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", java.util.Locale.US).format(java.util.Date()),
                            receiptId = receiptId
                        )
                    )

                    // Add local optimistic submission entry to cachedData
                    val newSubmission = SubmissionDto(
                        id = submissionId,
                        assignmentId = assignment.id,
                        studentId = currentUser.id,
                        studentName = currentUser.name,
                        studentEmail = currentUser.email,
                        studentIdNumber = studentIdNum,
                        fileKey = fileKey,
                        fileName = originalFileName,
                        fileSize = fileSizeFormatted,
                        mimeType = mimeType,
                        submissionDate = java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", java.util.Locale.US).format(java.util.Date()),
                        status = "submitted",
                        receiptId = receiptId
                    )
                    cachedData = cachedData?.copy(
                        submissions = listOf(newSubmission) + (cachedData?.submissions ?: emptyList())
                    )

                    Result.success(uploadResult)
                } else {
                    Result.failure(Exception(uploadResult.error ?: "File security validation failed."))
                }
            } else {
                val err = uploadResponse.errorBody()?.string() ?: "Upload request failed (HTTP ${uploadResponse.code()})"
                Result.failure(Exception(err))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    private fun createTempFileFromUri(context: Context, uri: Uri, fileName: String): File? {
        return try {
            val inputStream: InputStream? = context.contentResolver.openInputStream(uri)
            val tempFile = File(context.cacheDir, "upload_${System.currentTimeMillis()}_$fileName")
            val outputStream = FileOutputStream(tempFile)
            inputStream?.use { input ->
                outputStream.use { output ->
                    input.copyTo(output)
                }
            }
            tempFile
        } catch (e: Exception) {
            null
        }
    }

    private fun formatFileSize(bytes: Long): String {
        if (bytes <= 0) return "0 KB"
        val kb = bytes / 1024.0
        val mb = kb / 1024.0
        return if (mb >= 1.0) {
            String.format(java.util.Locale.US, "%.2f MB", mb)
        } else {
            String.format(java.util.Locale.US, "%.0f KB", kb)
        }
    }
}
