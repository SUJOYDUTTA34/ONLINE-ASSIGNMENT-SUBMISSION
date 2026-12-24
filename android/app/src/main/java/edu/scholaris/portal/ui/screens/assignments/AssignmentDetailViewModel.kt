package edu.scholaris.portal.ui.screens.assignments

import android.content.Context
import android.net.Uri
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import edu.scholaris.portal.data.api.AssignmentDto
import edu.scholaris.portal.data.api.SubmissionDto
import edu.scholaris.portal.data.repository.AuthRepository
import edu.scholaris.portal.data.repository.PortalRepository
import edu.scholaris.portal.util.NativePortalHelpers
import kotlinx.coroutines.launch

class AssignmentDetailViewModel(
    private val authRepository: AuthRepository,
    private val portalRepository: PortalRepository
) : ViewModel() {

    var selectedFileUri by mutableStateOf<Uri?>(null)
    var selectedFileName by mutableStateOf<String?>(null)
    var submissionUrl by mutableStateOf("")
    var comments by mutableStateOf("")
    var ocrNotes by mutableStateOf("")

    var isSubmitting by mutableStateOf(false)
    var isActionBusy by mutableStateOf(false)
    var errorMessage by mutableStateOf<String?>(null)
    var noticeMessage by mutableStateOf<String?>(null)
    var currentSubmission by mutableStateOf<SubmissionDto?>(null)

    fun loadExistingSubmission(assignmentId: String) {
        val me = authRepository.getCurrentUser()
        val cached = portalRepository.getCachedData()
        currentSubmission = cached?.submissions?.firstOrNull {
            it.assignmentId == assignmentId && (me == null || it.studentId == me.id)
        }
    }

    fun selectFile(context: Context, uri: Uri) {
        selectedFileUri = uri
        selectedFileName = PortalRepository.resolveUriFileName(context, uri)
        errorMessage = null
    }

    fun submitWork(assignment: AssignmentDto, onComplete: () -> Unit = {}) {
        val user = authRepository.getCurrentUser()
        if (user == null) {
            errorMessage = "Session expired. Please sign in again."
            return
        }
        val cleanUrl = submissionUrl.trim().takeIf { it.isNotBlank() }
        val combinedComments = listOfNotNull(
            comments.trim().takeIf { it.isNotBlank() },
            ocrNotes.trim().takeIf { it.isNotBlank() }?.let { "[OCR Scan Notes]\n$it" }
        ).joinToString("\n\n").takeIf { it.isNotBlank() }

        viewModelScope.launch {
            isSubmitting = true
            errorMessage = null
            noticeMessage = null

            val res = portalRepository.submitAssignment(
                assignment = assignment,
                user = user,
                fileUri = selectedFileUri,
                fileName = selectedFileName,
                submissionUrl = cleanUrl,
                comments = combinedComments,
                existingVersion = currentSubmission?.version ?: 0
            )
            isSubmitting = false

            res.onSuccess {
                loadExistingSubmission(assignment.id)
                selectedFileUri = null
                selectedFileName = null
                noticeMessage = "Coursework submitted • Receipt #${it.receiptId ?: currentSubmission?.receiptId}"
                onComplete()
            }.onFailure { err ->
                errorMessage = err.message ?: "Submission failed."
            }
        }
    }

    fun retractSubmission(assignmentId: String) {
        val sub = currentSubmission ?: return
        viewModelScope.launch {
            isActionBusy = true
            errorMessage = null
            portalRepository.retractSubmission(sub.id).onSuccess {
                currentSubmission = null
                noticeMessage = "Submission retracted cleanly."
            }.onFailure {
                errorMessage = it.message ?: "Could not retract submission."
            }
            isActionBusy = false
            loadExistingSubmission(assignmentId)
        }
    }

    fun downloadAndOpenFile(context: Context, keyOrUrl: String, fileName: String) {
        viewModelScope.launch {
            isActionBusy = true
            portalRepository.downloadFileToCache(keyOrUrl, fileName).onSuccess { file ->
                NativePortalHelpers.openFileWithSystemViewer(context, file)
            }.onFailure {
                errorMessage = it.message ?: "Could not download file."
            }
            isActionBusy = false
        }
    }
}
