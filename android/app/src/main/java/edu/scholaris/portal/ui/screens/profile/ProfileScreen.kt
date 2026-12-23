package edu.scholaris.portal.ui.screens.profile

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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Badge
import androidx.compose.material.icons.filled.Dns
import androidx.compose.material.icons.filled.Email
import androidx.compose.material.icons.filled.ExitToApp
import androidx.compose.material.icons.filled.Phone
import androidx.compose.material.icons.filled.School
import androidx.compose.material.icons.filled.Security
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import edu.scholaris.portal.data.api.UserDto
import edu.scholaris.portal.ui.animation.bounceClick
import edu.scholaris.portal.ui.theme.ScholarisBackground
import edu.scholaris.portal.ui.theme.ScholarisButtonHeight
import edu.scholaris.portal.ui.theme.ScholarisCardBorder
import edu.scholaris.portal.ui.theme.ScholarisError
import edu.scholaris.portal.ui.theme.ScholarisPrimary
import edu.scholaris.portal.ui.theme.ScholarisSurface
import edu.scholaris.portal.ui.theme.ScholarisSurfaceVariant
import edu.scholaris.portal.ui.theme.ScholarisTextPrimary
import edu.scholaris.portal.ui.theme.ScholarisTextSecondary

@Composable
fun ProfileScreen(
    user: UserDto?,
    onOpenSettings: () -> Unit = {},
    onSignOut: () -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(ScholarisBackground)
            .padding(20.dp)
            .verticalScroll(rememberScrollState()),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 12.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = "User Profile",
                fontSize = 24.sp,
                fontWeight = FontWeight.Bold,
                color = ScholarisTextPrimary
            )

            // Settings Button
            OutlinedButton(
                onClick = onOpenSettings,
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.bounceClick()
            ) {
                Icon(Icons.Default.Settings, contentDescription = null, tint = ScholarisPrimary, modifier = Modifier.size(16.dp))
                Spacer(modifier = Modifier.width(4.dp))
                Text("Settings", color = ScholarisPrimary, fontWeight = FontWeight.Bold, fontSize = 12.sp)
            }
        }

        // Header Card: Avatar & Primary User Info
        Card(
            modifier = Modifier
                .fillMaxWidth()
                .border(1.dp, ScholarisCardBorder, shape = RoundedCornerShape(20.dp)),
            shape = RoundedCornerShape(20.dp),
            colors = CardDefaults.cardColors(containerColor = ScholarisSurface),
            elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(24.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                val initialLetter = user?.name?.firstOrNull { it.isLetterOrDigit() }?.uppercase() ?: "S"
                Box(
                    modifier = Modifier
                        .size(80.dp)
                        .background(ScholarisPrimary, shape = CircleShape),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = initialLetter,
                        color = Color.White,
                        fontSize = 36.sp,
                        fontWeight = FontWeight.Bold
                    )
                }

                Spacer(modifier = Modifier.height(14.dp))

                Text(
                    text = user?.name ?: "Student User",
                    fontSize = 20.sp,
                    fontWeight = FontWeight.Bold,
                    color = ScholarisTextPrimary
                )

                Text(
                    text = user?.email ?: "",
                    fontSize = 14.sp,
                    color = ScholarisTextSecondary
                )

                Spacer(modifier = Modifier.height(10.dp))

                Box(
                    modifier = Modifier
                        .background(ScholarisSurfaceVariant, shape = RoundedCornerShape(20.dp))
                        .padding(horizontal = 14.dp, vertical = 6.dp)
                ) {
                    Text(
                        text = (user?.role ?: "student").uppercase(),
                        color = ScholarisPrimary,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold
                    )
                }
            }
        }

        Spacer(modifier = Modifier.height(16.dp))

        // Academic Profile Card
        Surface(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(20.dp),
            color = ScholarisSurface,
            shadowElevation = 2.dp,
            border = androidx.compose.foundation.BorderStroke(1.dp, ScholarisCardBorder)
        ) {
            Column(modifier = Modifier.padding(20.dp)) {
                Text(
                    text = "Academic & Institutional Profile",
                    fontSize = 16.sp,
                    fontWeight = FontWeight.Bold,
                    color = ScholarisTextPrimary,
                    modifier = Modifier.padding(bottom = 12.dp)
                )

                ProfileDetailItem(
                    icon = Icons.Default.School,
                    label = "Department",
                    value = user?.departmentName ?: "Computer Science Department"
                )

                val idValue = user?.studentIdNumber ?: user?.employeeIdNumber ?: "STU-2025-XXXX"
                ProfileDetailItem(
                    icon = Icons.Default.Badge,
                    label = if (user?.role == "student") "Student ID Number" else "Employee / Faculty ID",
                    value = idValue
                )

                ProfileDetailItem(
                    icon = Icons.Default.Email,
                    label = "Email Address",
                    value = user?.email ?: "student@scholaris.edu"
                )

                user?.phone?.let { ph ->
                    ProfileDetailItem(
                        icon = Icons.Default.Phone,
                        label = "Mobile Phone",
                        value = ph
                    )
                }

                ProfileDetailItem(
                    icon = Icons.Default.Security,
                    label = "Two-Step Verification (2FA)",
                    value = if (user?.twoFactorEnabled == true) "Enabled (${user.twoFactorMethod ?: "Email"})" else "Disabled"
                )

                ProfileDetailItem(
                    icon = Icons.Default.Dns,
                    label = "Backend API Environment",
                    value = "online-assignment-submission.onrender.com"
                )
            }
        }

        Spacer(modifier = Modifier.height(24.dp))

        // Sign Out Button with Bounce Animation
        Button(
            onClick = onSignOut,
            shape = RoundedCornerShape(14.dp),
            colors = ButtonDefaults.buttonColors(
                containerColor = ScholarisError.copy(alpha = 0.1f),
                contentColor = ScholarisError
            ),
            modifier = Modifier
                .fillMaxWidth()
                .height(ScholarisButtonHeight)
                .bounceClick()
        ) {
            Icon(Icons.Default.ExitToApp, contentDescription = null)
            Spacer(modifier = Modifier.width(8.dp))
            Text(
                text = "Sign Out of Scholaris Portal",
                fontSize = 16.sp,
                fontWeight = FontWeight.Bold
            )
        }

        Spacer(modifier = Modifier.height(80.dp))
    }
}

@Composable
fun ProfileDetailItem(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    label: String,
    value: String
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(
            modifier = Modifier
                .size(36.dp)
                .background(ScholarisSurfaceVariant, shape = RoundedCornerShape(8.dp)),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                icon,
                contentDescription = null,
                tint = ScholarisPrimary,
                modifier = Modifier.size(20.dp)
            )
        }

        Spacer(modifier = Modifier.width(14.dp))

        Column {
            Text(
                text = label,
                fontSize = 12.sp,
                color = ScholarisTextSecondary
            )
            Text(
                text = value,
                fontSize = 14.sp,
                fontWeight = FontWeight.SemiBold,
                color = ScholarisTextPrimary
            )
        }
    }
}
