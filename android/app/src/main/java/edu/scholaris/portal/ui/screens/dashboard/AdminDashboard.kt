package edu.scholaris.portal.ui.screens.dashboard

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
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
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Block
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.VpnKey
import androidx.compose.material3.AlertDialog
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
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import edu.scholaris.portal.ui.animation.ScholarisAnimatedOutlinedButton
import edu.scholaris.portal.ui.animation.ScholarisCtaButton
import edu.scholaris.portal.ui.animation.ScholarisShinyButton
import edu.scholaris.portal.ui.animation.StaggeredEntrance
import edu.scholaris.portal.ui.animation.bounceClick
import edu.scholaris.portal.ui.components.Scholaris3DGlassHeroCard
import edu.scholaris.portal.ui.components.ScholarisAvatar
import edu.scholaris.portal.ui.components.ScholarisNightToDayBridge
import edu.scholaris.portal.ui.screens.auth.authFieldColors
import edu.scholaris.portal.ui.theme.ScholarisPrimary
import edu.scholaris.portal.ui.theme.ScholarisSpace16
import edu.scholaris.portal.ui.theme.ScholarisSpace24
import edu.scholaris.portal.ui.theme.ScholarisSpace8
import edu.scholaris.portal.ui.theme.scholarisPendingBadgeColors
import edu.scholaris.portal.ui.theme.scholarisSuccessBadgeColors

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun AdminDashboard(
    viewModel: DashboardViewModel,
    onNavigateToUsers: () -> Unit = {},
    onNavigateToDepts: () -> Unit = {},
    onNavigateToLogs: () -> Unit = {},
    onShowNotice: (String) -> Unit = {},
    initialSection: String = "overview"
) {
    val context = LocalContext.current
    val user = viewModel.currentUser
    var activeSection by remember(initialSection) { mutableStateOf(initialSection) } // overview | users | depts | invites | deletions | logs
    var userSearch by remember { mutableStateOf("") }
    var userRoleFilter by remember { mutableStateOf("all") }
    var logsSubTab by remember { mutableStateOf("audit") } // audit | visitors | sessions

    var showAddUserDialog by remember { mutableStateOf(false) }
    var showAddDeptDialog by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) {
        viewModel.refreshAdminExtras()
    }
    LaunchedEffect(initialSection) {
        activeSection = initialSection
    }

    val totalStudents = viewModel.users.count { it.role == "student" }
    val totalFaculty = viewModel.users.count { it.role == "faculty" }
    val pendingReviews = viewModel.submissions.count { it.grade == null && it.status != "graded" }
    val pendingDeletions = viewModel.deletionRequests.count { it.status == "pending" }

    if (showAddUserDialog) {
        AdminCreateUserDialog(viewModel = viewModel) { showAddUserDialog = false }
    }
    if (showAddDeptDialog) {
        AdminCreateDeptDialog(viewModel = viewModel) { showAddDeptDialog = false }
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
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    ScholarisAvatar(name = user?.name, avatarUrlOrBase64 = user?.avatarUrl, size = 48.dp)
                    Spacer(modifier = Modifier.width(ScholarisSpace16))
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            "Admin Console",
                            color = MaterialTheme.colorScheme.onBackground,
                            style = MaterialTheme.typography.headlineMedium,
                            fontWeight = FontWeight.ExtraBold
                        )
                        Text(
                            user?.email ?: "System Admin",
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            style = MaterialTheme.typography.bodyMedium
                        )
                    }
                }
            }
        }

        item {
            StaggeredEntrance(index = 1) {
                Column(verticalArrangement = Arrangement.spacedBy(ScholarisSpace16)) {
                    Scholaris3DGlassHeroCard(
                        title = "System Telemetry 3D",
                        subtitle = "Institutional Operations Ledger",
                        badgeText = if (pendingDeletions > 0) "$pendingDeletions Alerts" else "Live DB",
                        primaryMetricLabel = "Submissions",
                        primaryMetricValue = "${viewModel.submissions.size}",
                        secondaryMetricLabel = "Courses / Depts",
                        secondaryMetricValue = "${viewModel.courses.size} / ${viewModel.departments.size}",
                        footerLabel = "$totalStudents Students · $totalFaculty Faculty",
                        dayProgress = scrollDayProgress
                    )
                    ScholarisNightToDayBridge(
                        dayProgress = scrollDayProgress,
                        title = "Night Ops to Daytime Oversight",
                        subtitle = "Scroll console to reveal directory & logs"
                    )
                }
            }
        }

        item {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf(
                    "overview" to "Overview",
                    "users" to "Users (${viewModel.users.size})",
                    "depts" to "Depts (${viewModel.departments.size})",
                    "invites" to "Invites",
                    "deletions" to "Deletions ($pendingDeletions)",
                    "logs" to "Security Logs"
                ).forEach { (key, title) ->
                    FilterChip(
                        selected = activeSection == key,
                        onClick = { activeSection = key },
                        label = { Text(title, fontSize = 12.sp) },
                        colors = FilterChipDefaults.filterChipColors(selectedContainerColor = ScholarisPrimary, selectedLabelColor = Color.White)
                    )
                }
            }
        }

        when (activeSection) {
            "overview" -> {
                item {
                    Card(
                        shape = RoundedCornerShape(20.dp),
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            Text("System Health & Metrics", fontWeight = FontWeight.Bold, fontSize = 16.sp, color = MaterialTheme.colorScheme.onSurface)
                            Text("Assignments Published: ${viewModel.assignments.size}", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            Text("Pending Grading Reviews: $pendingReviews", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            Text("Pending Account Deletion Requests: $pendingDeletions", fontSize = 13.sp, color = if (pendingDeletions > 0) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant)
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                ScholarisAnimatedOutlinedButton(text = "+ New User", onClick = { showAddUserDialog = true }, modifier = Modifier.weight(1f))
                                ScholarisAnimatedOutlinedButton(text = "+ Department", onClick = { showAddDeptDialog = true }, modifier = Modifier.weight(1f))
                            }
                            ScholarisCtaButton(
                                text = "Generate Faculty Invite Code",
                                onClick = { activeSection = "invites" },
                                leadingIcon = { Icon(Icons.Default.VpnKey, contentDescription = null, tint = Color.White, modifier = Modifier.size(18.dp)) }
                            )
                        }
                    }
                }
            }

            "users" -> {
                item {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        OutlinedTextField(
                            value = userSearch,
                            onValueChange = { userSearch = it },
                            placeholder = { Text("Search name, email, ID...") },
                            leadingIcon = { Icon(Icons.Default.Search, contentDescription = null, tint = MaterialTheme.colorScheme.primary) },
                            singleLine = true,
                            colors = authFieldColors(),
                            modifier = Modifier.weight(1f)
                        )
                        ScholarisAnimatedOutlinedButton(text = "Add", onClick = { showAddUserDialog = true }, leadingIcon = { Icon(Icons.Default.Add, contentDescription = null, modifier = Modifier.size(16.dp), tint = MaterialTheme.colorScheme.primary) })
                    }
                }
                item {
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf("all" to "All", "student" to "Students", "faculty" to "Faculty", "admin" to "Admins").forEach { (r, label) ->
                            FilterChip(
                                selected = userRoleFilter == r,
                                onClick = { userRoleFilter = r },
                                label = { Text(label, fontSize = 12.sp) },
                                colors = FilterChipDefaults.filterChipColors(selectedContainerColor = ScholarisPrimary, selectedLabelColor = Color.White)
                            )
                        }
                    }
                }
                val filteredUsers = viewModel.users.filter { u ->
                    val roleOk = userRoleFilter == "all" || u.role == userRoleFilter
                    val q = userSearch.trim()
                    val qOk = q.isEmpty() || u.name.contains(q, true) || u.email.contains(q, true) || (u.studentIdNumber?.contains(q, true) == true)
                    roleOk && qOk
                }
                itemsIndexed(filteredUsers, key = { _, u -> u.id }) { idx, u ->
                    val (succBg, succFg) = scholarisSuccessBadgeColors()
                    StaggeredEntrance(index = idx) {
                        Card(
                            shape = RoundedCornerShape(16.dp),
                            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(
                                modifier = Modifier.padding(14.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                ScholarisAvatar(name = u.name, avatarUrlOrBase64 = u.avatarUrl, size = 40.dp)
                                Spacer(modifier = Modifier.width(12.dp))
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(u.name, fontWeight = FontWeight.Bold, fontSize = 14.sp, color = MaterialTheme.colorScheme.onSurface)
                                    Text(u.email, fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    Text("${u.role.uppercase()} • ${u.departmentName ?: u.departmentId ?: "General"}", fontSize = 11.sp, color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.SemiBold)
                                }
                                if (u.role != "admin") {
                                    ScholarisAnimatedOutlinedButton(
                                        text = if (u.status == "active") "Active" else "Inactive",
                                        containerColor = if (u.status == "active") succBg else MaterialTheme.colorScheme.errorContainer,
                                        contentColor = if (u.status == "active") succFg else MaterialTheme.colorScheme.onErrorContainer,
                                        onClick = { viewModel.adminToggleUserStatus(u) }
                                    )
                                }
                            }
                        }
                    }
                }
            }

            "depts" -> {
                item {
                    ScholarisShinyButton(
                        text = "Add New Department",
                        onClick = { showAddDeptDialog = true },
                        leadingIcon = { Icon(Icons.Default.Add, contentDescription = null, tint = Color.White, modifier = Modifier.size(18.dp)) }
                    )
                }
                itemsIndexed(viewModel.departments, key = { _, d -> d.id }) { idx, d ->
                    StaggeredEntrance(index = idx) {
                        Card(
                            shape = RoundedCornerShape(16.dp),
                            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(modifier = Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text("${d.code} • ${d.name}", fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurface)
                                    Text("Head: ${d.head ?: "Unassigned"}", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                                IconButton(onClick = { viewModel.adminDeleteDepartment(d.id) }) {
                                    Icon(Icons.Default.DeleteOutline, contentDescription = "Delete Department", tint = MaterialTheme.colorScheme.error)
                                }
                            }
                        }
                    }
                }
            }

            "invites" -> {
                item {
                    val quota = viewModel.inviteQuota
                    Card(
                        shape = RoundedCornerShape(18.dp),
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            Text("Faculty Invite Code Generator", fontWeight = FontWeight.ExtraBold, fontSize = 16.sp, color = MaterialTheme.colorScheme.onSurface)
                            if (quota != null) {
                                Text(
                                    text = "Daily Quota: ${quota.generatedToday} / ${quota.maxPerDay} generated today (${quota.remainingToday} remaining)",
                                    fontSize = 12.sp,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                                if (quota.locked && quota.remainingLockSeconds > 0) {
                                    Text(
                                        text = "Temporarily locked (${quota.remainingLockSeconds / 60} mins remaining)",
                                        fontSize = 12.sp,
                                        color = MaterialTheme.colorScheme.error,
                                        fontWeight = FontWeight.Bold
                                    )
                                }
                            }
                            ScholarisShinyButton(
                                text = if (viewModel.isActionRunning) "Generating..." else "Generate Invite Code",
                                isLoading = viewModel.isActionRunning,
                                enabled = quota?.locked != true,
                                onClick = { viewModel.generateFacultyInvite() }
                            )
                        }
                    }
                }

                itemsIndexed(viewModel.facultyInvites, key = { _, inv -> inv.id }) { idx, inv ->
                    StaggeredEntrance(index = idx) {
                        Card(
                            shape = RoundedCornerShape(16.dp),
                            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(modifier = Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(inv.code, fontFamily = FontFamily.Monospace, fontWeight = FontWeight.ExtraBold, fontSize = 14.sp, color = MaterialTheme.colorScheme.primary)
                                    Text(
                                        text = "Status: ${inv.status.uppercase()}" + (inv.usedByName?.let { " • Used by $it" } ?: ""),
                                        fontSize = 11.sp,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                                IconButton(onClick = {
                                    val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                                    cm.setPrimaryClip(ClipData.newPlainText("Invite Code", inv.code))
                                    onShowNotice("Copied ${inv.code}")
                                }) {
                                    Icon(Icons.Default.ContentCopy, contentDescription = "Copy", tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(18.dp))
                                }
                                if (inv.status == "active") {
                                    IconButton(onClick = { viewModel.revokeFacultyInvite(inv.id) }) {
                                        Icon(Icons.Default.Block, contentDescription = "Revoke", tint = MaterialTheme.colorScheme.error, modifier = Modifier.size(18.dp))
                                    }
                                } else {
                                    IconButton(onClick = { viewModel.deleteFacultyInvite(inv.id) }) {
                                        Icon(Icons.Default.DeleteOutline, contentDescription = "Delete", tint = MaterialTheme.colorScheme.error, modifier = Modifier.size(18.dp))
                                    }
                                }
                            }
                        }
                    }
                }
            }

            "deletions" -> {
                if (viewModel.deletionRequests.isEmpty() && viewModel.deletedAccounts.isEmpty()) {
                    item {
                        Surface(shape = RoundedCornerShape(16.dp), color = MaterialTheme.colorScheme.surfaceVariant, modifier = Modifier.fillMaxWidth()) {
                            Text("No deletion requests or archived deletions.", color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp, modifier = Modifier.padding(20.dp))
                        }
                    }
                } else {
                    itemsIndexed(viewModel.deletionRequests, key = { _, req -> req.id }) { idx, req ->
                        val (pendBg, pendFg) = scholarisPendingBadgeColors()
                        val (_, succFg) = scholarisSuccessBadgeColors()
                        StaggeredEntrance(index = idx) {
                            Card(
                                shape = RoundedCornerShape(16.dp),
                                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                        Text("${req.userName} (${req.userRole})", fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurface)
                                        Surface(shape = RoundedCornerShape(8.dp), color = pendBg) {
                                            Text(req.status.uppercase(), fontSize = 10.sp, fontWeight = FontWeight.Bold, color = pendFg, modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp))
                                        }
                                    }
                                    Text(req.userEmail, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    if (!req.reason.isNullOrBlank()) {
                                        Text("Reason: ${req.reason}", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurface)
                                    }
                                    if (req.status == "pending") {
                                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                            ScholarisAnimatedOutlinedButton(
                                                text = "Approve",
                                                contentColor = succFg,
                                                onClick = { viewModel.adminReviewDeletionRequest(req.id, "approved") },
                                                modifier = Modifier.weight(1f),
                                                leadingIcon = { Icon(Icons.Default.Check, contentDescription = null, modifier = Modifier.size(16.dp), tint = succFg) }
                                            )
                                            ScholarisAnimatedOutlinedButton(
                                                text = "Decline",
                                                contentColor = MaterialTheme.colorScheme.error,
                                                onClick = { viewModel.adminReviewDeletionRequest(req.id, "rejected") },
                                                modifier = Modifier.weight(1f),
                                                leadingIcon = { Icon(Icons.Default.Close, contentDescription = null, modifier = Modifier.size(16.dp), tint = MaterialTheme.colorScheme.error) }
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }

            else -> {
                item {
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf("audit" to "Audit (${viewModel.auditLogs.size})", "visitors" to "Visitors (${viewModel.visitorLogs.size})", "sessions" to "Sessions (${viewModel.loginSessions.size})").forEach { (k, label) ->
                            FilterChip(
                                selected = logsSubTab == k,
                                onClick = { logsSubTab = k },
                                label = { Text(label, fontSize = 12.sp) },
                                colors = FilterChipDefaults.filterChipColors(selectedContainerColor = ScholarisPrimary, selectedLabelColor = Color.White)
                            )
                        }
                    }
                }

                when (logsSubTab) {
                    "audit" -> {
                        itemsIndexed(viewModel.auditLogs.take(40)) { _, log ->
                            Surface(shape = RoundedCornerShape(12.dp), color = MaterialTheme.colorScheme.surface, border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant), modifier = Modifier.fillMaxWidth()) {
                                Column(modifier = Modifier.padding(12.dp)) {
                                    Text("${log.action} • ${log.userName}", fontWeight = FontWeight.Bold, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurface)
                                    Text(log.details, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    Text("${log.timestamp.take(19).replace("T", " ")} • IP ${log.ipAddress ?: "N/A"}", fontSize = 10.sp, color = MaterialTheme.colorScheme.primary)
                                }
                            }
                        }
                    }
                    "visitors" -> {
                        itemsIndexed(viewModel.visitorLogs.take(40)) { _, vis ->
                            Surface(shape = RoundedCornerShape(12.dp), color = MaterialTheme.colorScheme.surface, border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant), modifier = Modifier.fillMaxWidth()) {
                                Column(modifier = Modifier.padding(12.dp)) {
                                    Text("${vis.deviceType ?: "Device"} • ${vis.browser ?: "Client"} (${vis.os ?: ""})", fontWeight = FontWeight.Bold, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurface)
                                    Text("${vis.city ?: "Unknown"}, ${vis.country ?: ""} • IP ${vis.ipAddress ?: "hidden"}", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    Text(vis.visitedAt?.take(19)?.replace("T", " ").orEmpty(), fontSize = 10.sp, color = MaterialTheme.colorScheme.primary)
                                }
                            }
                        }
                    }
                    else -> {
                        itemsIndexed(viewModel.loginSessions.take(40)) { _, sess ->
                            Surface(shape = RoundedCornerShape(12.dp), color = MaterialTheme.colorScheme.surface, border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant), modifier = Modifier.fillMaxWidth()) {
                                Column(modifier = Modifier.padding(12.dp)) {
                                    Text("${sess.userName ?: sess.userEmail} (${sess.sessionStatus ?: "active"})", fontWeight = FontWeight.Bold, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurface)
                                    Text("${sess.deviceInfo ?: "Client"} • ${sess.location ?: "Unknown"}", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    Text("${sess.loginAt?.take(19)?.replace("T", " ").orEmpty()} • IP ${sess.ipAddress ?: ""}", fontSize = 10.sp, color = MaterialTheme.colorScheme.primary)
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
private fun AdminHeroPill(label: String, value: String, modifier: Modifier = Modifier) {
    Surface(modifier = modifier, shape = RoundedCornerShape(12.dp), color = Color.White.copy(alpha = 0.16f)) {
        Column(modifier = Modifier.padding(vertical = 8.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Text(value, color = Color.White, fontWeight = FontWeight.ExtraBold, fontSize = 16.sp, textAlign = TextAlign.Center)
            Text(label, color = Color.White.copy(alpha = 0.85f), fontSize = 10.sp, textAlign = TextAlign.Center)
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun AdminCreateUserDialog(viewModel: DashboardViewModel, onDismiss: () -> Unit) {
    var name by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var role by remember { mutableStateOf("student") }
    var selectedDept by remember { mutableStateOf(viewModel.departments.firstOrNull()) }
    var deptExpanded by remember { mutableStateOf(false) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Create Institutional Account", fontWeight = FontWeight.Bold) },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState())
                    .imePadding(),
                verticalArrangement = Arrangement.spacedBy(ScholarisSpace8)
            ) {
                OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Full Name") }, singleLine = true, colors = authFieldColors())
                OutlinedTextField(value = email, onValueChange = { email = it }, label = { Text("Email") }, singleLine = true, colors = authFieldColors())
                OutlinedTextField(
                    value = password,
                    onValueChange = { password = it },
                    label = { Text("Initial Password (min 8)") },
                    visualTransformation = PasswordVisualTransformation(),
                    singleLine = true,
                    colors = authFieldColors()
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("student", "faculty").forEach { r ->
                        FilterChip(selected = role == r, onClick = { role = r }, label = { Text(r.replaceFirstChar { it.uppercase() }) })
                    }
                }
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
                            DropdownMenuItem(text = { Text(d.name) }, onClick = { selectedDept = d; deptExpanded = false })
                        }
                    }
                }
            }
        },
        confirmButton = {
            ScholarisShinyButton(
                text = "Create Account",
                enabled = name.isNotBlank() && email.contains("@") && password.length >= 8,
                onClick = { viewModel.adminCreateUser(name, email, role, selectedDept?.id ?: "dept-1", password) { onDismiss() } }
            )
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
        containerColor = MaterialTheme.colorScheme.surface
    )
}

@Composable
private fun AdminCreateDeptDialog(viewModel: DashboardViewModel, onDismiss: () -> Unit) {
    var name by remember { mutableStateOf("") }
    var code by remember { mutableStateOf("") }
    var head by remember { mutableStateOf("") }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Add Academic Department", fontWeight = FontWeight.Bold) },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState())
                    .imePadding(),
                verticalArrangement = Arrangement.spacedBy(ScholarisSpace8)
            ) {
                OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Department Name *") }, singleLine = true, colors = authFieldColors())
                OutlinedTextField(value = code, onValueChange = { code = it.uppercase() }, label = { Text("Short Code * (e.g. AI)") }, singleLine = true, colors = authFieldColors())
                OutlinedTextField(value = head, onValueChange = { head = it }, label = { Text("Head of Department") }, singleLine = true, colors = authFieldColors())
            }
        },
        confirmButton = {
            ScholarisShinyButton(
                text = "Save Department",
                enabled = name.isNotBlank() && code.isNotBlank(),
                onClick = { viewModel.adminSaveDepartment(name, code, head) { onDismiss() } }
            )
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancel") } },
        containerColor = MaterialTheme.colorScheme.surface
    )
}
