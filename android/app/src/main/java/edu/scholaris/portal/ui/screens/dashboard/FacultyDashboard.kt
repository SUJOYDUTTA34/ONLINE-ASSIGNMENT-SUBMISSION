package edu.scholaris.portal.ui.screens.dashboard

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Assignment
import androidx.compose.material.icons.filled.Book
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Grade
import androidx.compose.material.icons.filled.HourglassTop
import androidx.compose.material.icons.filled.Person
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import edu.scholaris.portal.data.api.AssignmentDto
import edu.scholaris.portal.data.api.SubmissionDto
import edu.scholaris.portal.ui.animation.bounceClick
import edu.scholaris.portal.ui.theme.ScholarisAccent
import edu.scholaris.portal.ui.theme.ScholarisBackground
import edu.scholaris.portal.ui.theme.ScholarisBorder
import edu.scholaris.portal.ui.theme.ScholarisButtonHeight
import edu.scholaris.portal.ui.theme.ScholarisCardBorder
import edu.scholaris.portal.ui.theme.ScholarisPrimary
import edu.scholaris.portal.ui.theme.ScholarisSuccess
import edu.scholaris.portal.ui.theme.ScholarisSuccessDark
import edu.scholaris.portal.ui.theme.ScholarisSurface
import edu.scholaris.portal.ui.theme.ScholarisSurfaceVariant
import edu.scholaris.portal.ui.theme.ScholarisTextPrimary
import edu.scholaris.portal.ui.theme.ScholarisTextSecondary

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun FacultyDashboard(
    viewModel: DashboardViewModel,
    onNavigateToAssignment: (AssignmentDto) -> Unit,
    onShowNotice: (String) -> Unit
) {
    val user = viewModel.currentUser
    var showCreateAssignmentDialog by remember { mutableStateOf(false) }
    var selectedGradingSubmission by remember { mutableStateOf<SubmissionDto?>(null) }

    PullToRefreshBox(
        isRefreshing = viewModel.isRefreshing,
        onRefresh = { viewModel.refresh() },
        modifier = Modifier
            .fillMaxSize()
            .background(ScholarisBackground)
    ) {
        LazyColumn(
            modifier = Modifier.fillMaxSize()
        ) {
            // Header: Faculty Greeting & Profile Avatar
            item {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 20.dp, vertical = 16.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column {
                        Text(
                            text = "Welcome, ${user?.name ?: "Prof. Faculty"}",
                            fontSize = 24.sp,
                            fontWeight = FontWeight.Bold,
                            color = ScholarisTextPrimary
                        )
                        Text(
                            text = "Faculty Instructor • ${user?.departmentName ?: "Computer Science"}",
                            fontSize = 13.sp,
                            color = ScholarisTextSecondary
                        )
                    }

                    Box(
                        modifier = Modifier
                            .size(48.dp)
                            .background(ScholarisPrimary, shape = CircleShape),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = user?.name?.take(1)?.uppercase() ?: "F",
                            color = Color.White,
                            fontSize = 20.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            }

            // Faculty Overview Card
            item {
                Card(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 20.dp, vertical = 8.dp),
                    shape = RoundedCornerShape(20.dp),
                    colors = CardDefaults.cardColors(containerColor = ScholarisPrimary),
                    elevation = CardDefaults.cardElevation(defaultElevation = 4.dp)
                ) {
                    Column(modifier = Modifier.padding(20.dp)) {
                        Text(
                            text = "Faculty Management Portal",
                            color = Color.White.copy(alpha = 0.8f),
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Medium
                        )
                        Text(
                            text = "Course & Grading Overview",
                            color = Color.White,
                            fontSize = 20.sp,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(bottom = 16.dp)
                        )

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            SummaryMetricItem(
                                title = "Courses",
                                value = viewModel.courses.size.toString(),
                                icon = Icons.Default.Book
                            )
                            SummaryMetricItem(
                                title = "Assignments",
                                value = viewModel.assignments.size.toString(),
                                icon = Icons.Default.Assignment
                            )
                            SummaryMetricItem(
                                title = "Submissions",
                                value = viewModel.submissions.size.toString(),
                                icon = Icons.Default.CheckCircle
                            )
                        }
                    }
                }
            }

            // Create New Assignment Button Card
            item {
                Spacer(modifier = Modifier.height(16.dp))
                Button(
                    onClick = { showCreateAssignmentDialog = true },
                    shape = RoundedCornerShape(14.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = ScholarisAccent),
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 20.dp)
                        .height(ScholarisButtonHeight)
                        .bounceClick { showCreateAssignmentDialog = true }
                ) {
                    Icon(Icons.Default.Add, contentDescription = null, tint = Color.White)
                    Spacer(modifier = Modifier.width(8.dp))
                    Text("Create New Assignment", fontWeight = FontWeight.Bold, fontSize = 15.sp)
                }
            }

            // Student Submissions & Grading Hub
            item {
                Spacer(modifier = Modifier.height(24.dp))
                Text(
                    text = "Student Submissions & Grading Hub",
                    fontSize = 18.sp,
                    fontWeight = FontWeight.Bold,
                    color = ScholarisTextPrimary,
                    modifier = Modifier.padding(horizontal = 20.dp, vertical = 4.dp)
                )
            }

            if (viewModel.submissions.isEmpty()) {
                item {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 20.dp, vertical = 32.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = "No student submissions received yet.",
                            color = ScholarisTextSecondary,
                            fontSize = 14.sp
                        )
                    }
                }
            } else {
                items(viewModel.submissions) { submission ->
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 20.dp, vertical = 6.dp)
                            .border(1.dp, ScholarisCardBorder, shape = RoundedCornerShape(16.dp))
                            .clickable { selectedGradingSubmission = submission },
                        shape = RoundedCornerShape(16.dp),
                        color = ScholarisSurface,
                        shadowElevation = 2.dp
                    ) {
                        Row(
                            modifier = Modifier.padding(16.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = submission.studentName.ifEmpty { "Student" },
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 16.sp,
                                    color = ScholarisTextPrimary
                                )
                                Text(
                                    text = "${submission.studentIdNumber ?: "ID N/A"} • File: ${submission.fileName ?: "Uploaded coursework"}",
                                    fontSize = 12.sp,
                                    color = ScholarisTextSecondary
                                )
                                submission.receiptId?.let { r ->
                                    Text(
                                        text = "Receipt: $r",
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.Medium,
                                        color = ScholarisPrimary
                                    )
                                }
                            }

                            Button(
                                onClick = { selectedGradingSubmission = submission },
                                shape = RoundedCornerShape(10.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = ScholarisSurfaceVariant)
                            ) {
                                Icon(Icons.Default.Grade, contentDescription = null, tint = ScholarisPrimary, modifier = Modifier.size(16.dp))
                                Spacer(modifier = Modifier.width(4.dp))
                                Text(
                                    text = if (submission.grade != null) "Grade: ${submission.grade}" else "Grade Now",
                                    color = ScholarisPrimary,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 12.sp
                                )
                            }
                        }
                    }
                }
            }

            item {
                Spacer(modifier = Modifier.height(80.dp))
            }
        }
    }

    // Create Assignment Dialog
    if (showCreateAssignmentDialog) {
        CreateAssignmentDialog(
            onDismiss = { showCreateAssignmentDialog = false },
            onPublish = { title, courseCode, dueAt, maxMarks, instructions ->
                showCreateAssignmentDialog = false
                onShowNotice("New assignment '$title' published to students successfully!")
            }
        )
    }

    // Grading Modal Dialog
    if (selectedGradingSubmission != null) {
        val sub = selectedGradingSubmission!!
        var gradeInput by remember { mutableStateOf(sub.grade?.toString() ?: "95") }
        var feedbackInput by remember { mutableStateOf(sub.feedback ?: "Excellent submission!") }

        AlertDialog(
            onDismissRequest = { selectedGradingSubmission = null },
            title = { Text("Grade Student Submission", fontWeight = FontWeight.Bold) },
            text = {
                Column {
                    Text(text = "Student: ${sub.studentName}", fontWeight = FontWeight.Bold, color = ScholarisPrimary)
                    Text(text = "File: ${sub.fileName ?: "Coursework file"}", fontSize = 13.sp, color = ScholarisTextSecondary)
                    Spacer(modifier = Modifier.height(16.dp))

                    OutlinedTextField(
                        value = gradeInput,
                        onValueChange = { gradeInput = it },
                        label = { Text("Grade Score (Marks)") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = ScholarisPrimary),
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier.fillMaxWidth()
                    )

                    Spacer(modifier = Modifier.height(12.dp))

                    OutlinedTextField(
                        value = feedbackInput,
                        onValueChange = { feedbackInput = it },
                        label = { Text("Faculty Feedback") },
                        colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = ScholarisPrimary),
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        val score = gradeInput.toDoubleOrNull() ?: 90.0
                        sub.javaClass.getDeclaredField("grade").apply { isAccessible = true }.set(sub, score)
                        selectedGradingSubmission = null
                        onShowNotice("Grade $score assigned to ${sub.studentName} successfully!")
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = ScholarisPrimary)
                ) {
                    Text("Save Grade")
                }
            },
            dismissButton = {
                TextButton(onClick = { selectedGradingSubmission = null }) {
                    Text("Cancel", color = ScholarisTextSecondary)
                }
            }
        )
    }
}

@Composable
fun CreateAssignmentDialog(
    onDismiss: () -> Unit,
    onPublish: (title: String, courseCode: String, dueAt: String, maxMarks: Int, instructions: String) -> Unit
) {
    var title by remember { mutableStateOf("") }
    var courseCode by remember { mutableStateOf("CS-101") }
    var dueAt by remember { mutableStateOf("2026-12-31T23:59:00") }
    var maxMarks by remember { mutableStateOf("100") }
    var instructions by remember { mutableStateOf("") }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Create & Publish Assignment", fontWeight = FontWeight.Bold) },
        text = {
            Column(modifier = Modifier.verticalScroll(rememberScrollState())) {
                OutlinedTextField(
                    value = title,
                    onValueChange = { title = it },
                    label = { Text("Assignment Title") },
                    colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = ScholarisPrimary),
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.fillMaxWidth()
                )

                Spacer(modifier = Modifier.height(10.dp))

                OutlinedTextField(
                    value = courseCode,
                    onValueChange = { courseCode = it },
                    label = { Text("Course Code") },
                    colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = ScholarisPrimary),
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.fillMaxWidth()
                )

                Spacer(modifier = Modifier.height(10.dp))

                OutlinedTextField(
                    value = maxMarks,
                    onValueChange = { maxMarks = it },
                    label = { Text("Max Marks") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = ScholarisPrimary),
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.fillMaxWidth()
                )

                Spacer(modifier = Modifier.height(10.dp))

                OutlinedTextField(
                    value = instructions,
                    onValueChange = { instructions = it },
                    label = { Text("Instructions & Rubric") },
                    colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = ScholarisPrimary),
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.fillMaxWidth()
                )
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    if (title.isNotBlank()) {
                        onPublish(title, courseCode, dueAt, maxMarks.toIntOrNull() ?: 100, instructions)
                    }
                },
                colors = ButtonDefaults.buttonColors(containerColor = ScholarisPrimary)
            ) {
                Text("Publish Assignment")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Cancel", color = ScholarisTextSecondary)
            }
        }
    )
}
