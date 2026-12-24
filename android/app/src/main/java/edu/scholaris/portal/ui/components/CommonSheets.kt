package edu.scholaris.portal.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.DoneAll
import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.Grade
import androidx.compose.material.icons.filled.MailOutline
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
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
import androidx.compose.material3.ModalBottomSheet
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
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import edu.scholaris.portal.R
import edu.scholaris.portal.data.api.CourseDto
import edu.scholaris.portal.data.api.NotificationDto
import edu.scholaris.portal.data.api.SubmissionDto
import edu.scholaris.portal.data.api.UserDto
import edu.scholaris.portal.ui.animation.ScholarisAnimatedOutlinedButton
import edu.scholaris.portal.ui.animation.ScholarisShinyButton
import edu.scholaris.portal.ui.animation.bounceClick
import edu.scholaris.portal.ui.screens.auth.authFieldColors
import edu.scholaris.portal.ui.screens.dashboard.DashboardViewModel
import edu.scholaris.portal.ui.theme.ScholarisAccent
import edu.scholaris.portal.ui.theme.ScholarisBorder
import edu.scholaris.portal.ui.theme.ScholarisCardBorder
import edu.scholaris.portal.ui.theme.ScholarisError
import edu.scholaris.portal.ui.theme.ScholarisPrimary
import edu.scholaris.portal.ui.theme.ScholarisSuccess
import edu.scholaris.portal.ui.theme.ScholarisSuccessDark
import edu.scholaris.portal.ui.theme.ScholarisSurface
import edu.scholaris.portal.ui.theme.ScholarisSurfaceVariant
import edu.scholaris.portal.ui.theme.ScholarisTextPrimary
import edu.scholaris.portal.ui.theme.ScholarisTextSecondary
import edu.scholaris.portal.util.NativePortalHelpers

@Composable
fun ScholarisTopHeader(
    user: UserDto?,
    unreadCount: Int,
    isSyncing: Boolean,
    onRefreshClick: () -> Unit,
    onNotificationsClick: () -> Unit,
    onContactSupportClick: () -> Unit,
    onSettingsClick: () -> Unit
) {
    Surface(
        modifier = Modifier.fillMaxWidth(),
        color = ScholarisSurface,
        shadowElevation = 3.dp
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .statusBarsPadding()
                .padding(horizontal = 16.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                Surface(
                    shape = CircleShape,
                    color = Color.White,
                    border = BorderStroke(1.5.dp, ScholarisBorder),
                    shadowElevation = 2.dp,
                    modifier = Modifier.size(40.dp)
                ) {
                    Image(
                        painter = painterResource(id = R.drawable.scholaris_emblem),
                        contentDescription = "Scholaris Emblem",
                        contentScale = ContentScale.Crop,
                        modifier = Modifier
                            .padding(2.dp)
                            .clip(CircleShape)
                    )
                }
                Spacer(modifier = Modifier.width(10.dp))
                Column {
                    Text(
                        text = "Scholaris",
                        fontSize = 18.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = ScholarisTextPrimary
                    )
                    Text(
                        text = when (user?.role) {
                            "admin" -> "Admin Console"
                            "faculty" -> "Faculty Portal"
                            else -> "Student Portal"
                        } + if (isSyncing) " • Syncing..." else "",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = ScholarisPrimary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }

            Row(verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = onRefreshClick, modifier = Modifier.size(38.dp)) {
                    Icon(Icons.Default.Refresh, contentDescription = "Sync Portal", tint = ScholarisTextSecondary, modifier = Modifier.size(20.dp))
                }
                IconButton(onClick = onContactSupportClick, modifier = Modifier.size(38.dp)) {
                    Icon(Icons.Default.MailOutline, contentDescription = "Contact Authority", tint = ScholarisPrimary, modifier = Modifier.size(20.dp))
                }
                IconButton(onClick = onNotificationsClick, modifier = Modifier.size(38.dp)) {
                    BadgedBox(
                        badge = {
                            if (unreadCount > 0) {
                                Badge(containerColor = ScholarisError, contentColor = Color.White) {
                                    Text(if (unreadCount > 99) "99+" else "$unreadCount", fontSize = 9.sp)
                                }
                            }
                        }
                    ) {
                        Icon(Icons.Default.Notifications, contentDescription = "Notifications", tint = ScholarisPrimary, modifier = Modifier.size(21.dp))
                    }
                }
                IconButton(onClick = onSettingsClick, modifier = Modifier.size(38.dp)) {
                    Icon(Icons.Default.Settings, contentDescription = "Settings", tint = ScholarisTextSecondary, modifier = Modifier.size(20.dp))
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun NotificationsSheet(
    notifications: List<NotificationDto>,
    onMarkRead: (String) -> Unit,
    onMarkAllRead: () -> Unit,
    onDelete: (String) -> Unit,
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
                .padding(horizontal = 20.dp, vertical = 8.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("Notifications", fontSize = 20.sp, fontWeight = FontWeight.ExtraBold, color = ScholarisTextPrimary)
                if (notifications.any { !it.read }) {
                    TextButton(onClick = onMarkAllRead) {
                        Icon(Icons.Default.DoneAll, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(modifier = Modifier.width(4.dp))
                        Text("Mark all read", fontWeight = FontWeight.Bold)
                    }
                }
            }

            Spacer(modifier = Modifier.height(8.dp))

            if (notifications.isEmpty()) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 36.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text("You're all caught up!", color = ScholarisTextSecondary, fontSize = 14.sp)
                }
            } else {
                LazyColumn(
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.height(380.dp)
                ) {
                    items(notifications, key = { it.id }) { notif ->
                        Surface(
                            shape = RoundedCornerShape(16.dp),
                            color = if (notif.read) Color.White else ScholarisSurfaceVariant,
                            border = BorderStroke(
                                1.dp,
                                if (notif.read) ScholarisCardBorder else ScholarisPrimary.copy(alpha = 0.35f)
                            ),
                            modifier = Modifier
                                .fillMaxWidth()
                                .bounceClick {
                                    if (!notif.read) onMarkRead(notif.id)
                                }
                        ) {
                            Row(
                                modifier = Modifier.padding(14.dp),
                                verticalAlignment = Alignment.Top
                            ) {
                                Box(
                                    modifier = Modifier
                                        .padding(top = 4.dp)
                                        .size(9.dp)
                                        .clip(CircleShape)
                                        .background(if (notif.read) Color.LightGray else ScholarisPrimary)
                                )
                                Spacer(modifier = Modifier.width(12.dp))
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = notif.title,
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 14.sp,
                                        color = ScholarisTextPrimary
                                    )
                                    Spacer(modifier = Modifier.height(3.dp))
                                    Text(
                                        text = notif.message,
                                        fontSize = 12.sp,
                                        color = ScholarisTextSecondary
                                    )
                                    if (notif.createdAt.isNotBlank()) {
                                        Text(
                                            text = notif.createdAt.take(16).replace("T", " "),
                                            fontSize = 10.sp,
                                            color = ScholarisTextSecondary.copy(alpha = 0.7f),
                                            modifier = Modifier.padding(top = 4.dp)
                                        )
                                    }
                                }
                                IconButton(onClick = { onDelete(notif.id) }, modifier = Modifier.size(30.dp)) {
                                    Icon(Icons.Default.DeleteOutline, contentDescription = "Remove", tint = ScholarisError, modifier = Modifier.size(18.dp))
                                }
                            }
                        }
                    }
                }
            }
            Spacer(modifier = Modifier.height(20.dp))
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun ContactAuthoritySheet(
    user: UserDto?,
    viewModel: DashboardViewModel,
    onDismiss: () -> Unit
) {
    val context = LocalContext.current
    val categories = listOf("Submission Technical Issue", "Deadline Extension Inquiry", "Account / 2FA Recovery", "Course Enrollment Help", "General Support")
    val urgencies = listOf("Standard", "Urgent", "Critical Deadline")

    var fullName by remember { mutableStateOf(user?.name ?: "") }
    var email by remember { mutableStateOf(user?.email ?: "") }
    var idNum by remember { mutableStateOf(user?.studentIdNumber ?: user?.employeeIdNumber ?: "") }
    var category by remember { mutableStateOf(categories.first()) }
    var urgency by remember { mutableStateOf("Standard") }
    var subject by remember { mutableStateOf("") }
    var message by remember { mutableStateOf("") }
    var catExpanded by remember { mutableStateOf(false) }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = ScholarisSurface,
        shape = RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 10.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text("Contact Institutional Authority", fontSize = 20.sp, fontWeight = FontWeight.ExtraBold, color = ScholarisTextPrimary)
            Text("Official academic desk & emergency technical support", fontSize = 12.sp, color = ScholarisTextSecondary)

            OutlinedTextField(
                value = fullName,
                onValueChange = { fullName = it },
                label = { Text("Your Name *") },
                colors = authFieldColors(),
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )
            OutlinedTextField(
                value = email,
                onValueChange = { email = it },
                label = { Text("Reply Email *") },
                colors = authFieldColors(),
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )
            OutlinedTextField(
                value = idNum,
                onValueChange = { idNum = it },
                label = { Text("Institutional ID (Optional)") },
                colors = authFieldColors(),
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )

            ExposedDropdownMenuBox(expanded = catExpanded, onExpandedChange = { catExpanded = !catExpanded }) {
                OutlinedTextField(
                    value = category,
                    onValueChange = {},
                    readOnly = true,
                    label = { Text("Inquiry Category") },
                    trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = catExpanded) },
                    colors = authFieldColors(),
                    modifier = Modifier
                        .menuAnchor()
                        .fillMaxWidth()
                )
                ExposedDropdownMenu(expanded = catExpanded, onDismissRequest = { catExpanded = false }) {
                    categories.forEach { c ->
                        DropdownMenuItem(text = { Text(c) }, onClick = { category = c; catExpanded = false })
                    }
                }
            }

            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                urgencies.forEach { level ->
                    FilterChip(
                        selected = urgency == level,
                        onClick = { urgency = level },
                        label = { Text(level, fontSize = 12.sp) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = ScholarisPrimary,
                            selectedLabelColor = Color.White
                        )
                    )
                }
            }

            OutlinedTextField(
                value = subject,
                onValueChange = { subject = it },
                label = { Text("Subject *") },
                colors = authFieldColors(),
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )
            OutlinedTextField(
                value = message,
                onValueChange = { message = it },
                label = { Text("Message *") },
                minLines = 3,
                colors = authFieldColors(),
                modifier = Modifier.fillMaxWidth()
            )

            ScholarisShinyButton(
                text = if (viewModel.isActionRunning) "Sending Inquiry..." else "Submit Inquiry",
                isLoading = viewModel.isActionRunning,
                enabled = fullName.isNotBlank() && email.isNotBlank() && subject.isNotBlank() && message.isNotBlank(),
                onClick = {
                    viewModel.sendInquiry(fullName, email, idNum, category, urgency, subject, message) {
                        onDismiss()
                    }
                }
            )

            ScholarisAnimatedOutlinedButton(
                text = "Open Direct Mail Client Fallback",
                onClick = {
                    NativePortalHelpers.openExternalUrl(
                        context,
                        "mailto:support@scholaris.edu?subject=${android.net.Uri.encode("[$urgency] $subject")}&body=${android.net.Uri.encode(message)}"
                    )
                },
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(modifier = Modifier.height(18.dp))
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun GradingBottomSheet(
    submission: SubmissionDto,
    viewModel: DashboardViewModel,
    onDismiss: () -> Unit
) {
    val context = LocalContext.current
    val maxMarks = submission.grade?.maxMarks ?: 100.0
    var marksText by remember {
        mutableStateOf(
            submission.marksValue?.let {
                if (it % 1.0 == 0.0) it.toInt().toString() else it.toString()
            } ?: "90"
        )
    }
    var maxMarksText by remember { mutableStateOf(maxMarks.toInt().toString()) }
    var feedbackText by remember { mutableStateOf(submission.effectiveFeedback.orEmpty()) }
    var internalNotesText by remember { mutableStateOf(submission.grade?.internalNotes.orEmpty()) }

    val parsedMarks = marksText.toDoubleOrNull() ?: 0.0
    val parsedMax = (maxMarksText.toDoubleOrNull() ?: 100.0).coerceAtLeast(1.0)
    val computedPct = ((parsedMarks / parsedMax) * 100.0).coerceIn(0.0, 100.0)

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = ScholarisSurface,
        shape = RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 10.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Default.Grade, contentDescription = null, tint = ScholarisPrimary, modifier = Modifier.size(24.dp))
                Spacer(modifier = Modifier.width(8.dp))
                Text("Grade Coursework", fontSize = 20.sp, fontWeight = FontWeight.ExtraBold, color = ScholarisTextPrimary)
            }

            Surface(
                shape = RoundedCornerShape(14.dp),
                color = ScholarisSurfaceVariant,
                border = BorderStroke(1.dp, ScholarisBorder)
            ) {
                Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(submission.studentName, fontWeight = FontWeight.Bold, color = ScholarisTextPrimary)
                    Text("${submission.courseCode} • ${submission.assignmentTitle}", fontSize = 12.sp, color = ScholarisPrimary)
                    Text("File: ${submission.effectiveFileName} • Receipt #${submission.receiptId ?: "N/A"}", fontSize = 11.sp, color = ScholarisTextSecondary)
                    val fKeyOrUrl = submission.effectiveFileKey ?: submission.effectiveFileUrl
                    if (!fKeyOrUrl.isNullOrBlank()) {
                        TextButton(
                            onClick = { viewModel.downloadAndOpenFile(context, fKeyOrUrl, submission.effectiveFileName) },
                            modifier = Modifier.padding(top = 2.dp)
                        ) {
                            Icon(Icons.Default.Download, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.width(6.dp))
                            Text("Download & Inspect File", fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }

            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                OutlinedTextField(
                    value = marksText,
                    onValueChange = { marksText = it },
                    label = { Text("Marks Obtained") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    singleLine = true,
                    colors = authFieldColors(),
                    modifier = Modifier.weight(1f)
                )
                OutlinedTextField(
                    value = maxMarksText,
                    onValueChange = { maxMarksText = it },
                    label = { Text("Max Marks") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    singleLine = true,
                    colors = authFieldColors(),
                    modifier = Modifier.weight(1f)
                )
            }

            Surface(
                shape = RoundedCornerShape(10.dp),
                color = ScholarisSuccess.copy(alpha = 0.65f)
            ) {
                Text(
                    text = "Calculated Score: ${String.format("%.1f", computedPct)}%",
                    color = ScholarisSuccessDark,
                    fontWeight = FontWeight.Bold,
                    fontSize = 13.sp,
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp)
                )
            }

            OutlinedTextField(
                value = feedbackText,
                onValueChange = { feedbackText = it },
                label = { Text("Student Feedback *") },
                placeholder = { Text("Strengths, rubric notes, suggestions...") },
                minLines = 3,
                colors = authFieldColors(),
                modifier = Modifier.fillMaxWidth()
            )

            OutlinedTextField(
                value = internalNotesText,
                onValueChange = { internalNotesText = it },
                label = { Text("Private Faculty Notes (Optional)") },
                minLines = 2,
                colors = authFieldColors(),
                modifier = Modifier.fillMaxWidth()
            )

            ScholarisShinyButton(
                text = if (viewModel.isActionRunning) "Publishing Grade..." else "Publish Grade & Feedback",
                isLoading = viewModel.isActionRunning,
                enabled = marksText.toDoubleOrNull() != null && parsedMarks in 0.0..parsedMax,
                onClick = {
                    viewModel.gradeSubmission(
                        submission = submission,
                        marksObtained = parsedMarks,
                        maxMarks = parsedMax,
                        feedback = feedbackText.ifBlank { "Reviewed and graded." },
                        internalNotes = internalNotesText
                    ) { onDismiss() }
                }
            )
            Spacer(modifier = Modifier.height(16.dp))
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun CreateAssignmentDialog(
    courses: List<CourseDto>,
    viewModel: DashboardViewModel,
    onDismiss: () -> Unit
) {
    if (courses.isEmpty()) {
        AlertDialog(
            onDismissRequest = onDismiss,
            title = { Text("No Courses Available") },
            text = { Text("Create or select an active course first before publishing an assignment.") },
            confirmButton = { TextButton(onClick = onDismiss) { Text("Close") } },
            containerColor = ScholarisSurface
        )
        return
    }

    var selectedCourse by remember { mutableStateOf(courses.first()) }
    var courseExpanded by remember { mutableStateOf(false) }
    var title by remember { mutableStateOf("") }
    var description by remember { mutableStateOf("") }
    var instructions by remember { mutableStateOf("") }
    var maxMarksText by remember { mutableStateOf("100") }
    var dueDateText by remember { mutableStateOf("2026-12-31") }
    var allowLate by remember { mutableStateOf(true) }
    var allowResubmit by remember { mutableStateOf(true) }
    var selectedType by remember { mutableStateOf("all") }
    var showDatePicker by remember { mutableStateOf(false) }

    if (showDatePicker) {
        ScholarisDatePickerDialog(
            onDateSelected = { dueDateText = it },
            onDismiss = { showDatePicker = false }
        )
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = ScholarisSurface,
        shape = RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 10.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text("Publish New Assignment", fontSize = 20.sp, fontWeight = FontWeight.ExtraBold, color = ScholarisTextPrimary)

            ExposedDropdownMenuBox(expanded = courseExpanded, onExpandedChange = { courseExpanded = !courseExpanded }) {
                OutlinedTextField(
                    value = "${selectedCourse.courseCode} • ${selectedCourse.courseName}",
                    onValueChange = {},
                    readOnly = true,
                    label = { Text("Target Course") },
                    trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = courseExpanded) },
                    colors = authFieldColors(),
                    modifier = Modifier
                        .menuAnchor()
                        .fillMaxWidth()
                )
                ExposedDropdownMenu(expanded = courseExpanded, onDismissRequest = { courseExpanded = false }) {
                    courses.forEach { c ->
                        DropdownMenuItem(
                            text = { Text("${c.courseCode} — ${c.courseName}") },
                            onClick = { selectedCourse = c; courseExpanded = false }
                        )
                    }
                }
            }

            OutlinedTextField(
                value = title,
                onValueChange = { title = it },
                label = { Text("Assignment Title *") },
                singleLine = true,
                colors = authFieldColors(),
                modifier = Modifier.fillMaxWidth()
            )
            OutlinedTextField(
                value = description,
                onValueChange = { description = it },
                label = { Text("Summary / Description *") },
                minLines = 2,
                colors = authFieldColors(),
                modifier = Modifier.fillMaxWidth()
            )
            OutlinedTextField(
                value = instructions,
                onValueChange = { instructions = it },
                label = { Text("Grading Rubric / Instructions") },
                minLines = 2,
                colors = authFieldColors(),
                modifier = Modifier.fillMaxWidth()
            )

            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(
                    value = maxMarksText,
                    onValueChange = { maxMarksText = it.filter { ch -> ch.isDigit() } },
                    label = { Text("Max Marks") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    singleLine = true,
                    colors = authFieldColors(),
                    modifier = Modifier.weight(0.45f)
                )
                OutlinedTextField(
                    value = dueDateText,
                    onValueChange = {},
                    readOnly = true,
                    label = { Text("Due Date") },
                    trailingIcon = {
                        IconButton(onClick = { showDatePicker = true }) {
                            Icon(Icons.Default.CalendarMonth, contentDescription = "Pick Date", tint = ScholarisAccent)
                        }
                    },
                    colors = authFieldColors(),
                    modifier = Modifier
                        .weight(0.55f)
                        .clickable { showDatePicker = true }
                )
            }

            Text("Allowed Submission File Formats", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = ScholarisTextSecondary)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("all" to "All Safe Files", "pdf" to "PDF Only", "docx" to "DOCX + PDF", "zip" to "ZIP Archive").forEach { (key, label) ->
                    FilterChip(
                        selected = selectedType == key,
                        onClick = { selectedType = key },
                        label = { Text(label, fontSize = 12.sp) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = ScholarisPrimary,
                            selectedLabelColor = Color.White
                        )
                    )
                }
            }

            Row(verticalAlignment = Alignment.CenterVertically) {
                Checkbox(checked = allowLate, onCheckedChange = { allowLate = it }, colors = CheckboxDefaults.colors(checkedColor = ScholarisPrimary))
                Text("Allow late submissions (5%/day penalty)", fontSize = 12.sp, color = ScholarisTextPrimary)
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Checkbox(checked = allowResubmit, onCheckedChange = { allowResubmit = it }, colors = CheckboxDefaults.colors(checkedColor = ScholarisPrimary))
                Text("Allow student resubmissions (up to 3 versions)", fontSize = 12.sp, color = ScholarisTextPrimary)
            }

            ScholarisShinyButton(
                text = if (viewModel.isActionRunning) "Publishing..." else "Publish Assignment",
                isLoading = viewModel.isActionRunning,
                enabled = title.isNotBlank() && description.isNotBlank(),
                onClick = {
                    val types = when (selectedType) {
                        "pdf" -> listOf("pdf")
                        "docx" -> listOf("pdf", "docx")
                        "zip" -> listOf("zip")
                        else -> listOf("all")
                    }
                    viewModel.publishAssignment(
                        course = selectedCourse,
                        title = title,
                        description = description,
                        instructions = instructions,
                        maxMarks = maxMarksText.toIntOrNull() ?: 100,
                        dueAtIso = "${dueDateText}T23:59:59.000Z",
                        allowLate = allowLate,
                        allowResubmission = allowResubmit,
                        allowedFileTypes = types
                    ) { onDismiss() }
                }
            )
            Spacer(modifier = Modifier.height(16.dp))
        }
    }
}
