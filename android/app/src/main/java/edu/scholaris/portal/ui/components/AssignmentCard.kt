package edu.scholaris.portal.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.PendingActions
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.WarningAmber
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SwipeToDismissBox
import androidx.compose.material3.SwipeToDismissBoxValue
import androidx.compose.material3.Text
import androidx.compose.material3.rememberSwipeToDismissBoxState
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import edu.scholaris.portal.data.api.AssignmentDto
import edu.scholaris.portal.data.api.SubmissionDto
import edu.scholaris.portal.ui.theme.ScholarisAccent
import edu.scholaris.portal.ui.theme.ScholarisCardBorder
import edu.scholaris.portal.ui.theme.ScholarisOverdueBadge
import edu.scholaris.portal.ui.theme.ScholarisOverdueText
import edu.scholaris.portal.ui.theme.ScholarisPendingBadge
import edu.scholaris.portal.ui.theme.ScholarisPendingText
import edu.scholaris.portal.ui.theme.ScholarisPrimary
import edu.scholaris.portal.ui.theme.ScholarisSpace16
import edu.scholaris.portal.ui.theme.ScholarisSpace8
import edu.scholaris.portal.ui.theme.ScholarisSuccess
import edu.scholaris.portal.ui.theme.ScholarisSuccessDark
import edu.scholaris.portal.ui.theme.ScholarisSurface
import edu.scholaris.portal.ui.theme.ScholarisSurfaceVariant
import edu.scholaris.portal.ui.theme.ScholarisTextPrimary
import edu.scholaris.portal.ui.theme.ScholarisTextSecondary
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SwipeableAssignmentCard(
    assignment: AssignmentDto,
    submission: SubmissionDto?,
    onCardClick: () -> Unit,
    onSwipeReminder: () -> Unit
) {
    val dismissState = rememberSwipeToDismissBoxState(
        confirmValueChange = { value ->
            if (value == SwipeToDismissBoxValue.EndToStart || value == SwipeToDismissBoxValue.StartToEnd) {
                onSwipeReminder()
                false
            } else {
                false
            }
        }
    )

    SwipeToDismissBox(
        state = dismissState,
        backgroundContent = {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(140.dp)
                    .padding(vertical = 6.dp)
                    .background(ScholarisAccent.copy(alpha = 0.2f), shape = RoundedCornerShape(20.dp))
                    .padding(horizontal = 24.dp),
                contentAlignment = Alignment.CenterEnd
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(
                        Icons.Default.Notifications,
                        contentDescription = "Set Reminder",
                        tint = ScholarisPrimary
                    )
                    Spacer(modifier = Modifier.width(6.dp))
                    Text(
                        text = "Set Reminder",
                        color = ScholarisPrimary,
                        fontWeight = FontWeight.Bold,
                        fontSize = 13.sp
                    )
                }
            }
        },
        content = {
            AssignmentCardContent(
                assignment = assignment,
                submission = submission,
                onClick = onCardClick
            )
        }
    )
}

@Composable
fun AssignmentCardContent(
    assignment: AssignmentDto,
    submission: SubmissionDto?,
    onClick: () -> Unit
) {
    val isSubmitted = submission != null
    val isOverdue = !isSubmitted && isAssignmentOverdue(assignment.dueAt)

    val badgeBg = when {
        isSubmitted -> ScholarisSuccess
        isOverdue -> ScholarisOverdueBadge
        else -> ScholarisPendingBadge
    }

    val badgeText = when {
        isSubmitted -> ScholarisSuccessDark
        isOverdue -> ScholarisOverdueText
        else -> ScholarisPendingText
    }

    val statusLabel = when {
        isSubmitted -> "Submitted"
        isOverdue -> "Overdue"
        else -> "Pending"
    }

    Card(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 8.dp)
            .border(1.dp, MaterialTheme.colorScheme.outlineVariant, shape = RoundedCornerShape(20.dp))
            .clickable { onClick() },
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
    ) {
        Column(
            modifier = Modifier.padding(ScholarisSpace16)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier.fillMaxWidth()
            ) {
                // Course Code Badge
                Box(
                    modifier = Modifier
                        .background(MaterialTheme.colorScheme.surfaceVariant, shape = RoundedCornerShape(ScholarisSpace8))
                        .padding(horizontal = 10.dp, vertical = 4.dp)
                ) {
                    Text(
                        text = assignment.courseCode.ifEmpty { "COURSE" },
                        color = MaterialTheme.colorScheme.primary,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold
                    )
                }

                // Status Badge (02: Never rely on color alone; always pair Icon + Text)
                val statusIcon = when {
                    isSubmitted -> Icons.Default.CheckCircle
                    isOverdue -> Icons.Default.WarningAmber
                    else -> Icons.Default.PendingActions
                }
                Box(
                    modifier = Modifier
                        .background(badgeBg, shape = RoundedCornerShape(12.dp))
                        .padding(horizontal = 12.dp, vertical = 4.dp)
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(
                            statusIcon,
                            contentDescription = null,
                            tint = badgeText,
                            modifier = Modifier.size(14.dp)
                        )
                        Spacer(modifier = Modifier.width(4.dp))
                        Text(
                            text = statusLabel,
                            color = badgeText,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            }

            Spacer(modifier = Modifier.height(ScholarisSpace8))

            // Assignment Title
            Text(
                text = assignment.title,
                fontSize = 17.sp,
                fontWeight = FontWeight.Bold,
                color = MaterialTheme.colorScheme.onSurface,
                maxLines = 2
            )

            if (assignment.description.isNotBlank()) {
                Spacer(modifier = Modifier.height(4.dp))
                Text(
                    text = assignment.description,
                    fontSize = 13.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 2
                )
            }

            Spacer(modifier = Modifier.height(12.dp))

            // Footer Details (Deadline & Max Marks)
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(
                        Icons.Default.Schedule,
                        contentDescription = null,
                        tint = ScholarisTextSecondary,
                        modifier = Modifier.size(16.dp)
                    )
                    Spacer(modifier = Modifier.width(4.dp))
                    Text(
                        text = "Due: ${formatDateLabel(assignment.dueAt)}",
                        fontSize = 12.sp,
                        color = ScholarisTextSecondary,
                        fontWeight = FontWeight.Medium
                    )
                }

                Text(
                    text = "${assignment.maxMarks} Marks",
                    fontSize = 12.sp,
                    color = ScholarisAccent,
                    fontWeight = FontWeight.Bold
                )
            }
        }
    }
}

private fun isAssignmentOverdue(dueAt: String): Boolean {
    if (dueAt.isBlank()) return false
    return try {
        val sdf = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US)
        val dueDate = sdf.parse(dueAt) ?: return false
        dueDate.before(Date())
    } catch (e: Exception) {
        false
    }
}

private fun formatDateLabel(dateStr: String): String {
    if (dateStr.isBlank()) return "No deadline"
    return try {
        val inputFormat = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US)
        val outputFormat = SimpleDateFormat("MMM dd, yyyy • hh:mm a", Locale.US)
        val date = inputFormat.parse(dateStr) ?: return dateStr
        outputFormat.format(date)
    } catch (e: Exception) {
        dateStr.take(10)
    }
}
