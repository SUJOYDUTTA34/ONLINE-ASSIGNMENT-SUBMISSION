package edu.scholaris.portal.ui.screens.dashboard

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import edu.scholaris.portal.data.api.AssignmentDto
import edu.scholaris.portal.data.api.CourseDto
import edu.scholaris.portal.data.api.SubmissionDto
import edu.scholaris.portal.data.api.UserDto
import edu.scholaris.portal.data.repository.AuthRepository
import edu.scholaris.portal.data.repository.PortalRepository
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class DashboardViewModel(
    private val authRepository: AuthRepository,
    private val portalRepository: PortalRepository
) : ViewModel() {

    var currentUser by mutableStateOf<UserDto?>(null)
    var courses by mutableStateOf<List<CourseDto>>(emptyList())
    var assignments by mutableStateOf<List<AssignmentDto>>(emptyList())
    var submissions by mutableStateOf<List<SubmissionDto>>(emptyList())

    var isLoading by mutableStateOf(true)
    var isRefreshing by mutableStateOf(false)
    var errorMessage by mutableStateOf<String?>(null)

    // Assignment Filter State: "All", "Pending", "Submitted", "Overdue"
    var selectedFilter by mutableStateOf("All")

    init {
        currentUser = authRepository.getCurrentUser()
        loadDashboardData(forceRefresh = false)
    }

    fun loadDashboardData(forceRefresh: Boolean = false) {
        if (forceRefresh) {
            isRefreshing = true
        } else {
            isLoading = true
        }
        errorMessage = null

        viewModelScope.launch {
            val result = portalRepository.getBootstrapData(forceRefresh = forceRefresh)
            isLoading = false
            isRefreshing = false

            result.onSuccess { data ->
                courses = data.courses
                assignments = data.assignments
                submissions = data.submissions
            }.onFailure { ex ->
                errorMessage = ex.message ?: "Failed to load dashboard data."
            }
        }
    }

    fun refresh() {
        loadDashboardData(forceRefresh = true)
    }

    val filteredAssignments: List<AssignmentDto>
        get() {
            val mySubmissionsMap = submissions.associateBy { it.assignmentId }
            return when (selectedFilter) {
                "Pending" -> assignments.filter { mySubmissionsMap[it.id] == null && !isOverdue(it.dueAt) }
                "Submitted" -> assignments.filter { mySubmissionsMap[it.id] != null }
                "Overdue" -> assignments.filter { mySubmissionsMap[it.id] == null && isOverdue(it.dueAt) }
                else -> assignments
            }
        }

    val completedCount: Int
        get() = submissions.size

    val pendingCount: Int
        get() {
            val mySubmissionsMap = submissions.associateBy { it.assignmentId }
            return assignments.count { mySubmissionsMap[it.id] == null && !isOverdue(it.dueAt) }
        }

    val overdueCount: Int
        get() {
            val mySubmissionsMap = submissions.associateBy { it.assignmentId }
            return assignments.count { mySubmissionsMap[it.id] == null && isOverdue(it.dueAt) }
        }

    private fun isOverdue(dueAt: String): Boolean {
        if (dueAt.isBlank()) return false
        return try {
            val sdf = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US)
            val dueDate = sdf.parse(dueAt) ?: return false
            dueDate.before(Date())
        } catch (e: Exception) {
            false
        }
    }
}
