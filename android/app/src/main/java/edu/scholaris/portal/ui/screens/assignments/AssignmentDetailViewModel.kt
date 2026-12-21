package edu.scholaris.portal.ui.screens.assignments

import android.net.Uri
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import edu.scholaris.portal.data.api.AssignmentDto
import edu.scholaris.portal.data.api.SubmissionDto
import edu.scholaris.portal.data.api.SubmitAssignmentResponse
import edu.scholaris.portal.data.repository.AuthRepository
import edu.scholaris.portal.data.repository.PortalRepository
import kotlinx.coroutines.launch

class AssignmentDetailViewModel(
    private val authRepository: AuthRepository,
    private val portalRepository: PortalRepository
) : ViewModel() {

    var selectedFileUri by mutableStateOf<Uri?>(null)
    var selectedFileName by mutableStateOf<String?>(null)
    var selectedFileMimeType by mutableStateOf<String>("application/octet-stream")

    var isUploading by mutableStateOf(false)
    var uploadErrorMessage by mutableStateOf<String?>(null)
    var submissionSuccessResult by mutableStateOf<SubmitAssignmentResponse?>(null)
    var existingSubmission by mutableStateOf<SubmissionDto?>(null)

    fun initAssignment(assignmentId: String) {
        val data = portalRepository.getCachedData()
        existingSubmission = data?.submissions?.firstOrNull { it.assignmentId == assignmentId }
    }

    fun onFileSelected(uri: Uri, name: String, mimeType: String) {
        selectedFileUri = uri
        selectedFileName = name
        selectedFileMimeType = mimeType
        uploadErrorMessage = null
    }

    fun submitAssignment(
        assignment: AssignmentDto,
        onSuccess: (SubmitAssignmentResponse) -> Unit
    ) {
        val uri = selectedFileUri
        val fileName = selectedFileName
        if (uri == null || fileName.isNull_or_empty()) {
            uploadErrorMessage = "Please attach a file before submitting."
            return
        }

        val currentUser = authRepository.getCurrentUser()
        if (currentUser == null) {
            uploadErrorMessage = "User session expired. Please sign in again."
            return
        }

        isUploading = true
        uploadErrorMessage = null

        viewModelScope.launch {
            val result = portalRepository.submitAssignment(
                assignment = assignment,
                currentUser = currentUser,
                fileUri = uri,
                originalFileName = fileName!!,
                mimeType = selectedFileMimeType
            )

            isUploading = false
            result.onSuccess { resp ->
                if (resp.success) {
                    submissionSuccessResult = resp
                    existingSubmission = SubmissionDto(
                        id = resp.submissionId ?: "sub-new",
                        assignmentId = assignment.id,
                        studentId = currentUser.id,
                        studentName = currentUser.name,
                        studentEmail = currentUser.email,
                        fileKey = resp.fileKey ?: fileName,
                        fileName = fileName,
                        fileSize = resp.fileSize,
                        receiptId = resp.receiptId
                    )
                    onSuccess(resp)
                } else {
                    uploadErrorMessage = resp.error ?: "File upload failed."
                }
            }.onFailure { ex ->
                uploadErrorMessage = ex.message ?: "Failed to upload file."
            }
        }
    }
}

private fun String?.isNull_or_empty(): Boolean = this == null || this.trim().isEmpty()
