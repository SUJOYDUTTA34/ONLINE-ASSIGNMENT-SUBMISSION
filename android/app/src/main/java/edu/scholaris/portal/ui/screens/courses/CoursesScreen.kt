package edu.scholaris.portal.ui.screens.courses

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.BorderStroke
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
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.sizeIn
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Book
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.ExpandLess
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.UploadFile
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import edu.scholaris.portal.data.api.CourseDto
import edu.scholaris.portal.ui.animation.ScholarisAnimatedOutlinedButton
import edu.scholaris.portal.ui.animation.ScholarisCtaButton
import edu.scholaris.portal.ui.animation.ScholarisShinyButton
import edu.scholaris.portal.ui.animation.StaggeredEntrance
import edu.scholaris.portal.ui.animation.bounceClick
import edu.scholaris.portal.ui.screens.auth.authFieldColors
import edu.scholaris.portal.ui.screens.dashboard.DashboardViewModel
import edu.scholaris.portal.ui.theme.ScholarisMinTouchTarget
import edu.scholaris.portal.ui.theme.ScholarisPrimary
import edu.scholaris.portal.ui.theme.ScholarisSpace16
import edu.scholaris.portal.ui.theme.ScholarisSpace24
import edu.scholaris.portal.ui.theme.ScholarisSpace8
import edu.scholaris.portal.ui.theme.scholarisSuccessBadgeColors

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun CoursesScreen(
    viewModel: DashboardViewModel,
    onOpenCourseTasks: (CourseDto) -> Unit
) {
    val context = LocalContext.current
    val user = viewModel.currentUser
    val isStudent = user?.role == "student"
    val canManageCourses = user?.role == "faculty" || user?.role == "admin"

    var searchQuery by remember { mutableStateOf("") }
    var filterTab by remember { mutableStateOf(if (isStudent) "enrolled" else "all") }
    var expandedCourseId by remember { mutableStateOf<String?>(null) }
    var showCreateCourseSheet by remember { mutableStateOf(false) }
    var uploadTargetCourse by remember { mutableStateOf<CourseDto?>(null) }

    val docPickerLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri ->
        val target = uploadTargetCourse
        if (uri != null && target != null) {
            viewModel.uploadCourseDocument(context, target, uri)
        }
        uploadTargetCourse = null
    }

    val filteredCourses = remember(viewModel.courses, filterTab, searchQuery, user) {
        viewModel.courses.filter { c ->
            val enrolled = user != null && (c.enrolledStudentIds.contains(user.id) || user.enrolledCourseIds.contains(c.id))
            val teaching = user != null && (c.facultyId == user.id || c.facultyIds.contains(user.id))
            val matchesScope = when (filterTab) {
                "enrolled" -> enrolled
                "teaching" -> teaching
                else -> true
            }
            val q = searchQuery.trim()
            val matchesQuery = q.isEmpty() ||
                c.courseCode.contains(q, ignoreCase = true) ||
                c.courseName.contains(q, ignoreCase = true) ||
                c.description.contains(q, ignoreCase = true)
            matchesScope && matchesQuery
        }
    }

    if (showCreateCourseSheet) {
        CreateCourseModalSheet(
            viewModel = viewModel,
            onDismiss = { showCreateCourseSheet = false }
        )
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = if (isStudent) "Courses & Catalog" else "Academic Courses",
                        fontSize = 22.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = MaterialTheme.colorScheme.onBackground
                    )
                    Text(
                        text = "${viewModel.courses.size} courses • Syllabi & documents",
                        fontSize = 12.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                if (canManageCourses) {
                    ScholarisAnimatedOutlinedButton(
                        text = "New Course",
                        onClick = { showCreateCourseSheet = true },
                        leadingIcon = { Icon(Icons.Default.Add, contentDescription = null, modifier = Modifier.size(16.dp), tint = MaterialTheme.colorScheme.primary) }
                    )
                }
            }
        }

        item {
            OutlinedTextField(
                value = searchQuery,
                onValueChange = { searchQuery = it },
                placeholder = { Text("Search course code, title, topic...") },
                leadingIcon = { Icon(Icons.Default.Search, contentDescription = null, tint = MaterialTheme.colorScheme.primary) },
                singleLine = true,
                shape = RoundedCornerShape(14.dp),
                colors = authFieldColors(),
                modifier = Modifier.fillMaxWidth()
            )
        }

        item {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (isStudent) {
                    FilterChip(
                        selected = filterTab == "enrolled",
                        onClick = { filterTab = "enrolled" },
                        label = { Text("My Enrolled") },
                        colors = FilterChipDefaults.filterChipColors(selectedContainerColor = ScholarisPrimary, selectedLabelColor = Color.White)
                    )
                    FilterChip(
                        selected = filterTab == "all",
                        onClick = { filterTab = "all" },
                        label = { Text("Full Catalog & Electives") },
                        colors = FilterChipDefaults.filterChipColors(selectedContainerColor = ScholarisPrimary, selectedLabelColor = Color.White)
                    )
                } else {
                    FilterChip(
                        selected = filterTab == "all",
                        onClick = { filterTab = "all" },
                        label = { Text("All Courses") },
                        colors = FilterChipDefaults.filterChipColors(selectedContainerColor = ScholarisPrimary, selectedLabelColor = Color.White)
                    )
                    if (user?.role == "faculty") {
                        FilterChip(
                            selected = filterTab == "teaching",
                            onClick = { filterTab = "teaching" },
                            label = { Text("My Teaching Load") },
                            colors = FilterChipDefaults.filterChipColors(selectedContainerColor = ScholarisPrimary, selectedLabelColor = Color.White)
                        )
                    }
                }
            }
        }

        if (filteredCourses.isEmpty()) {
            item {
                Surface(
                    shape = RoundedCornerShape(18.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier.padding(24.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Icon(Icons.Default.Book, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(32.dp))
                        Spacer(modifier = Modifier.height(8.dp))
                        Text(
                            text = if (isStudent && filterTab == "enrolled") {
                                "No enrolled courses yet. Tap \"Full Catalog & Electives\" to enroll!"
                            } else {
                                "No courses matched your filter."
                            },
                            fontSize = 13.sp,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            textAlign = TextAlign.Center
                        )
                    }
                }
            }
        } else {
            itemsIndexed(filteredCourses, key = { _, c -> c.id }) { idx, course ->
                val isEnrolled = user != null && (course.enrolledStudentIds.contains(user.id) || user.enrolledCourseIds.contains(course.id))
                val isExpanded = expandedCourseId == course.id
                val taskCount = viewModel.assignments.count { it.courseId == course.id }
                val instructorLabel = course.facultyNames.takeIf { it.isNotEmpty() }?.joinToString(", ")
                    ?: course.facultyName?.takeIf { it.isNotBlank() }
                    ?: "Department Faculty"

                StaggeredEntrance(index = idx) {
                    Card(
                        modifier = Modifier
                            .fillMaxWidth()
                            .bounceClick { expandedCourseId = if (isExpanded) null else course.id },
                        shape = RoundedCornerShape(20.dp),
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                        border = BorderStroke(1.dp, if (isExpanded) MaterialTheme.colorScheme.primary.copy(alpha = 0.55f) else MaterialTheme.colorScheme.outlineVariant),
                        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
                    ) {
                        Column(modifier = Modifier.padding(16.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                    Surface(shape = RoundedCornerShape(8.dp), color = MaterialTheme.colorScheme.surfaceVariant) {
                                        Text(
                                            text = course.courseCode,
                                            fontFamily = FontFamily.Monospace,
                                            fontWeight = FontWeight.Bold,
                                            fontSize = 12.sp,
                                            color = MaterialTheme.colorScheme.primary,
                                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                                        )
                                    }
                                    Surface(shape = RoundedCornerShape(ScholarisSpace8), color = MaterialTheme.colorScheme.surfaceVariant) {
                                        Text(
                                            text = "${course.credits} Credits · Sem ${course.semester}",
                                            fontSize = 11.sp,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            modifier = Modifier.padding(horizontal = ScholarisSpace8, vertical = 4.dp)
                                        )
                                    }
                                }

                                IconButton(
                                    onClick = { expandedCourseId = if (isExpanded) null else course.id },
                                    modifier = Modifier.sizeIn(minWidth = ScholarisMinTouchTarget, minHeight = ScholarisMinTouchTarget)
                                ) {
                                    Icon(
                                        imageVector = if (isExpanded) Icons.Default.ExpandLess else Icons.Default.ExpandMore,
                                        contentDescription = "Expand",
                                        tint = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            }

                            Spacer(modifier = Modifier.height(6.dp))
                            Text(course.courseName, fontSize = 17.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurface)
                            Text(
                                text = course.departmentName ?: "Academic Department",
                                fontSize = 12.sp,
                                color = MaterialTheme.colorScheme.primary,
                                fontWeight = FontWeight.Medium
                            )
                            Spacer(modifier = Modifier.height(6.dp))
                            Text(course.description, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)

                            Spacer(modifier = Modifier.height(10.dp))
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                                    Icon(Icons.Default.Person, contentDescription = null, modifier = Modifier.size(14.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
                                    Spacer(modifier = Modifier.width(4.dp))
                                    Text(instructorLabel, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                                Text(
                                    text = "$taskCount tasks • ${course.documents.size} docs",
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = MaterialTheme.colorScheme.primary
                                )
                            }

                            AnimatedVisibility(visible = isExpanded) {
                                Column(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(top = 12.dp),
                                    verticalArrangement = Arrangement.spacedBy(10.dp)
                                ) {
                                    if (isStudent) {
                                        val (succBg, succFg) = scholarisSuccessBadgeColors()
                                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                            ScholarisAnimatedOutlinedButton(
                                                text = if (isEnrolled) "Enrolled ✓ (Drop)" else "Enroll Now",
                                                onClick = { viewModel.toggleEnrollCourse(course) },
                                                containerColor = if (isEnrolled) succBg else MaterialTheme.colorScheme.surface,
                                                contentColor = if (isEnrolled) succFg else MaterialTheme.colorScheme.primary,
                                                modifier = Modifier.weight(1f),
                                                leadingIcon = if (isEnrolled) {
                                                    { Icon(Icons.Default.CheckCircle, contentDescription = null, tint = succFg, modifier = Modifier.size(16.dp)) }
                                                } else null
                                            )
                                            ScholarisAnimatedOutlinedButton(
                                                text = "Open Tasks",
                                                onClick = { onOpenCourseTasks(course) },
                                                modifier = Modifier.weight(1f)
                                            )
                                        }
                                    } else {
                                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                            ScholarisAnimatedOutlinedButton(
                                                text = "Upload Material",
                                                onClick = {
                                                    uploadTargetCourse = course
                                                    docPickerLauncher.launch(arrayOf("*/*"))
                                                },
                                                modifier = Modifier.weight(1f),
                                                leadingIcon = { Icon(Icons.Default.UploadFile, contentDescription = null, modifier = Modifier.size(16.dp), tint = MaterialTheme.colorScheme.primary) }
                                            )
                                            ScholarisAnimatedOutlinedButton(
                                                text = "Tasks ($taskCount)",
                                                onClick = { onOpenCourseTasks(course) },
                                                modifier = Modifier.weight(1f)
                                            )
                                        }
                                    }

                                    Text("Course Materials & Notes", fontSize = 13.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurface)
                                    if (course.documents.isEmpty()) {
                                        Text("No lecture notes or files uploaded yet.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    } else {
                                        course.documents.forEach { doc ->
                                            Surface(
                                                shape = RoundedCornerShape(12.dp),
                                                color = MaterialTheme.colorScheme.surfaceVariant,
                                                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                                                modifier = Modifier.fillMaxWidth()
                                            ) {
                                                Row(
                                                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                                                    horizontalArrangement = Arrangement.SpaceBetween,
                                                    verticalAlignment = Alignment.CenterVertically
                                                ) {
                                                    Column(modifier = Modifier.weight(1f)) {
                                                        Text(doc.name.ifBlank { doc.fileName ?: "Material" }, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.onSurface)
                                                        Text("${doc.size.ifBlank { "File" }} • ${doc.uploadedByName ?: "Faculty"}", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                                    }
                                                    val dl = doc.url?.takeIf { it.isNotBlank() } ?: doc.fileKey
                                                    if (!dl.isNullOrBlank()) {
                                                        TextButton(onClick = {
                                                            viewModel.downloadAndOpenFile(context, dl, doc.fileName ?: doc.name)
                                                        }) {
                                                            Icon(Icons.Default.Download, contentDescription = null, modifier = Modifier.size(16.dp))
                                                            Spacer(modifier = Modifier.width(4.dp))
                                                            Text("Open", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                                                        }
                                                    }
                                                }
                                            }
                                        }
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

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun CreateCourseModalSheet(
    viewModel: DashboardViewModel,
    onDismiss: () -> Unit
) {
    var code by remember { mutableStateOf("") }
    var name by remember { mutableStateOf("") }
    var desc by remember { mutableStateOf("") }
    var credits by remember { mutableStateOf("3") }
    var semester by remember { mutableStateOf("1") }
    var deptExpanded by remember { mutableStateOf(false) }
    var selectedDept by remember {
        mutableStateOf(
            viewModel.departments.firstOrNull { it.id == viewModel.currentUser?.departmentId }
                ?: viewModel.departments.firstOrNull()
        )
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = MaterialTheme.colorScheme.surface,
        shape = RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .navigationBarsPadding()
                .imePadding()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = ScholarisSpace24, vertical = ScholarisSpace16),
            verticalArrangement = Arrangement.spacedBy(ScholarisSpace16)
        ) {
            Text("Create Course", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.ExtraBold, color = MaterialTheme.colorScheme.onSurface)

            OutlinedTextField(
                value = code,
                onValueChange = { code = it.uppercase() },
                label = { Text("Course Code * (e.g. CS-402)") },
                singleLine = true,
                colors = authFieldColors(),
                modifier = Modifier.fillMaxWidth()
            )
            OutlinedTextField(
                value = name,
                onValueChange = { name = it },
                label = { Text("Course Name *") },
                singleLine = true,
                colors = authFieldColors(),
                modifier = Modifier.fillMaxWidth()
            )

            ExposedDropdownMenuBox(expanded = deptExpanded, onExpandedChange = { deptExpanded = !deptExpanded }) {
                OutlinedTextField(
                    value = selectedDept?.name ?: "Computer Science Department",
                    onValueChange = {},
                    readOnly = true,
                    label = { Text("Department") },
                    trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = deptExpanded) },
                    colors = authFieldColors(),
                    modifier = Modifier
                        .menuAnchor()
                        .fillMaxWidth()
                )
                ExposedDropdownMenu(expanded = deptExpanded, onDismissRequest = { deptExpanded = false }) {
                    viewModel.departments.forEach { d ->
                        DropdownMenuItem(text = { Text("${d.name} (${d.code})") }, onClick = { selectedDept = d; deptExpanded = false })
                    }
                }
            }

            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(
                    value = credits,
                    onValueChange = { credits = it.filter { ch -> ch.isDigit() } },
                    label = { Text("Credits") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    singleLine = true,
                    colors = authFieldColors(),
                    modifier = Modifier.weight(1f)
                )
                OutlinedTextField(
                    value = semester,
                    onValueChange = { semester = it.filter { ch -> ch.isDigit() } },
                    label = { Text("Semester (1-8)") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    singleLine = true,
                    colors = authFieldColors(),
                    modifier = Modifier.weight(1f)
                )
            }

            OutlinedTextField(
                value = desc,
                onValueChange = { desc = it },
                label = { Text("Course Syllabus / Overview") },
                minLines = 3,
                colors = authFieldColors(),
                modifier = Modifier.fillMaxWidth()
            )

            ScholarisCtaButton(
                text = if (viewModel.isActionRunning) "Publishing Course..." else "Save & Publish Course",
                isLoading = viewModel.isActionRunning,
                enabled = !viewModel.isActionRunning && code.isNotBlank() && name.isNotBlank(),
                onClick = {
                    viewModel.saveCourse(
                        courseCode = code,
                        courseName = name,
                        departmentId = selectedDept?.id ?: "dept-1",
                        credits = credits.toIntOrNull()?.coerceIn(1, 10) ?: 3,
                        semester = semester.toIntOrNull()?.coerceIn(1, 8) ?: 1,
                        description = desc
                    ) { onDismiss() }
                }
            )
            Spacer(modifier = Modifier.height(16.dp))
        }
    }
}
