package edu.scholaris.portal.ui.screens.dashboard

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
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
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.filled.Assessment
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Forum
import androidx.compose.material.icons.filled.LibraryBooks
import androidx.compose.material.icons.filled.PendingActions
import androidx.compose.material.icons.filled.UploadFile
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import edu.scholaris.portal.data.api.AssignmentDto
import edu.scholaris.portal.ui.animation.StaggeredEntrance
import edu.scholaris.portal.ui.animation.bounceClick
import edu.scholaris.portal.ui.components.BottomTab
import edu.scholaris.portal.ui.components.CourseCarousel
import edu.scholaris.portal.ui.components.ScholarisAvatar
import edu.scholaris.portal.ui.components.SkeletonDashboardList
import edu.scholaris.portal.ui.components.SwipeableAssignmentCard
import edu.scholaris.portal.ui.theme.ScholarisAccent
import edu.scholaris.portal.ui.theme.ScholarisCardBorder
import edu.scholaris.portal.ui.theme.ScholarisPendingBadge
import edu.scholaris.portal.ui.theme.ScholarisPendingText
import edu.scholaris.portal.ui.theme.ScholarisPrimary
import edu.scholaris.portal.ui.theme.ScholarisSuccess
import edu.scholaris.portal.ui.theme.ScholarisSuccessDark
import edu.scholaris.portal.ui.theme.ScholarisSurface
import edu.scholaris.portal.ui.theme.ScholarisSurfaceVariant
import edu.scholaris.portal.ui.theme.ScholarisTextPrimary
import edu.scholaris.portal.ui.theme.ScholarisTextSecondary

@Composable
fun DashboardScreen(
    viewModel: DashboardViewModel,
    onAssignmentClick: (AssignmentDto) -> Unit,
    onSwipeReminderNotice: () -> Unit,
    onNavigateTab: (BottomTab) -> Unit = {}
) {
    val user = viewModel.currentUser
    var showGradesSheet by remember { mutableStateOf(false) }

    val mySubmissions = remember(viewModel.submissions, user) {
        viewModel.submissions.filter { it.studentId == user?.id }
    }
    val submissionsMap = remember(mySubmissions) {
        mySubmissions.associateBy { it.assignmentId }
    }
    val enrolledCourses = remember(viewModel.courses, user) {
        val list = viewModel.courses.filter { c ->
            user == null || c.enrolledStudentIds.contains(user.id) || user.enrolledCourseIds.contains(c.id)
        }
        if (list.isNotEmpty()) list else viewModel.courses
    }
    val gradedSubmissions = remember(mySubmissions) {
        mySubmissions.filter { it.grade != null || it.marksValue != null }
    }
    val avgPct = remember(gradedSubmissions) {
        if (gradedSubmissions.isEmpty()) null
        else gradedSubmissions.mapNotNull { it.grade?.percentage ?: it.marksValue }.average()
    }
    val gpa10 = avgPct?.let { (it / 10.0).coerceIn(0.0, 10.0) }

    if (showGradesSheet) {
        StudentGradesBreakdownSheet(
            gradedSubmissions = mySubmissions,
            avgPct = avgPct,
            gpa10 = gpa10,
            onDismiss = { showGradesSheet = false }
        )
    }

    if (viewModel.isLoading && viewModel.courses.isEmpty()) {
        SkeletonDashboardList()
        return
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        // Greeting & GPA Hero Banner with real Avatar Photo / Scholaris Emblem
        item {
            StaggeredEntrance(index = 0) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 8.dp)
                        .clip(RoundedCornerShape(24.dp))
                        .background(
                            Brush.linearGradient(
                                listOf(ScholarisPrimary, ScholarisAccent, Color(0xFF6366F1))
                            )
                        )
                        .padding(18.dp)
                ) {
                    Column {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                                ScholarisAvatar(
                                    name = user?.name,
                                    avatarUrlOrBase64 = user?.avatarUrl,
                                    size = 52.dp
                                )
                                Spacer(modifier = Modifier.width(12.dp))
                                Column {
                                    Text(
                                        text = "Hello, ${user?.name?.split(" ")?.firstOrNull() ?: "Student"}",
                                        color = Color.White,
                                        fontSize = 20.sp,
                                        fontWeight = FontWeight.ExtraBold
                                    )
                                    Text(
                                        text = "${user?.studentIdNumber ?: "Student"} • Sem ${user?.semester ?: 1}",
                                        color = Color.White.copy(alpha = 0.85f),
                                        fontSize = 12.sp
                                    )
                                }
                            }

                            Surface(
                                shape = RoundedCornerShape(14.dp),
                                color = Color.White.copy(alpha = 0.2f),
                                modifier = Modifier.bounceClick { showGradesSheet = true }
                            ) {
                                Column(
                                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                                    horizontalAlignment = Alignment.CenterHorizontally
                                ) {
                                    Text(
                                        text = gpa10?.let { String.format("%.2f GPA", it) } ?: "-- GPA",
                                        color = Color.White,
                                        fontWeight = FontWeight.ExtraBold,
                                        fontSize = 13.sp,
                                        textAlign = TextAlign.Center
                                    )
                                    Text(
                                        text = avgPct?.let { "${it.toInt()}% Avg" } ?: "View Grades",
                                        color = Color.White.copy(alpha = 0.85f),
                                        fontSize = 10.sp,
                                        textAlign = TextAlign.Center
                                    )
                                }
                            }
                        }

                        Spacer(modifier = Modifier.height(14.dp))

                        val pendingCount = viewModel.assignments.count { submissionsMap[it.id] == null }
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            HeroMetricPill("Courses", "${enrolledCourses.size}", Modifier.weight(1f))
                            HeroMetricPill("Pending", "$pendingCount", Modifier.weight(1f))
                            HeroMetricPill("Submitted", "${mySubmissions.size}", Modifier.weight(1f))
                            HeroMetricPill("Graded", "${gradedSubmissions.size}", Modifier.weight(1f))
                        }
                    }
                }
            }
        }

        // Quick Action Row
        item {
            StaggeredEntrance(index = 1) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    QuickActionTile("Submit Task", Icons.Default.UploadFile, Modifier.weight(1f)) {
                        onNavigateTab(BottomTab.TASKS)
                    }
                    QuickActionTile("Courses", Icons.Default.LibraryBooks, Modifier.weight(1f)) {
                        onNavigateTab(BottomTab.COURSES)
                    }
                    QuickActionTile("Grades", Icons.Default.Assessment, Modifier.weight(1f)) {
                        showGradesSheet = true
                    }
                    QuickActionTile("Feedback", Icons.Default.Forum, Modifier.weight(1f)) {
                        onNavigateTab(BottomTab.FEEDBACK)
                    }
                }
            }
        }

        // Active Courses Carousel
        item {
            Column {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 18.dp, vertical = 4.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "My Courses",
                        fontSize = 18.sp,
                        fontWeight = FontWeight.Bold,
                        color = ScholarisTextPrimary
                    )
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp),
                        modifier = Modifier.bounceClick { onNavigateTab(BottomTab.COURSES) }
                    ) {
                        Text(
                            text = "Browse All",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            color = ScholarisPrimary
                        )
                        Icon(
                            imageVector = Icons.AutoMirrored.Filled.ArrowForward,
                            contentDescription = null,
                            tint = ScholarisPrimary,
                            modifier = Modifier.size(14.dp)
                        )
                    }
                }
                Spacer(modifier = Modifier.height(6.dp))
                CourseCarousel(courses = enrolledCourses)
            }
        }

        // Recent Graded Highlights
        if (gradedSubmissions.isNotEmpty()) {
            item {
                StaggeredEntrance(index = 2) {
                    val latestGrade = gradedSubmissions.first()
                    Card(
                        shape = RoundedCornerShape(18.dp),
                        colors = CardDefaults.cardColors(containerColor = ScholarisSuccess.copy(alpha = 0.45f)),
                        border = BorderStroke(1.dp, ScholarisSuccessDark.copy(alpha = 0.3f)),
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp)
                            .bounceClick { showGradesSheet = true }
                    ) {
                        Row(
                            modifier = Modifier.padding(14.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(Icons.Default.CheckCircle, contentDescription = null, tint = ScholarisSuccessDark, modifier = Modifier.size(26.dp))
                            Spacer(modifier = Modifier.width(10.dp))
                            Column(modifier = Modifier.weight(1f)) {
                                Text("Latest Graded Work: ${latestGrade.assignmentTitle}", fontWeight = FontWeight.Bold, fontSize = 13.sp, color = ScholarisTextPrimary)
                                Text(
                                    text = "${latestGrade.marksValue?.toInt() ?: 0}/${latestGrade.grade?.maxMarks?.toInt() ?: 100} • ${latestGrade.effectiveFeedback ?: "View detailed feedback"}",
                                    fontSize = 12.sp,
                                    color = ScholarisSuccessDark
                                )
                            }
                        }
                    }
                }
            }
        }

        // Assignments Header
        item {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 18.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("Coursework & Deadlines", fontSize = 18.sp, fontWeight = FontWeight.Bold, color = ScholarisTextPrimary)
                Surface(
                    shape = RoundedCornerShape(8.dp),
                    color = ScholarisPendingBadge,
                    modifier = Modifier.bounceClick { onNavigateTab(BottomTab.TASKS) }
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(Icons.Default.PendingActions, contentDescription = null, tint = ScholarisPendingText, modifier = Modifier.size(13.dp))
                        Spacer(modifier = Modifier.width(4.dp))
                        Text("${viewModel.assignments.size} Total", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = ScholarisPendingText)
                    }
                }
            }
        }

        if (viewModel.assignments.isEmpty()) {
            item {
                Surface(
                    shape = RoundedCornerShape(18.dp),
                    color = ScholarisSurfaceVariant,
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp)
                ) {
                    Text(
                        text = "No assignments published yet. Pull or tap sync to refresh.",
                        color = ScholarisTextSecondary,
                        fontSize = 13.sp,
                        modifier = Modifier.padding(20.dp)
                    )
                }
            }
        } else {
            itemsIndexed(viewModel.assignments.take(10), key = { _, asg -> asg.id }) { idx, assignment ->
                val sub = submissionsMap[assignment.id]
                StaggeredEntrance(index = idx + 3) {
                    Box(modifier = Modifier.padding(horizontal = 16.dp)) {
                        SwipeableAssignmentCard(
                            assignment = assignment,
                            submission = sub,
                            onCardClick = { onAssignmentClick(assignment) },
                            onSwipeReminder = { onSwipeReminderNotice() }
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun HeroMetricPill(label: String, value: String, modifier: Modifier = Modifier) {
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(12.dp),
        color = Color.White.copy(alpha = 0.16f)
    ) {
        Column(
            modifier = Modifier.padding(vertical = 8.dp, horizontal = 6.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Text(value, color = Color.White, fontWeight = FontWeight.ExtraBold, fontSize = 16.sp, textAlign = TextAlign.Center)
            Text(label, color = Color.White.copy(alpha = 0.85f), fontSize = 10.sp, textAlign = TextAlign.Center)
        }
    }
}

@Composable
private fun QuickActionTile(
    label: String,
    icon: ImageVector,
    modifier: Modifier = Modifier,
    onClick: () -> Unit
) {
    Surface(
        modifier = modifier.bounceClick { onClick() },
        shape = RoundedCornerShape(16.dp),
        color = ScholarisSurface,
        border = BorderStroke(1.dp, ScholarisCardBorder),
        shadowElevation = 2.dp
    ) {
        Column(
            modifier = Modifier.padding(vertical = 12.dp, horizontal = 4.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Icon(icon, contentDescription = label, tint = ScholarisPrimary, modifier = Modifier.size(22.dp))
            Spacer(modifier = Modifier.height(6.dp))
            Text(label, fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = ScholarisTextPrimary, textAlign = TextAlign.Center)
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun StudentGradesBreakdownSheet(
    gradedSubmissions: List<edu.scholaris.portal.data.api.SubmissionDto>,
    avgPct: Double?,
    gpa10: Double?,
    onDismiss: () -> Unit
) {
    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = ScholarisSurface,
        shape = RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp, vertical = 10.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text("Academic Grades & Performance", fontSize = 20.sp, fontWeight = FontWeight.ExtraBold, color = ScholarisTextPrimary)

            Surface(
                shape = RoundedCornerShape(16.dp),
                color = ScholarisSurfaceVariant,
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier.padding(16.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column {
                        Text("Estimated 10-Pt GPA", fontSize = 12.sp, color = ScholarisTextSecondary)
                        Text(gpa10?.let { String.format("%.2f / 10.0", it) } ?: "No grades published", fontSize = 22.sp, fontWeight = FontWeight.ExtraBold, color = ScholarisPrimary)
                    }
                    Surface(shape = RoundedCornerShape(12.dp), color = ScholarisSuccess) {
                        Text(
                            text = avgPct?.let { "${it.toInt()}% Average" } ?: "--%",
                            color = ScholarisSuccessDark,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp)
                        )
                    }
                }
            }

            if (gradedSubmissions.isEmpty()) {
                Text("Once instructors grade your submissions, marks & rubric feedback appear here.", fontSize = 13.sp, color = ScholarisTextSecondary, modifier = Modifier.padding(vertical = 16.dp))
            } else {
                LazyColumn(
                    modifier = Modifier.height(340.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    itemsIndexed(gradedSubmissions) { _, sub ->
                        val marks = sub.marksValue
                        val max = sub.grade?.maxMarks ?: 100.0
                        val pct = sub.grade?.percentage ?: if (marks != null && max > 0) (marks / max) * 100.0 else 0.0
                        Card(
                            shape = RoundedCornerShape(16.dp),
                            colors = CardDefaults.cardColors(containerColor = Color.White),
                            border = BorderStroke(1.dp, ScholarisCardBorder),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text("${sub.courseCode} • ${sub.assignmentTitle}", fontWeight = FontWeight.Bold, fontSize = 14.sp, color = ScholarisTextPrimary, modifier = Modifier.weight(1f))
                                    Text(
                                        text = if (marks != null) "${marks.toInt()}/${max.toInt()}" else sub.status.uppercase(),
                                        fontWeight = FontWeight.ExtraBold,
                                        color = if (marks != null) ScholarisSuccessDark else ScholarisPrimary
                                    )
                                }
                                if (marks != null) {
                                    LinearProgressIndicator(
                                        progress = { (pct / 100.0).toFloat().coerceIn(0f, 1f) },
                                        color = ScholarisSuccessDark,
                                        trackColor = ScholarisSurfaceVariant,
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .height(6.dp)
                                            .clip(RoundedCornerShape(4.dp))
                                    )
                                }
                                if (!sub.effectiveFeedback.isNullOrBlank()) {
                                    Text("Feedback: ${sub.effectiveFeedback}", fontSize = 12.sp, color = ScholarisTextSecondary)
                                }
                            }
                        }
                    }
                }
            }
            Spacer(modifier = Modifier.height(16.dp))
        }
    }
}
