package edu.scholaris.portal.ui.screens.dashboard

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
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
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Assessment
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.Grade
import androidx.compose.material.icons.filled.PendingActions
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import edu.scholaris.portal.data.api.AssignmentDto
import edu.scholaris.portal.data.api.SubmissionDto
import edu.scholaris.portal.ui.animation.ScholarisCtaButton
import edu.scholaris.portal.ui.animation.StaggeredEntrance
import edu.scholaris.portal.ui.animation.bounceClick
import edu.scholaris.portal.ui.components.CreateAssignmentDialog
import edu.scholaris.portal.ui.components.GradingBottomSheet
import edu.scholaris.portal.ui.components.Scholaris3DGlassHeroCard
import edu.scholaris.portal.ui.components.ScholarisAvatar
import edu.scholaris.portal.ui.components.ScholarisNightToDayBridge
import edu.scholaris.portal.ui.theme.ScholarisAccent
import edu.scholaris.portal.ui.theme.ScholarisCardBorder
import edu.scholaris.portal.ui.theme.ScholarisDuskNight
import edu.scholaris.portal.ui.theme.ScholarisError
import edu.scholaris.portal.ui.theme.ScholarisPendingBadge
import edu.scholaris.portal.ui.theme.ScholarisPendingText
import edu.scholaris.portal.ui.theme.ScholarisPrimary
import edu.scholaris.portal.ui.theme.ScholarisSpace16
import edu.scholaris.portal.ui.theme.ScholarisSpace24
import edu.scholaris.portal.ui.theme.ScholarisSpace8
import edu.scholaris.portal.ui.theme.ScholarisSuccess
import edu.scholaris.portal.ui.theme.ScholarisSuccessDark
import edu.scholaris.portal.ui.theme.ScholarisSurface
import edu.scholaris.portal.ui.theme.ScholarisSurfaceVariant
import edu.scholaris.portal.ui.theme.ScholarisTextPrimary
import edu.scholaris.portal.ui.theme.ScholarisTextSecondary

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun FacultyDashboard(
    viewModel: DashboardViewModel,
    onNavigateToAssignment: (AssignmentDto) -> Unit,
    onShowNotice: (String) -> Unit,
    initialSection: String = "queue"
) {
    val user = viewModel.currentUser
    var activeSection by remember(initialSection) { mutableStateOf(initialSection) } // queue | assignments | analytics
    var showCreateAssignmentDialog by remember { mutableStateOf(false) }
    var selectedSubmissionForGrading by remember { mutableStateOf<SubmissionDto?>(null) }

    LaunchedEffect(initialSection) {
        activeSection = initialSection
    }

    val myCourses = remember(viewModel.courses, user) {
        val own = viewModel.courses.filter { c ->
            user != null && (c.facultyId == user.id || c.facultyIds.contains(user.id))
        }
        if (own.isNotEmpty()) own else viewModel.courses
    }

    val pendingSubmissions = remember(viewModel.submissions) {
        viewModel.submissions.filter { it.grade == null && it.status != "graded" }
    }
    val gradedSubmissions = remember(viewModel.submissions) {
        viewModel.submissions.filter { it.grade != null || it.status == "graded" }
    }
    val avgClassPct = remember(gradedSubmissions) {
        if (gradedSubmissions.isEmpty()) 0.0
        else gradedSubmissions.mapNotNull { it.grade?.percentage ?: it.marksValue }.average()
    }

    if (showCreateAssignmentDialog) {
        CreateAssignmentDialog(
            courses = myCourses,
            viewModel = viewModel,
            onDismiss = { showCreateAssignmentDialog = false }
        )
    }

    selectedSubmissionForGrading?.let { sub ->
        GradingBottomSheet(
            submission = sub,
            viewModel = viewModel,
            onDismiss = { selectedSubmissionForGrading = null }
        )
    }

    val listState = rememberLazyListState()
    val scrollDayProgress by remember {
        derivedStateOf {
            ((listState.firstVisibleItemIndex * 240f + listState.firstVisibleItemScrollOffset) / 520f).coerceIn(0f, 1f)
        }
    }

    LazyColumn(
        state = listState,
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(horizontal = ScholarisSpace16, vertical = ScholarisSpace16),
        verticalArrangement = Arrangement.spacedBy(ScholarisSpace16)
    ) {
        item {
            StaggeredEntrance(index = 0) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                        ScholarisAvatar(name = user?.name, avatarUrlOrBase64 = user?.avatarUrl, size = 48.dp)
                        Spacer(modifier = Modifier.width(ScholarisSpace16))
                        Column {
                            Text(
                                text = "Prof. ${user?.name ?: "Faculty"}",
                                color = MaterialTheme.colorScheme.onBackground,
                                style = MaterialTheme.typography.headlineMedium,
                                fontWeight = FontWeight.ExtraBold
                            )
                            Text(
                                text = "${user?.employeeIdNumber ?: "Faculty"} · ${user?.departmentName ?: "Department"}",
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                style = MaterialTheme.typography.bodyMedium
                            )
                        }
                    }
                }
            }
        }

        item {
            StaggeredEntrance(index = 1) {
                Column(verticalArrangement = Arrangement.spacedBy(ScholarisSpace16)) {
                    Scholaris3DGlassHeroCard(
                        title = "Faculty Studio 3D",
                        subtitle = "Live Grading & Analytics Hub",
                        badgeText = if (pendingSubmissions.isNotEmpty()) "${pendingSubmissions.size} Queue" else "All Graded",
                        primaryMetricLabel = "Submissions",
                        primaryMetricValue = "${viewModel.submissions.size}",
                        secondaryMetricLabel = "Avg Score",
                        secondaryMetricValue = "${avgClassPct.toInt()}%",
                        footerLabel = "${myCourses.size} Courses · ${viewModel.assignments.size} Tasks",
                        dayProgress = scrollDayProgress
                    )
                    ScholarisNightToDayBridge(
                        dayProgress = scrollDayProgress,
                        title = "Dusk Submissions to Morning Grading",
                        subtitle = "Scroll roster to illuminate workspace"
                    )
                    ScholarisCtaButton(
                        text = "Publish Assignment",
                        onClick = { showCreateAssignmentDialog = true },
                        leadingIcon = { Icon(Icons.Default.Add, contentDescription = null, tint = Color.White, modifier = Modifier.size(18.dp)) }
                    )
                }
            }
        }

        item {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf(
                    "queue" to "Grading Queue (${viewModel.submissions.size})",
                    "assignments" to "Assignments (${viewModel.assignments.size})",
                    "analytics" to "Class Analytics"
                ).forEach { (key, label) ->
                    FilterChip(
                        selected = activeSection == key,
                        onClick = { activeSection = key },
                        label = { Text(label, fontSize = 12.sp) },
                        colors = FilterChipDefaults.filterChipColors(selectedContainerColor = ScholarisPrimary, selectedLabelColor = Color.White)
                    )
                }
            }
        }

        when (activeSection) {
            "queue" -> {
                if (viewModel.submissions.isEmpty()) {
                    item {
                        Surface(shape = RoundedCornerShape(16.dp), color = ScholarisSurfaceVariant, modifier = Modifier.fillMaxWidth()) {
                            Text("No student submissions waiting right now.", color = ScholarisTextSecondary, fontSize = 13.sp, modifier = Modifier.padding(20.dp))
                        }
                    }
                } else {
                    itemsIndexed(viewModel.submissions, key = { _, s -> s.id }) { idx, sub ->
                        val isGraded = sub.grade != null || sub.status == "graded"
                        StaggeredEntrance(index = idx + 1) {
                            Card(
                                shape = RoundedCornerShape(18.dp),
                                colors = CardDefaults.cardColors(containerColor = ScholarisSurface),
                                border = BorderStroke(1.dp, ScholarisCardBorder),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .bounceClick { selectedSubmissionForGrading = sub }
                            ) {
                                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Text("${sub.courseCode} • #${sub.receiptId ?: "SUB"}", fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold, fontSize = 11.sp, color = ScholarisPrimary)
                                        Surface(
                                            shape = RoundedCornerShape(8.dp),
                                            color = if (isGraded) ScholarisSuccess else ScholarisPendingBadge
                                        ) {
                                            Text(
                                                text = if (isGraded) "Graded ${sub.marksValue?.toInt() ?: 0}/${sub.grade?.maxMarks?.toInt() ?: 100}" else "Pending Review",
                                                fontSize = 11.sp,
                                                fontWeight = FontWeight.Bold,
                                                color = if (isGraded) ScholarisSuccessDark else ScholarisPendingText,
                                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                                            )
                                        }
                                    }
                                    Text(sub.studentName.ifBlank { "Student" }, fontWeight = FontWeight.Bold, fontSize = 15.sp, color = ScholarisTextPrimary)
                                    Text("${sub.assignmentTitle} • ${sub.effectiveFileName}", fontSize = 12.sp, color = ScholarisTextSecondary)
                                    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 4.dp)) {
                                        Icon(Icons.Default.Grade, contentDescription = null, tint = ScholarisPrimary, modifier = Modifier.size(16.dp))
                                        Spacer(modifier = Modifier.width(6.dp))
                                        Text(
                                            text = if (isGraded) "Tap to Update Marks & Feedback" else "Tap to Grade Submission",
                                            fontSize = 12.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = ScholarisPrimary
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }

            "assignments" -> {
                if (viewModel.assignments.isEmpty()) {
                    item {
                        Surface(shape = RoundedCornerShape(16.dp), color = ScholarisSurfaceVariant, modifier = Modifier.fillMaxWidth()) {
                            Text("Publish your first assignment using the button above.", color = ScholarisTextSecondary, fontSize = 13.sp, modifier = Modifier.padding(20.dp))
                        }
                    }
                } else {
                    itemsIndexed(viewModel.assignments, key = { _, a -> a.id }) { idx, asg ->
                        val countForAsg = viewModel.submissions.count { it.assignmentId == asg.id }
                        StaggeredEntrance(index = idx + 1) {
                            Card(
                                shape = RoundedCornerShape(18.dp),
                                colors = CardDefaults.cardColors(containerColor = ScholarisSurface),
                                border = BorderStroke(1.dp, ScholarisCardBorder),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .bounceClick { onNavigateToAssignment(asg) }
                            ) {
                                Row(
                                    modifier = Modifier.padding(16.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text("${asg.courseCode} • Max ${asg.maxMarks} pts", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = ScholarisPrimary)
                                        Text(asg.title, fontSize = 15.sp, fontWeight = FontWeight.Bold, color = ScholarisTextPrimary)
                                        Text("Due ${asg.dueAt.take(10)} • $countForAsg submissions", fontSize = 12.sp, color = ScholarisTextSecondary)
                                    }
                                    IconButton(onClick = { viewModel.deleteAssignment(asg.id) }) {
                                        Icon(Icons.Default.DeleteOutline, contentDescription = "Delete Assignment", tint = ScholarisError)
                                    }
                                }
                            }
                        }
                    }
                }
            }

            else -> {
                item {
                    val totalSubs = viewModel.submissions.size.coerceAtLeast(1)
                    val gradedRatio = gradedSubmissions.size.toFloat() / totalSubs.toFloat()
                    Card(
                        shape = RoundedCornerShape(20.dp),
                        colors = CardDefaults.cardColors(containerColor = ScholarisSurface),
                        border = BorderStroke(1.dp, ScholarisCardBorder),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Icon(Icons.Default.Assessment, contentDescription = null, tint = ScholarisPrimary)
                                Spacer(modifier = Modifier.width(8.dp))
                                Text("Teaching & Assessment Metrics", fontSize = 16.sp, fontWeight = FontWeight.Bold, color = ScholarisTextPrimary)
                            }
                            Text("Grading Completion: ${gradedSubmissions.size} / ${viewModel.submissions.size} graded", fontSize = 13.sp, color = ScholarisTextSecondary)
                            LinearProgressIndicator(
                                progress = { gradedRatio.coerceIn(0f, 1f) },
                                color = ScholarisSuccessDark,
                                trackColor = ScholarisSurfaceVariant,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(8.dp)
                                    .clip(RoundedCornerShape(4.dp))
                            )
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Surface(shape = RoundedCornerShape(12.dp), color = ScholarisSuccess.copy(alpha = 0.55f), modifier = Modifier.weight(1f)) {
                                    Row(modifier = Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                                        Icon(Icons.Default.CheckCircle, contentDescription = null, tint = ScholarisSuccessDark, modifier = Modifier.size(18.dp))
                                        Spacer(modifier = Modifier.width(6.dp))
                                        Text("${gradedSubmissions.size} Graded", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = ScholarisSuccessDark)
                                    }
                                }
                                Spacer(modifier = Modifier.width(10.dp))
                                Surface(shape = RoundedCornerShape(12.dp), color = ScholarisPendingBadge, modifier = Modifier.weight(1f)) {
                                    Row(modifier = Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                                        Icon(Icons.Default.PendingActions, contentDescription = null, tint = ScholarisPendingText, modifier = Modifier.size(18.dp))
                                        Spacer(modifier = Modifier.width(6.dp))
                                        Text("${pendingSubmissions.size} Pending", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = ScholarisPendingText)
                                    }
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

@Composable
private fun FacultyHeroStat(label: String, value: String, modifier: Modifier = Modifier) {
    Surface(modifier = modifier, shape = RoundedCornerShape(12.dp), color = Color.White.copy(alpha = 0.16f)) {
        Column(modifier = Modifier.padding(vertical = 8.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Text(value, color = Color.White, fontWeight = FontWeight.ExtraBold, fontSize = 16.sp, textAlign = TextAlign.Center)
            Text(label, color = Color.White.copy(alpha = 0.85f), fontSize = 10.sp, textAlign = TextAlign.Center)
        }
    }
}
