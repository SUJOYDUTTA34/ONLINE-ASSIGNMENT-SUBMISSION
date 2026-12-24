package edu.scholaris.portal.ui.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.DocumentScanner
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.UploadFile
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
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
import edu.scholaris.portal.ui.animation.bounceClick
import edu.scholaris.portal.ui.theme.ScholarisBorder
import edu.scholaris.portal.ui.theme.ScholarisPrimary
import edu.scholaris.portal.ui.theme.ScholarisSurface
import edu.scholaris.portal.ui.theme.ScholarisTextPrimary

@Composable
fun ExpandableFabMenu(
    onUploadClick: () -> Unit,
    onRefreshClick: () -> Unit,
    onScanClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    var expanded by remember { mutableStateOf(false) }

    Column(
        modifier = modifier,
        horizontalAlignment = Alignment.End
    ) {
        AnimatedVisibility(
            visible = expanded,
            enter = scaleIn() + fadeIn(),
            exit = scaleOut() + fadeOut()
        ) {
            Column(
                horizontalAlignment = Alignment.End,
                modifier = Modifier.padding(bottom = 12.dp)
            ) {
                // Action 1: Upload Coursework
                FabMenuItem(
                    label = "Upload Submission File",
                    icon = Icons.Default.UploadFile,
                    onClick = {
                        expanded = false
                        onUploadClick()
                    }
                )

                // Action 2: Refresh Data
                FabMenuItem(
                    label = "Refresh Portal Data",
                    icon = Icons.Default.Refresh,
                    onClick = {
                        expanded = false
                        onRefreshClick()
                    }
                )

                // Action 3: OCR Document Text Scanner
                FabMenuItem(
                    label = "OCR Document Text Scanner",
                    icon = Icons.Default.DocumentScanner,
                    onClick = {
                        expanded = false
                        onScanClick()
                    }
                )
            }
        }

        // Main Toggle FAB
        FloatingActionButton(
            onClick = { expanded = !expanded },
            containerColor = ScholarisPrimary,
            contentColor = Color.White,
            shape = CircleShape,
            modifier = Modifier.bounceClick()
        ) {
            Icon(
                imageVector = if (expanded) Icons.Default.Close else Icons.Default.Add,
                contentDescription = "Expand Action Menu"
            )
        }
    }
}

@Composable
fun FabMenuItem(
    label: String,
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    onClick: () -> Unit
) {
    Row(
        verticalAlignment = Alignment.CenterVertically,
        modifier = Modifier
            .padding(vertical = 4.dp)
            .bounceClick { onClick() }
    ) {
        Surface(
            shape = RoundedCornerShape(8.dp),
            color = ScholarisSurface,
            border = androidx.compose.foundation.BorderStroke(1.dp, ScholarisBorder),
            shadowElevation = 2.dp
        ) {
            Text(
                text = label,
                fontSize = 12.sp,
                fontWeight = FontWeight.SemiBold,
                color = ScholarisTextPrimary,
                modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp)
            )
        }

        Spacer(modifier = Modifier.width(10.dp))

        Box(
            modifier = Modifier
                .size(44.dp)
                .background(ScholarisPrimary, shape = CircleShape),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                imageVector = icon,
                contentDescription = label,
                tint = Color.White,
                modifier = Modifier.size(20.dp)
            )
        }
    }
}
