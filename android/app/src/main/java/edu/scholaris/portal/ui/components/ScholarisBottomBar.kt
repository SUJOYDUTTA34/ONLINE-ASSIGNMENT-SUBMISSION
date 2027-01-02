package edu.scholaris.portal.ui.components

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Assignment
import androidx.compose.material.icons.filled.AdminPanelSettings
import androidx.compose.material.icons.filled.Forum
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.LibraryBooks
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.RateReview
import androidx.compose.material3.Icon
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import edu.scholaris.portal.ui.animation.bounceClick
import edu.scholaris.portal.ui.theme.ScholarisBorder
import edu.scholaris.portal.ui.theme.ScholarisOrangeCta
import edu.scholaris.portal.ui.theme.ScholarisPrimary
import edu.scholaris.portal.ui.theme.ScholarisSpace8
import edu.scholaris.portal.ui.theme.ScholarisSurface
import edu.scholaris.portal.ui.theme.ScholarisSurfaceVariant
import edu.scholaris.portal.ui.theme.ScholarisTextSecondary

enum class BottomTab(val routeName: String) {
    HOME("Home"),
    COURSES("Courses"),
    TASKS("Tasks"),
    FEEDBACK("Feedback"),
    PROFILE("Profile");

    fun labelForRole(role: String?): String = when (this) {
        HOME -> "Home"
        COURSES -> if (role == "admin") "Catalog" else "Courses"
        TASKS -> when (role) {
            "faculty" -> "Grading"
            "admin" -> "Console"
            else -> "Tasks"
        }
        FEEDBACK -> "Feedback"
        PROFILE -> "Profile"
    }

    fun iconForRole(role: String?): ImageVector = when (this) {
        HOME -> Icons.Default.Home
        COURSES -> Icons.Default.LibraryBooks
        TASKS -> when (role) {
            "faculty" -> Icons.Default.RateReview
            "admin" -> Icons.Default.AdminPanelSettings
            else -> Icons.AutoMirrored.Filled.Assignment
        }
        FEEDBACK -> Icons.Default.Forum
        PROFILE -> Icons.Default.Person
    }
}

@Composable
fun ScholarisBottomBar(
    currentTab: BottomTab,
    role: String? = "student",
    onTabSelected: (BottomTab) -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        modifier = modifier
            .fillMaxWidth()
            .navigationBarsPadding(),
        color = ScholarisSurface,
        shadowElevation = 12.dp,
        tonalElevation = 2.dp
    ) {
        Column {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(1.dp)
                    .background(ScholarisBorder.copy(alpha = 0.5f))
            )

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = ScholarisSpace8, vertical = ScholarisSpace8),
                horizontalArrangement = Arrangement.SpaceEvenly,
                verticalAlignment = Alignment.CenterVertically
            ) {
                BottomTab.entries.forEach { tab ->
                    val isSelected = currentTab == tab
                    val bgColor by animateColorAsState(
                        targetValue = if (isSelected) ScholarisSurfaceVariant else Color.Transparent,
                        animationSpec = tween(durationMillis = 220),
                        label = "TabBgColor"
                    )
                    val contentColor by animateColorAsState(
                        targetValue = if (isSelected) ScholarisPrimary else ScholarisTextSecondary,
                        animationSpec = tween(durationMillis = 220),
                        label = "TabContentColor"
                    )
                    val pillWidth by animateDpAsState(
                        targetValue = if (isSelected) 48.dp else 32.dp,
                        animationSpec = tween(durationMillis = 220),
                        label = "TabPillWidth"
                    )

                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        modifier = Modifier
                            .weight(1f)
                            .bounceClick { onTabSelected(tab) }
                            .padding(vertical = 2.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .width(pillWidth)
                                .height(32.dp)
                                .background(bgColor, shape = RoundedCornerShape(16.dp))
                                .then(
                                    if (isSelected) {
                                        Modifier.border(
                                            1.dp,
                                            ScholarisPrimary.copy(alpha = 0.16f),
                                            RoundedCornerShape(16.dp)
                                        )
                                    } else {
                                        Modifier
                                    }
                                ),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                imageVector = tab.iconForRole(role),
                                contentDescription = tab.labelForRole(role),
                                tint = if (isSelected) ScholarisOrangeCta else contentColor,
                                modifier = Modifier.size(20.dp)
                            )
                        }
                        Spacer(modifier = Modifier.height(3.dp))
                        Text(
                            text = tab.labelForRole(role),
                            fontSize = 11.sp,
                            fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium,
                            color = contentColor,
                            maxLines = 1
                        )
                    }
                }
            }
        }
    }
}
