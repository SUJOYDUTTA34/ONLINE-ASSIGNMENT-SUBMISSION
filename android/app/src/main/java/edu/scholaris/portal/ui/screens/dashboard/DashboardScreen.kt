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
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.HourglassTop
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import edu.scholaris.portal.data.api.AssignmentDto
import edu.scholaris.portal.ui.components.CourseCarousel
import edu.scholaris.portal.ui.components.SkeletonDashboardList
import edu.scholaris.portal.ui.components.SwipeableAssignmentCard
import edu.scholaris.portal.ui.theme.ScholarisAccent
import edu.scholaris.portal.ui.theme.ScholarisBackground
import edu.scholaris.portal.ui.theme.ScholarisCardBorder
import edu.scholaris.portal.ui.theme.ScholarisPrimary
import edu.scholaris.portal.ui.theme.ScholarisSurface
import edu.scholaris.portal.ui.theme.ScholarisTextPrimary
import edu.scholaris.portal.ui.theme.ScholarisTextSecondary
import edu.scholaris.portal.ui.update.AppUpdateViewModel
import edu.scholaris.portal.ui.update.UpdateBanner

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DashboardScreen(
    updates: AppUpdateViewModel,
    viewModel: DashboardViewModel,
    onAssignmentClick: (AssignmentDto) -> Unit,
    onSwipeReminderNotice: () -> Unit
) {
    val user = viewModel.currentUser
    val submissionsMap = viewModel.submissions.associateBy { it.assignmentId }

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
            // Header Section: User Greeting & Avatar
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
                            text = "Hello, ${user?.name ?: "Student"}",
                            fontSize = 24.sp,
                            fontWeight = FontWeight.Bold,
                            color = ScholarisTextPrimary
                        )
                        Text(
                            text = "${user?.role?.replaceFirstChar { it.uppercase() } ?: "Student"} • ${user?.departmentName ?: "Computer Science"}",
                            fontSize = 13.sp,
                            color = ScholarisTextSecondary
                        )
                    }

                    // Profile Avatar Icon
                    Box(
                        modifier = Modifier
                            .size(48.dp)
                            .background(ScholarisPrimary, shape = CircleShape),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = user?.name?.take(1)?.uppercase() ?: "S",
                            color = Color.White,
                            fontSize = 20.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            }

            item { UpdateBanner(updates) }

            // Violet Weekly Summary Card
            item {
                Card(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 20.dp, vertical = 8.dp),
                    shape = RoundedCornerShape(20.dp),
                    colors = CardDefaults.cardColors(containerColor = ScholarisPrimary),
                    elevation = CardDefaults.cardElevation(defaultElevation = 4.dp)
                ) {
                    Column(
                        modifier = Modifier.padding(20.dp)
                    ) {
                        Text(
                            text = "Weekly Overview",
                            color = Color.White.copy(alpha = 0.8f),
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Medium
                        )
                        Text(
                            text = "Assignment Progress",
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
                                title = "Completed",
                                value = viewModel.completedCount.toString(),
                                icon = Icons.Default.CheckCircle
                            )
                            SummaryMetricItem(
                                title = "Pending",
                                value = viewModel.pendingCount.toString(),
                                icon = Icons.Default.HourglassTop
                            )
                            SummaryMetricItem(
                                title = "Overdue",
                                value = viewModel.overdueCount.toString(),
                                icon = Icons.Default.Warning
                            )
                        }
                    }
                }
            }

            // Horizontally Snapping Course Carousel Section
            item {
                Spacer(modifier = Modifier.height(16.dp))
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 20.dp, vertical = 8.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "Enrolled Courses",
                        fontSize = 18.sp,
                        fontWeight = FontWeight.Bold,
                        color = ScholarisTextPrimary
                    )
                    Text(
                        text = "${viewModel.courses.size} active",
                        fontSize = 13.sp,
                        color = ScholarisAccent,
                        fontWeight = FontWeight.SemiBold
                    )
                }

                if (viewModel.isLoading) {
                    SkeletonDashboardList()
                } else {
                    CourseCarousel(courses = viewModel.courses)
                }
            }

            // Assignment Section & Filter Chips Bar
            item {
                Spacer(modifier = Modifier.height(20.dp))
                Text(
                    text = "Coursework Assignments",
                    fontSize = 18.sp,
                    fontWeight = FontWeight.Bold,
                    color = ScholarisTextPrimary,
                    modifier = Modifier.padding(horizontal = 20.dp, vertical = 4.dp)
                )

                // Assignment Filter Chips
                LazyRow(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 20.dp, vertical = 8.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    val filters = listOf("All", "Pending", "Submitted", "Overdue")
                    items(filters) { filter ->
                        val isSelected = viewModel.selectedFilter == filter
                        Box(
                            modifier = Modifier
                                .background(
                                    color = if (isSelected) ScholarisPrimary else ScholarisSurface,
                                    shape = RoundedCornerShape(20.dp)
                                )
                                .border(
                                    width = 1.dp,
                                    color = if (isSelected) ScholarisPrimary else ScholarisCardBorder,
                                    shape = RoundedCornerShape(20.dp)
                                )
                                .clickable { viewModel.selectedFilter = filter }
                                .padding(horizontal = 16.dp, vertical = 8.dp)
                        ) {
                            Text(
                                text = filter,
                                color = if (isSelected) Color.White else ScholarisTextSecondary,
                                fontSize = 13.sp,
                                fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium
                            )
                        }
                    }
                }
            }

            // Assignments List
            if (viewModel.isLoading) {
                item { SkeletonDashboardList() }
            } else if (viewModel.filteredAssignments.isEmpty()) {
                item {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 20.dp, vertical = 32.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = "No assignments in this filter.",
                            color = ScholarisTextSecondary,
                            fontSize = 14.sp
                        )
                    }
                }
            } else {
                items(viewModel.filteredAssignments) { assignment ->
                    Box(modifier = Modifier.padding(horizontal = 20.dp)) {
                        SwipeableAssignmentCard(
                            assignment = assignment,
                            submission = submissionsMap[assignment.id],
                            onCardClick = { onAssignmentClick(assignment) },
                            onSwipeReminder = onSwipeReminderNotice
                        )
                    }
                }
            }

            item {
                Spacer(modifier = Modifier.height(80.dp))
            }
        }
    }
}

@Composable
fun SummaryMetricItem(
    title: String,
    value: String,
    icon: androidx.compose.ui.graphics.vector.ImageVector
) {
    Row(
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(
            modifier = Modifier
                .size(36.dp)
                .background(Color.White.copy(alpha = 0.2f), shape = RoundedCornerShape(10.dp)),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                icon,
                contentDescription = null,
                tint = Color.White,
                modifier = Modifier.size(20.dp)
            )
        }
        Spacer(modifier = Modifier.width(8.dp))
        Column {
            Text(
                text = value,
                color = Color.White,
                fontSize = 18.sp,
                fontWeight = FontWeight.Bold
            )
            Text(
                text = title,
                color = Color.White.copy(alpha = 0.8f),
                fontSize = 11.sp
            )
        }
    }
}
