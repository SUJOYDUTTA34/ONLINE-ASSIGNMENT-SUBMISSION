package edu.scholaris.portal.ui.screens.tasks

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import edu.scholaris.portal.data.api.AssignmentDto
import edu.scholaris.portal.ui.animation.StaggeredEntrance
import edu.scholaris.portal.ui.components.SwipeableAssignmentCard
import edu.scholaris.portal.ui.screens.auth.authFieldColors
import edu.scholaris.portal.ui.screens.dashboard.DashboardViewModel
import edu.scholaris.portal.ui.theme.ScholarisPrimary
import edu.scholaris.portal.ui.theme.scholarisSuccessBadgeColors

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun TasksScreen(
    viewModel: DashboardViewModel,
    onAssignmentClick: (AssignmentDto) -> Unit,
    onSwipeReminderNotice: () -> Unit
) {
    val context = LocalContext.current
    val user = viewModel.currentUser
    var activeSection by remember { mutableStateOf("assignments") } // assignments | submissions | grades
    var statusFilter by remember { mutableStateOf("all") } // all | pending | submitted | graded
    var searchQuery by remember { mutableStateOf("") }

    val mySubmissions = remember(viewModel.submissions, user) {
        viewModel.submissions.filter { it.studentId == user?.id }
    }
    val submissionsMap = remember(mySubmissions) {
        mySubmissions.associateBy { it.assignmentId }
    }

    val filteredAssignments = remember(viewModel.assignments, submissionsMap, statusFilter, searchQuery, viewModel.selectedCourseIdFilter) {
        viewModel.assignments.filter { asg ->
            val sub = submissionsMap[asg.id]
            val matchesCourse = viewModel.selectedCourseIdFilter == null || asg.courseId == viewModel.selectedCourseIdFilter
            val matchesStatus = when (statusFilter) {
                "pending" -> sub == null
                "submitted" -> sub != null && sub.grade == null
                "graded" -> sub?.grade != null || sub?.marksValue != null
                else -> true
            }
            val q = searchQuery.trim()
            val matchesQuery = q.isEmpty() ||
                asg.title.contains(q, ignoreCase = true) ||
                asg.courseCode.contains(q, ignoreCase = true) ||
                asg.courseName.contains(q, ignoreCase = true)
            matchesCourse && matchesStatus && matchesQuery
        }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Column {
                Text("Tasks, Submissions & Grades", fontSize = 22.sp, fontWeight = FontWeight.ExtraBold, color = MaterialTheme.colorScheme.onBackground)
                Text("Submit coursework, inspect receipts, or review marks", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }

        item {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("assignments" to "Assignments", "submissions" to "My Submissions (${mySubmissions.size})", "grades" to "Grades").forEach { (key, title) ->
                    FilterChip(
                        selected = activeSection == key,
                        onClick = { activeSection = key },
                        label = { Text(title, fontSize = 12.sp) },
                        colors = FilterChipDefaults.filterChipColors(selectedContainerColor = ScholarisPrimary, selectedLabelColor = Color.White)
                    )
                }
            }
        }

        if (viewModel.selectedCourseIdFilter != null) {
            item {
                val courseName = viewModel.courses.firstOrNull { it.id == viewModel.selectedCourseIdFilter }?.courseCode ?: "Course"
                Surface(shape = RoundedCornerShape(10.dp), color = MaterialTheme.colorScheme.surfaceVariant) {
                    Row(
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text("Filtered by $courseName", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                        IconButton(onClick = { viewModel.selectedCourseIdFilter = null }, modifier = Modifier.size(22.dp)) {
                            Icon(Icons.Default.Close, contentDescription = "Clear filter", modifier = Modifier.size(14.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                }
            }
        }

        when (activeSection) {
            "assignments" -> {
                item {
                    OutlinedTextField(
                        value = searchQuery,
                        onValueChange = { searchQuery = it },
                        placeholder = { Text("Search assignments or course code...") },
                        leadingIcon = { Icon(Icons.Default.Search, contentDescription = null, tint = MaterialTheme.colorScheme.primary) },
                        singleLine = true,
                        shape = RoundedCornerShape(14.dp),
                        colors = authFieldColors(),
                        modifier = Modifier.fillMaxWidth()
                    )
                }

                item {
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf("all" to "All", "pending" to "Pending", "submitted" to "Submitted", "graded" to "Graded").forEach { (key, label) ->
                            FilterChip(
                                selected = statusFilter == key,
                                onClick = { statusFilter = key },
                                label = { Text(label, fontSize = 12.sp) },
                                colors = FilterChipDefaults.filterChipColors(selectedContainerColor = ScholarisPrimary, selectedLabelColor = Color.White)
                            )
                        }
                    }
                }

                if (filteredAssignments.isEmpty()) {
                    item {
                        Surface(shape = RoundedCornerShape(16.dp), color = MaterialTheme.colorScheme.surfaceVariant, modifier = Modifier.fillMaxWidth()) {
                            Text("No matching assignments found.", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(20.dp))
                        }
                    }
                } else {
                    itemsIndexed(filteredAssignments, key = { _, a -> a.id }) { idx, asg ->
                        StaggeredEntrance(index = idx) {
                            SwipeableAssignmentCard(
                                assignment = asg,
                                submission = submissionsMap[asg.id],
                                onCardClick = { onAssignmentClick(asg) },
                                onSwipeReminder = onSwipeReminderNotice
                            )
                        }
                    }
                }
            }

            "submissions" -> {
                if (mySubmissions.isEmpty()) {
                    item {
                        Surface(shape = RoundedCornerShape(16.dp), color = MaterialTheme.colorScheme.surfaceVariant, modifier = Modifier.fillMaxWidth()) {
                            Text("You haven't submitted any coursework yet.", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(20.dp))
                        }
                    }
                } else {
                    val (succBg, succFg) = scholarisSuccessBadgeColors()
                    itemsIndexed(mySubmissions, key = { _, s -> s.id }) { idx, sub ->
                        StaggeredEntrance(index = idx) {
                            Card(
                                shape = RoundedCornerShape(18.dp),
                                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                        Text("${sub.courseCode} • v${sub.version}", fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold, fontSize = 12.sp, color = MaterialTheme.colorScheme.primary)
                                        Surface(shape = RoundedCornerShape(8.dp), color = MaterialTheme.colorScheme.surfaceVariant) {
                                            Text("#${sub.receiptId ?: "PENDING"}", fontFamily = FontFamily.Monospace, fontSize = 11.sp, color = MaterialTheme.colorScheme.primary, modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp))
                                        }
                                    }
                                    Text(sub.assignmentTitle.ifBlank { "Coursework Submission" }, fontWeight = FontWeight.Bold, fontSize = 15.sp, color = MaterialTheme.colorScheme.onSurface)
                                    Text("File: ${sub.effectiveFileName} • ${sub.effectiveSubmittedAt.take(16).replace("T", " ")}", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)

                                    if (sub.marksValue != null) {
                                        Surface(shape = RoundedCornerShape(8.dp), color = succBg) {
                                            Text(
                                                text = "Graded: ${sub.marksValue?.toInt()}/${sub.grade?.maxMarks?.toInt() ?: 100} (${sub.grade?.percentage?.toInt() ?: 0}%)",
                                                color = succFg,
                                                fontWeight = FontWeight.Bold,
                                                fontSize = 12.sp,
                                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                                            )
                                        }
                                    }

                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        val keyOrUrl = sub.effectiveFileKey ?: sub.effectiveFileUrl
                                        if (!keyOrUrl.isNullOrBlank()) {
                                            TextButton(onClick = { viewModel.downloadAndOpenFile(context, keyOrUrl, sub.effectiveFileName) }) {
                                                Icon(Icons.Default.Download, contentDescription = null, modifier = Modifier.size(16.dp))
                                                Spacer(modifier = Modifier.width(4.dp))
                                                Text("Download File", fontSize = 12.sp)
                                            }
                                        }
                                        if (sub.grade == null) {
                                            TextButton(onClick = { viewModel.retractSubmission(sub.id) }) {
                                                Icon(Icons.Default.DeleteOutline, contentDescription = null, tint = MaterialTheme.colorScheme.error, modifier = Modifier.size(16.dp))
                                                Spacer(modifier = Modifier.width(4.dp))
                                                Text("Retract", color = MaterialTheme.colorScheme.error, fontSize = 12.sp)
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }

            else -> {
                val graded = mySubmissions.filter { it.grade != null || it.marksValue != null }
                val avgPct = if (graded.isEmpty()) 0.0 else graded.mapNotNull { it.grade?.percentage ?: it.marksValue }.average()
                val (_, succFg) = scholarisSuccessBadgeColors()
                item {
                    Card(
                        shape = RoundedCornerShape(20.dp),
                        colors = CardDefaults.cardColors(containerColor = ScholarisPrimary),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(18.dp)) {
                            Text("Overall Performance", color = Color.White.copy(alpha = 0.85f), fontSize = 12.sp)
                            Text(
                                text = if (graded.isEmpty()) "No Graded Courses Yet" else "${String.format("%.1f", avgPct)}% • GPA ${String.format("%.2f", avgPct / 10.0)}",
                                color = Color.White,
                                fontSize = 22.sp,
                                fontWeight = FontWeight.ExtraBold
                            )
                        }
                    }
                }
                itemsIndexed(graded) { idx, sub ->
                    val marks = sub.marksValue ?: 0.0
                    val max = sub.grade?.maxMarks ?: 100.0
                    val pct = sub.grade?.percentage ?: if (max > 0) (marks / max) * 100.0 else 0.0
                    StaggeredEntrance(index = idx) {
                        Card(
                            shape = RoundedCornerShape(16.dp),
                            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text("${sub.courseCode} • ${sub.assignmentTitle}", fontWeight = FontWeight.Bold, fontSize = 14.sp, color = MaterialTheme.colorScheme.onSurface, modifier = Modifier.weight(1f))
                                    Text("${marks.toInt()}/${max.toInt()}", fontWeight = FontWeight.ExtraBold, color = succFg)
                                }
                                LinearProgressIndicator(
                                    progress = { (pct / 100.0).toFloat().coerceIn(0f, 1f) },
                                    color = succFg,
                                    trackColor = MaterialTheme.colorScheme.surfaceVariant,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(6.dp)
                                        .clip(RoundedCornerShape(4.dp))
                                )
                                if (!sub.effectiveFeedback.isNullOrBlank()) {
                                    Text("Faculty Feedback: ${sub.effectiveFeedback}", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                            }
                        }
                    }
                }
            }
        }
        item { Spacer(modifier = Modifier.height(24.dp)) }
    }
}
