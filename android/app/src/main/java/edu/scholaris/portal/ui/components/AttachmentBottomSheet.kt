package edu.scholaris.portal.ui.components

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CameraAlt
import androidx.compose.material.icons.filled.DocumentScanner
import androidx.compose.material.icons.filled.Folder
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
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
    onTakePhoto: () -> Unit,
    onOcrScan: () -> Unit = {}
) {
    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = MaterialTheme.colorScheme.surface,
        shape = RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .navigationBarsPadding()
                .padding(24.dp)
        ) {
            Text(
                text = "Add Attachment",
                fontSize = 18.sp,
                fontWeight = FontWeight.Bold,
                color = MaterialTheme.colorScheme.onSurface
            )
            Text(
                text = "Choose a file, capture a photo, or scan document text with OCR",
                fontSize = 13.sp,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.padding(top = 4.dp, bottom = 16.dp)
            )

            // Option 1: File Storage
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable {
                        onChooseFile()
                        onDismiss()
                    }
                    .padding(vertical = 12.dp),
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
                        fontSize = 15.sp,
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

            // Option 2: OCR Document Scanner
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable {
                        onOcrScan()
                        onDismiss()
                    }
                    .padding(vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(
                    Icons.Default.DocumentScanner,
                    contentDescription = null,
                    tint = ScholarisPrimary,
                    modifier = Modifier.size(24.dp)
                )
                Spacer(modifier = Modifier.width(16.dp))
                Column {
                    Text(
                        text = "OCR Document Text Scanner",
                        fontSize = 15.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = ScholarisTextPrimary
                    )
                    Text(
                        text = "Scan handwritten or printed text automatically",
                        fontSize = 12.sp,
                        color = ScholarisTextSecondary
                    )
                }
            }

            // Option 3: Camera Image Capture
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable {
                        onTakePhoto()
                        onDismiss()
                    }
                    .padding(vertical = 12.dp),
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
                        text = "Capture Photo",
                        fontSize = 15.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = ScholarisTextPrimary
                    )
                    Text(
                        text = "Take picture with device camera",
                        fontSize = 12.sp,
                        color = ScholarisTextSecondary
                    )
                }
            }

            Spacer(modifier = Modifier.padding(bottom = 24.dp))
        }
    }
}
