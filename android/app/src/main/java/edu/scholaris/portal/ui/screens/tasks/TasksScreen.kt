package edu.scholaris.portal.ui.screens.tasks

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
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
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import edu.scholaris.portal.data.api.AssignmentDto
import edu.scholaris.portal.ui.components.SkeletonDashboardList
import edu.scholaris.portal.ui.components.SwipeableAssignmentCard
import edu.scholaris.portal.ui.screens.dashboard.DashboardViewModel
import edu.scholaris.portal.ui.theme.ScholarisBackground
import edu.scholaris.portal.ui.theme.ScholarisBorder
import edu.scholaris.portal.ui.theme.ScholarisCardBorder
import edu.scholaris.portal.ui.theme.ScholarisPrimary
import edu.scholaris.portal.ui.theme.ScholarisSurface
import edu.scholaris.portal.ui.theme.ScholarisTextPrimary
import edu.scholaris.portal.ui.theme.ScholarisTextSecondary

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TasksScreen(
    viewModel: DashboardViewModel,
    onAssignmentClick: (AssignmentDto) -> Unit,
    onSwipeReminderNotice: () -> Unit
) {
    var searchQuery by remember { mutableStateOf("") }
    val submissionsMap = viewModel.submissions.associateBy { it.assignmentId }

    val filteredList = viewModel.filteredAssignments.filter { assignment ->
        searchQuery.isBlank() ||
                assignment.title.contains(searchQuery, ignoreCase = true) ||
                assignment.courseCode.contains(searchQuery, ignoreCase = true) ||
                assignment.courseName.contains(searchQuery, ignoreCase = true)
    }

    PullToRefreshBox(
        isRefreshing = viewModel.isRefreshing,
        onRefresh = { viewModel.refresh() },
        modifier = Modifier
            .fillMaxSize()
            .background(ScholarisBackground)
    ) {
        Column(
            modifier = Modifier.fillMaxSize()
        ) {
            Text(
                text = "Tasks & Coursework",
                fontSize = 24.sp,
                fontWeight = FontWeight.Bold,
                color = ScholarisTextPrimary,
                modifier = Modifier.padding(horizontal = 20.dp, vertical = 16.dp)
            )

            // Search Bar
            OutlinedTextField(
                value = searchQuery,
                onValueChange = { searchQuery = it },
                placeholder = { Text("Search assignments or courses...") },
                leadingIcon = { Icon(Icons.Default.Search, contentDescription = null, tint = ScholarisPrimary) },
                singleLine = true,
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = ScholarisPrimary,
                    unfocusedBorderColor = ScholarisBorder
                ),
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 20.dp)
            )

            // Filter Chips Bar
            LazyRow(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 20.dp, vertical = 12.dp),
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

            // Tasks List
            if (viewModel.isLoading) {
                SkeletonDashboardList()
            } else if (filteredList.isEmpty()) {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(32.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = "No coursework matching search criteria.",
                        color = ScholarisTextSecondary,
                        fontSize = 14.sp
                    )
                }
            } else {
                LazyColumn(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(horizontal = 20.dp)
                ) {
                    items(filteredList) { assignment ->
                        SwipeableAssignmentCard(
                            assignment = assignment,
                            submission = submissionsMap[assignment.id],
                            onCardClick = { onAssignmentClick(assignment) },
                            onSwipeReminder = onSwipeReminderNotice
                        )
                    }
                }
            }
        }
    }
}
