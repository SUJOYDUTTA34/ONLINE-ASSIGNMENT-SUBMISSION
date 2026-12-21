package edu.scholaris.portal.ui.components

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CameraAlt
import androidx.compose.material.icons.filled.Folder
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.SheetState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import edu.scholaris.portal.ui.theme.ScholarisPrimary
import edu.scholaris.portal.ui.theme.ScholarisSurface
import edu.scholaris.portal.ui.theme.ScholarisTextPrimary
import edu.scholaris.portal.ui.theme.ScholarisTextSecondary

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AttachmentBottomSheet(
    sheetState: SheetState,
    onDismiss: () -> Unit,
    onChooseFile: () -> Unit,
    onTakePhoto: () -> Unit
) {
    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = ScholarisSurface,
        shape = RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(24.dp)
        ) {
            Text(
                text = "Add Coursework Attachment",
                fontSize = 18.sp,
                fontWeight = FontWeight.Bold,
                color = ScholarisTextPrimary
            )
            Text(
                text = "Select a file from your device storage or take a photo",
                fontSize = 13.sp,
                color = ScholarisTextSecondary,
                modifier = Modifier.padding(top = 4.dp, bottom = 20.dp)
            )

            // Option 1: File Storage
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable {
                        onChooseFile()
                        onDismiss()
                    }
                    .padding(vertical = 14.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(
                    Icons.Default.Folder,
                    contentDescription = null,
                    tint = ScholarisPrimary,
                    modifier = Modifier.size(24.dp)
                )
                Spacer(modifier = Modifier.width(16.dp))
                Column {
                    Text(
                        text = "Choose from System Storage",
                        fontSize = 16.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = ScholarisTextPrimary
                    )
                    Text(
                        text = "PDF, DOCX, ZIP or images (Max 100 MB)",
                        fontSize = 12.sp,
                        color = ScholarisTextSecondary
                    )
                }
            }

            // Option 2: Camera / Document Scan
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable {
                        onTakePhoto()
                        onDismiss()
                    }
                    .padding(vertical = 14.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(
                    Icons.Default.CameraAlt,
                    contentDescription = null,
                    tint = ScholarisPrimary,
                    modifier = Modifier.size(24.dp)
                )
                Spacer(modifier = Modifier.width(16.dp))
                Column {
                    Text(
                        text = "Take Photo / Document Scan",
                        fontSize = 16.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = ScholarisTextPrimary
                    )
                    Text(
                        text = "Capture image with device camera",
                        fontSize = 12.sp,
                        color = ScholarisTextSecondary
                    )
                }
            }

            Spacer(modifier = Modifier.padding(bottom = 24.dp))
        }
    }
}
