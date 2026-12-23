package edu.scholaris.portal.ui.screens.dashboard

import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Book
import androidx.compose.material.icons.filled.Domain
import androidx.compose.material.icons.filled.Group
import androidx.compose.material.icons.filled.Key
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import edu.scholaris.portal.ui.animation.bounceClick
import edu.scholaris.portal.ui.theme.ScholarisAccent
import edu.scholaris.portal.ui.theme.ScholarisBackground
import edu.scholaris.portal.ui.theme.ScholarisCardBorder
import edu.scholaris.portal.ui.theme.ScholarisPrimary
import edu.scholaris.portal.ui.theme.ScholarisSuccess
import edu.scholaris.portal.ui.theme.ScholarisSuccessDark
import edu.scholaris.portal.ui.theme.ScholarisSurface
import edu.scholaris.portal.ui.theme.ScholarisSurfaceVariant
import edu.scholaris.portal.ui.theme.ScholarisTextPrimary
import edu.scholaris.portal.ui.theme.ScholarisTextSecondary
import kotlin.random.Random

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AdminDashboard(
    viewModel: DashboardViewModel,
    onShowNotice: (String) -> Unit
) {
    val user = viewModel.currentUser
    var generatedCodeDialog by remember { mutableStateOf<String?>(null) }
    val inviteCodesList = remember { mutableStateListOf("FAC-INV-8821", "FAC-INV-4920") }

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
            // Header: Admin Greeting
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
                            text = "Admin Console, ${user?.name ?: "System Admin"}",
                            fontSize = 24.sp,
                            fontWeight = FontWeight.Bold,
                            color = ScholarisTextPrimary
                        )
                        Text(
                            text = "Institutional System Administration",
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
                        Icon(Icons.Default.Shield, contentDescription = null, tint = Color.White)
                    }
                }
            }

            // System Metrics Overview Card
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
                            text = "Institutional Governance",
                            color = Color.White.copy(alpha = 0.8f),
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Medium
                        )
                        Text(
                            text = "System Infrastructure Overview",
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
                                title = "Departments",
                                value = "4",
                                icon = Icons.Default.Domain
                            )
                            SummaryMetricItem(
                                title = "Courses",
                                value = viewModel.courses.size.toString(),
                                icon = Icons.Default.Book
                            )
                            SummaryMetricItem(
                                title = "Submissions",
                                value = viewModel.submissions.size.toString(),
                                icon = Icons.Default.Group
                            )
                        }
                    }
                }
            }

            // Faculty Invite Code Generator Card
            item {
                Spacer(modifier = Modifier.height(16.dp))
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 20.dp),
                    shape = RoundedCornerShape(20.dp),
                    color = ScholarisSurface,
                    shadowElevation = 2.dp,
                    border = androidx.compose.foundation.BorderStroke(1.dp, ScholarisCardBorder)
                ) {
                    Column(modifier = Modifier.padding(20.dp)) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Icon(Icons.Default.Key, contentDescription = null, tint = ScholarisPrimary)
                                Spacer(modifier = Modifier.width(8.dp))
                                Text("Faculty Invite Panel", fontWeight = FontWeight.Bold, fontSize = 16.sp, color = ScholarisTextPrimary)
                            }

                            Button(
                                onClick = {
                                    val newCode = "FAC-INV-${Random.nextInt(1000, 9999)}"
                                    inviteCodesList.add(0, newCode)
                                    generatedCodeDialog = newCode
                                },
                                shape = RoundedCornerShape(10.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = ScholarisAccent),
                                modifier = Modifier.bounceClick {
                                    val newCode = "FAC-INV-${Random.nextInt(1000, 9999)}"
                                    inviteCodesList.add(0, newCode)
                                    generatedCodeDialog = newCode
                                }
                            ) {
                                Icon(Icons.Default.Add, contentDescription = null, tint = Color.White, modifier = Modifier.size(16.dp))
                                Spacer(modifier = Modifier.width(4.dp))
                                Text("Generate Code", fontSize = 12.sp)
                            }
                        }

                        Spacer(modifier = Modifier.height(12.dp))
                        Text(text = "Active Admin-Generated Invite Codes:", fontSize = 12.sp, color = ScholarisTextSecondary)
                        Spacer(modifier = Modifier.height(8.dp))

                        inviteCodesList.take(3).forEach { code ->
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(vertical = 4.dp)
                                    .background(ScholarisSurfaceVariant, shape = RoundedCornerShape(8.dp))
                                    .padding(horizontal = 12.dp, vertical = 8.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(text = code, fontWeight = FontWeight.Bold, color = ScholarisPrimary, fontSize = 13.sp)
                                Text(text = "ACTIVE", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = ScholarisSuccessDark)
                            }
                        }
                    }
                }
            }

            // User Directory Section
            item {
                Spacer(modifier = Modifier.height(24.dp))
                Text(
                    text = "System User Directory",
                    fontSize = 18.sp,
                    fontWeight = FontWeight.Bold,
                    color = ScholarisTextPrimary,
                    modifier = Modifier.padding(horizontal = 20.dp, vertical = 4.dp)
                )
            }

            items(viewModel.courses.flatMap { listOf("Student Alpha", "Prof. Beta", "Administrator") }.distinct()) { userName ->
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 20.dp, vertical = 4.dp)
                        .border(1.dp, ScholarisCardBorder, shape = RoundedCornerShape(14.dp)),
                    shape = RoundedCornerShape(14.dp),
                    color = ScholarisSurface
                ) {
                    Row(
                        modifier = Modifier.padding(14.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Box(
                            modifier = Modifier
                                .size(38.dp)
                                .background(ScholarisSurfaceVariant, shape = CircleShape),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(Icons.Default.Person, contentDescription = null, tint = ScholarisPrimary, modifier = Modifier.size(20.dp))
                        }
                        Spacer(modifier = Modifier.width(12.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text(text = userName, fontWeight = FontWeight.Bold, fontSize = 15.sp, color = ScholarisTextPrimary)
                            Text(text = "Computer Science Department", fontSize = 12.sp, color = ScholarisTextSecondary)
                        }
                        Box(
                            modifier = Modifier
                                .background(ScholarisSurfaceVariant, shape = RoundedCornerShape(8.dp))
                                .padding(horizontal = 8.dp, vertical = 4.dp)
                        ) {
                            Text(text = "Active", color = ScholarisSuccessDark, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }

            item {
                Spacer(modifier = Modifier.height(80.dp))
            }
        }
    }

    // Generated Code Dialog
    generatedCodeDialog?.let { code ->
        AlertDialog(
            onDismissRequest = { generatedCodeDialog = null },
            icon = { Icon(Icons.Default.Key, contentDescription = null, tint = ScholarisPrimary, modifier = Modifier.size(36.dp)) },
            title = { Text("Faculty Invite Code Generated", fontWeight = FontWeight.Bold) },
            text = {
                Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.fillMaxWidth()) {
                    Text("Give this code to a new Faculty member to complete registration:", fontSize = 13.sp, color = ScholarisTextSecondary)
                    Spacer(modifier = Modifier.height(16.dp))
                    Box(
                        modifier = Modifier
                            .background(ScholarisSuccess, shape = RoundedCornerShape(12.dp))
                            .padding(horizontal = 24.dp, vertical = 12.dp)
                    ) {
                        Text(text = code, fontSize = 22.sp, fontWeight = FontWeight.Bold, color = ScholarisSuccessDark)
                    }
                }
            },
            confirmButton = {
                Button(onClick = { generatedCodeDialog = null }, colors = ButtonDefaults.buttonColors(containerColor = ScholarisPrimary)) {
                    Text("Copy & Done")
                }
            }
        )
    }
}
