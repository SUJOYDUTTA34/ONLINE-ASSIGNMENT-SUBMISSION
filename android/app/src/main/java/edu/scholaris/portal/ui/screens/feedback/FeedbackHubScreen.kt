package edu.scholaris.portal.ui.screens.feedback

import androidx.compose.animation.AnimatedVisibility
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
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.sizeIn
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AddComment
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.Reply
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.outlined.StarBorder
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import edu.scholaris.portal.data.api.CourseDto
import edu.scholaris.portal.ui.animation.ScholarisAnimatedOutlinedButton
import edu.scholaris.portal.ui.animation.ScholarisCtaButton
import edu.scholaris.portal.ui.animation.ScholarisShinyButton
import edu.scholaris.portal.ui.animation.StaggeredEntrance
import edu.scholaris.portal.ui.screens.auth.authFieldColors
import edu.scholaris.portal.ui.screens.dashboard.DashboardViewModel
import edu.scholaris.portal.ui.theme.ScholarisBorder
import edu.scholaris.portal.ui.theme.ScholarisCardBorder
import edu.scholaris.portal.ui.theme.ScholarisError
import edu.scholaris.portal.ui.theme.ScholarisMinTouchTarget
import edu.scholaris.portal.ui.theme.ScholarisPrimary
import edu.scholaris.portal.ui.theme.ScholarisSpace16
import edu.scholaris.portal.ui.theme.ScholarisSpace8
import edu.scholaris.portal.ui.theme.ScholarisSuccess
import edu.scholaris.portal.ui.theme.ScholarisSuccessDark
import edu.scholaris.portal.ui.theme.ScholarisSurface
import edu.scholaris.portal.ui.theme.ScholarisSurfaceVariant
import edu.scholaris.portal.ui.theme.ScholarisTextPrimary
import edu.scholaris.portal.ui.theme.ScholarisTextSecondary

private val CATEGORY_META = listOf(
    "all" to "All",
    "faculty_review" to "Faculty Teaching",
    "course_quality" to "Course Content",
    "assignment_clarity" to "Assignment Clarity",
    "portal_experience" to "Portal Experience",
    "faculty_note" to "Faculty Guidance"
)

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun FeedbackHubScreen(viewModel: DashboardViewModel) {
    val user = viewModel.currentUser
    val isFacultyOrAdmin = user?.role == "faculty" || user?.role == "admin"

    var selectedCategoryFilter by remember { mutableStateOf("all") }
    var showComposer by remember { mutableStateOf(false) }

    var composeCategory by remember {
        mutableStateOf(if (isFacultyOrAdmin) "faculty_note" else "faculty_review")
    }
    var selectedCourse by remember { mutableStateOf<CourseDto?>(viewModel.courses.firstOrNull()) }
    var courseExpanded by remember { mutableStateOf(false) }
    var rating by remember { mutableIntStateOf(5) }
    var message by remember { mutableStateOf("") }
    var isAnonymous by remember { mutableStateOf(false) }

    var replyTargetId by remember { mutableStateOf<String?>(null) }
    var replyDraft by remember { mutableStateOf("") }

    LaunchedEffect(Unit) {
        viewModel.refreshFeedbacks()
    }

    val filtered = remember(viewModel.feedbacks, selectedCategoryFilter) {
        if (selectedCategoryFilter == "all") {
            viewModel.feedbacks
        } else {
            viewModel.feedbacks.filter { it.category == selectedCategoryFilter }
        }
    }

    val avgRating = remember(viewModel.feedbacks) {
        if (viewModel.feedbacks.isEmpty()) 0.0
        else viewModel.feedbacks.map { it.rating }.average()
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize().imePadding(),
        contentPadding = PaddingValues(horizontal = ScholarisSpace16, vertical = ScholarisSpace16),
        verticalArrangement = Arrangement.spacedBy(ScholarisSpace16)
    ) {
        item {
            Card(
                shape = RoundedCornerShape(22.dp),
                colors = CardDefaults.cardColors(containerColor = ScholarisPrimary),
                elevation = CardDefaults.cardElevation(defaultElevation = 4.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier.padding(18.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "Real-Time Feedback Hub",
                            color = Color.White,
                            fontSize = 20.sp,
                            fontWeight = FontWeight.ExtraBold
                        )
                        Text(
                            text = "${viewModel.feedbacks.size} live reviews • Instant portal sync",
                            color = Color.White.copy(alpha = 0.85f),
                            fontSize = 12.sp
                        )
                        Spacer(modifier = Modifier.height(10.dp))
                        ScholarisAnimatedOutlinedButton(
                            text = if (showComposer) "Close Composer" else if (isFacultyOrAdmin) "Post Guidance Note" else "Share Course Feedback",
                            onClick = { showComposer = !showComposer },
                            containerColor = Color.White,
                            contentColor = ScholarisPrimary,
                            leadingIcon = { Icon(Icons.Default.AddComment, contentDescription = null, modifier = Modifier.size(16.dp), tint = ScholarisPrimary) }
                        )
                    }

                    Spacer(modifier = Modifier.width(12.dp))

                    Surface(
                        shape = RoundedCornerShape(16.dp),
                        color = Color.White.copy(alpha = 0.16f)
                    ) {
                        Column(
                            modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                            horizontalAlignment = Alignment.CenterHorizontally
                        ) {
                            Text(
                                text = String.format("%.1f", avgRating),
                                color = Color.White,
                                fontSize = 24.sp,
                                fontWeight = FontWeight.ExtraBold
                            )
                            Row {
                                Icon(Icons.Default.Star, contentDescription = null, tint = Color(0xFFFACC15), modifier = Modifier.size(14.dp))
                                Text(" Avg", color = Color.White, fontSize = 11.sp)
                            }
                        }
                    }
                }
            }
        }

        item {
            AnimatedVisibility(visible = showComposer) {
                Card(
                    shape = RoundedCornerShape(20.dp),
                    colors = CardDefaults.cardColors(containerColor = ScholarisSurface),
                    border = BorderStroke(1.dp, ScholarisPrimary.copy(alpha = 0.35f)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Text(
                            text = if (isFacultyOrAdmin) "Publish Faculty Note / Update" else "Submit Course & Faculty Feedback",
                            fontSize = 16.sp,
                            fontWeight = FontWeight.Bold,
                            color = ScholarisTextPrimary
                        )

                        ExposedDropdownMenuBox(expanded = courseExpanded, onExpandedChange = { courseExpanded = !courseExpanded }) {
                            OutlinedTextField(
                                value = selectedCourse?.let { "${it.courseCode} • ${it.courseName}" } ?: "General Institutional Feedback",
                                onValueChange = {},
                                readOnly = true,
                                label = { Text("Course Context") },
                                trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = courseExpanded) },
                                colors = authFieldColors(),
                                modifier = Modifier
                                    .menuAnchor()
                                    .fillMaxWidth()
                            )
                            ExposedDropdownMenu(expanded = courseExpanded, onDismissRequest = { courseExpanded = false }) {
                                DropdownMenuItem(
                                    text = { Text("General Institutional Experience") },
                                    onClick = { selectedCourse = null; courseExpanded = false }
                                )
                                viewModel.courses.forEach { c ->
                                    DropdownMenuItem(
                                        text = { Text("${c.courseCode} — ${c.courseName}") },
                                        onClick = { selectedCourse = c; courseExpanded = false }
                                    )
                                }
                            }
                        }

                        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            CATEGORY_META.drop(1).forEach { (key, label) ->
                                FilterChip(
                                    selected = composeCategory == key,
                                    onClick = { composeCategory = key },
                                    label = { Text(label, fontSize = 11.sp) },
                                    colors = FilterChipDefaults.filterChipColors(
                                        selectedContainerColor = ScholarisPrimary,
                                        selectedLabelColor = Color.White
                                    )
                                )
                            }
                        }

                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text("Rating:", fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.onSurface)
                            Spacer(modifier = Modifier.width(ScholarisSpace8))
                            (1..5).forEach { star ->
                                IconButton(
                                    onClick = { rating = star },
                                    modifier = Modifier.sizeIn(minWidth = ScholarisMinTouchTarget, minHeight = ScholarisMinTouchTarget)
                                ) {
                                    Icon(
                                        imageVector = if (star <= rating) Icons.Default.Star else Icons.Outlined.StarBorder,
                                        contentDescription = "$star stars",
                                        tint = if (star <= rating) Color(0xFFF59E0B) else Color.Gray
                                    )
                                }
                            }
                        }

                        OutlinedTextField(
                            value = message,
                            onValueChange = { message = it },
                            label = { Text("Your Feedback *") },
                            placeholder = { Text("Share constructive feedback visible in real time...") },
                            minLines = 3,
                            colors = authFieldColors(),
                            modifier = Modifier.fillMaxWidth()
                        )

                        if (!isFacultyOrAdmin) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Checkbox(
                                    checked = isAnonymous,
                                    onCheckedChange = { isAnonymous = it },
                                    colors = CheckboxDefaults.colors(checkedColor = ScholarisPrimary)
                                )
                                Text("Hide my name publicly", fontSize = 12.sp, color = ScholarisTextSecondary)
                            }
                        }

                        ScholarisCtaButton(
                            text = if (viewModel.isActionRunning) "Publishing..." else "Publish Feedback Live",
                            isLoading = viewModel.isActionRunning,
                            enabled = !viewModel.isActionRunning && message.trim().length >= 3,
                            onClick = {
                                viewModel.postFeedback(selectedCourse, composeCategory, rating, message, isAnonymous) {
                                    message = ""
                                    showComposer = false
                                }
                            }
                        )
                    }
                }
            }
        }

        item {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                CATEGORY_META.forEach { (key, label) ->
                    FilterChip(
                        selected = selectedCategoryFilter == key,
                        onClick = { selectedCategoryFilter = key },
                        label = { Text(label, fontSize = 12.sp) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = ScholarisPrimary,
                            selectedLabelColor = Color.White
                        )
                    )
                }
            }
        }

        if (filtered.isEmpty()) {
            item {
                Surface(
                    shape = RoundedCornerShape(16.dp),
                    color = ScholarisSurfaceVariant,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = "No feedback entries yet in this category. Be the first to publish!",
                        color = ScholarisTextSecondary,
                        fontSize = 13.sp,
                        modifier = Modifier.padding(20.dp)
                    )
                }
            }
        } else {
            itemsIndexed(filtered, key = { _, fb -> fb.id }) { idx, fb ->
                val catLabel = CATEGORY_META.firstOrNull { it.first == fb.category }?.second ?: fb.category
                val canDelete = user != null && (user.role == "admin" || fb.authorId == user.id)
                StaggeredEntrance(index = idx) {
                    Card(
                        shape = RoundedCornerShape(18.dp),
                        colors = CardDefaults.cardColors(containerColor = ScholarisSurface),
                        border = BorderStroke(1.dp, ScholarisCardBorder),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(16.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                        Text(fb.authorName.ifBlank { "Portal User" }, fontWeight = FontWeight.Bold, fontSize = 14.sp, color = ScholarisTextPrimary)
                                        Surface(shape = RoundedCornerShape(6.dp), color = ScholarisSurfaceVariant) {
                                            Text(
                                                text = fb.authorRole.uppercase(),
                                                fontSize = 9.sp,
                                                fontWeight = FontWeight.Bold,
                                                color = ScholarisPrimary,
                                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                                            )
                                        }
                                    }
                                    Text(
                                        text = listOfNotNull(catLabel, fb.courseCode?.takeIf { it.isNotBlank() }).joinToString(" • "),
                                        fontSize = 11.sp,
                                        color = ScholarisTextSecondary
                                    )
                                }

                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    repeat(fb.rating.coerceIn(1, 5)) {
                                        Icon(Icons.Default.Star, contentDescription = null, tint = Color(0xFFF59E0B), modifier = Modifier.size(14.dp))
                                    }
                                    if (canDelete) {
                                        IconButton(
                                            onClick = { viewModel.deleteFeedback(fb.id) },
                                            modifier = Modifier.sizeIn(minWidth = ScholarisMinTouchTarget, minHeight = ScholarisMinTouchTarget)
                                        ) {
                                            Icon(Icons.Default.DeleteOutline, contentDescription = "Delete feedback", tint = MaterialTheme.colorScheme.error, modifier = Modifier.size(18.dp))
                                        }
                                    }
                                }
                            }

                            Spacer(modifier = Modifier.height(8.dp))
                            Text(fb.message, fontSize = 13.sp, color = ScholarisTextPrimary)

                            if (!fb.facultyReply.isNullOrBlank()) {
                                Spacer(modifier = Modifier.height(10.dp))
                                Surface(
                                    shape = RoundedCornerShape(12.dp),
                                    color = ScholarisSuccess.copy(alpha = 0.45f),
                                    border = BorderStroke(1.dp, ScholarisSuccessDark.copy(alpha = 0.25f)),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Column(modifier = Modifier.padding(10.dp)) {
                                        Text(
                                            text = "Reply • ${fb.repliedByName ?: "Faculty"}",
                                            fontSize = 11.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = ScholarisSuccessDark
                                        )
                                        Text(fb.facultyReply, fontSize = 12.sp, color = ScholarisTextPrimary, modifier = Modifier.padding(top = 2.dp))
                                    }
                                }
                            }

                            if (isFacultyOrAdmin) {
                                if (replyTargetId == fb.id) {
                                    Spacer(modifier = Modifier.height(10.dp))
                                    OutlinedTextField(
                                        value = replyDraft,
                                        onValueChange = { replyDraft = it },
                                        label = { Text("Faculty Reply") },
                                        colors = authFieldColors(),
                                        modifier = Modifier.fillMaxWidth()
                                    )
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 6.dp)) {
                                        TextButton(onClick = { replyTargetId = null; replyDraft = "" }) {
                                            Text("Cancel")
                                        }
                                        ScholarisAnimatedOutlinedButton(
                                            text = "Post Reply",
                                            enabled = replyDraft.trim().length >= 2,
                                            onClick = {
                                                viewModel.replyToFeedback(fb.id, replyDraft) {
                                                    replyTargetId = null
                                                    replyDraft = ""
                                                }
                                            }
                                        )
                                    }
                                } else {
                                    TextButton(
                                        onClick = {
                                            replyTargetId = fb.id
                                            replyDraft = fb.facultyReply.orEmpty()
                                        },
                                        modifier = Modifier.padding(top = 4.dp)
                                    ) {
                                        Icon(Icons.Default.Reply, contentDescription = null, modifier = Modifier.size(15.dp))
                                        Spacer(modifier = Modifier.width(4.dp))
                                        Text(if (fb.facultyReply.isNullOrBlank()) "Reply as Faculty" else "Edit Reply", fontSize = 12.sp)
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
