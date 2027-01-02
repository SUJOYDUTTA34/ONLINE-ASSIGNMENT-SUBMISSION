package edu.scholaris.portal.ui.screens.assignments

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.AttachFile
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.Description
import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.Grade
import androidx.compose.material.icons.filled.Link
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.FileProvider
import edu.scholaris.portal.data.api.AssignmentDto
import edu.scholaris.portal.ui.animation.ScholarisAnimatedOutlinedButton
import edu.scholaris.portal.ui.animation.ScholarisCtaButton
import edu.scholaris.portal.ui.animation.ScholarisShinyButton
import edu.scholaris.portal.ui.components.AttachmentBottomSheet
import edu.scholaris.portal.ui.components.OcrScannerDialog
import edu.scholaris.portal.ui.screens.auth.authFieldColors
import edu.scholaris.portal.ui.theme.ScholarisBackground
import edu.scholaris.portal.ui.theme.ScholarisBorder
import edu.scholaris.portal.ui.theme.ScholarisCardBorder
import edu.scholaris.portal.ui.theme.ScholarisError
import edu.scholaris.portal.ui.theme.ScholarisPrimary
import edu.scholaris.portal.ui.theme.ScholarisSuccess
import edu.scholaris.portal.ui.theme.ScholarisSuccessDark
import edu.scholaris.portal.ui.theme.ScholarisSurface
import edu.scholaris.portal.ui.theme.ScholarisSurfaceVariant
import edu.scholaris.portal.ui.theme.ScholarisTextPrimary
import edu.scholaris.portal.ui.theme.ScholarisTextSecondary
import edu.scholaris.portal.util.NativePortalHelpers
import java.io.File

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AssignmentDetailScreen(
    assignment: AssignmentDto,
    viewModel: AssignmentDetailViewModel,
    onBackClick: () -> Unit
) {
    val context = LocalContext.current
    var showAttachmentSheet by remember { mutableStateOf(false) }
    var showOcrDialog by remember { mutableStateOf(false) }
    var cameraUri by remember { mutableStateOf<Uri?>(null) }

    val filePickerLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri ->
        uri?.let { viewModel.selectFile(context, it) }
    }

    val cameraLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.TakePicture()
    ) { ok ->
        if (ok) {
            cameraUri?.let { viewModel.selectFile(context, it) }
        }
    }

    LaunchedEffect(assignment.id) {
        viewModel.loadExistingSubmission(assignment.id)
    }

    if (showAttachmentSheet) {
        val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
        AttachmentBottomSheet(
            sheetState = sheetState,
            onDismiss = { showAttachmentSheet = false },
            onChooseFile = { filePickerLauncher.launch(arrayOf("*/*")) },
            onTakePhoto = {
                val photoFile = File(context.cacheDir, "cam_${System.currentTimeMillis()}.jpg")
                val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", photoFile)
                cameraUri = uri
                cameraLauncher.launch(uri)
            },
            onOcrScan = { showOcrDialog = true }
        )
    }

    if (showOcrDialog) {
        OcrScannerDialog(
            onDismiss = { showOcrDialog = false },
            onTextExtracted = { scanned ->
                viewModel.ocrNotes = scanned
                showOcrDialog = false
            }
        )
    }

    Scaffold(
        topBar = {
            Surface(color = ScholarisSurface, shadowElevation = 3.dp) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .statusBarsPadding()
                        .padding(horizontal = 8.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    IconButton(onClick = onBackClick) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back", tint = ScholarisPrimary)
                    }
                    Column(modifier = Modifier.weight(1f)) {
                        Text(assignment.courseCode, fontSize = 12.sp, fontWeight = FontWeight.Bold, color = ScholarisPrimary)
                        Text(assignment.title, fontSize = 16.sp, fontWeight = FontWeight.ExtraBold, color = ScholarisTextPrimary)
                    }
                }
            }
        },
        containerColor = ScholarisBackground
    ) { paddingValues ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(paddingValues)
                .navigationBarsPadding()
                .imePadding()
                .verticalScroll(rememberScrollState())
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            // Brief & Policy Card
            Card(
                shape = RoundedCornerShape(20.dp),
                colors = CardDefaults.cardColors(containerColor = ScholarisSurface),
                border = BorderStroke(1.dp, ScholarisCardBorder),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Surface(shape = RoundedCornerShape(8.dp), color = ScholarisSurfaceVariant) {
                            Text("Max Marks: ${assignment.maxMarks}", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = ScholarisPrimary, modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp))
                        }
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Default.Schedule, contentDescription = null, tint = ScholarisTextSecondary, modifier = Modifier.size(14.dp))
                            Spacer(modifier = Modifier.width(4.dp))
                            Text("Due ${assignment.dueAt.take(10)}", fontSize = 12.sp, color = ScholarisTextSecondary)
                        }
                    }

                    Text(assignment.description, fontSize = 14.sp, color = ScholarisTextPrimary)

                    if (assignment.instructions.isNotBlank()) {
                        Surface(shape = RoundedCornerShape(12.dp), color = ScholarisSurfaceVariant) {
                            Column(modifier = Modifier.padding(12.dp)) {
                                Text("Instructions & Rubric", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = ScholarisPrimary)
                                Text(assignment.instructions, fontSize = 12.sp, color = ScholarisTextPrimary, modifier = Modifier.padding(top = 4.dp))
                            }
                        }
                    }

                    val typesLabel = if (assignment.allowedFileTypes.isEmpty()) "All Safe Formats" else assignment.allowedFileTypes.joinToString(", ").uppercase()
                    Text(
                        text = "Allowed: $typesLabel (Max ${assignment.maxFileSizeMb} MB) • Resubmit: ${if (assignment.allowResubmission) "Up to ${assignment.maxResubmissions}x" else "No"}",
                        fontSize = 11.sp,
                        color = ScholarisTextSecondary
                    )

                    if (assignment.resources.isNotEmpty()) {
                        Text("Assignment Materials", fontSize = 13.sp, fontWeight = FontWeight.Bold, color = ScholarisTextPrimary, modifier = Modifier.padding(top = 6.dp))
                        assignment.resources.forEach { res ->
                            Surface(shape = RoundedCornerShape(12.dp), color = ScholarisSurfaceVariant, border = BorderStroke(1.dp, ScholarisBorder)) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(10.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                                        Icon(Icons.Default.Description, contentDescription = null, tint = ScholarisPrimary, modifier = Modifier.size(18.dp))
                                        Spacer(modifier = Modifier.width(8.dp))
                                        Text("${res.name} (${res.size})", fontSize = 12.sp, color = ScholarisTextPrimary)
                                    }
                                    val target = res.url?.takeIf { it.isNotBlank() } ?: res.fileKey
                                    if (!target.isNullOrBlank()) {
                                        TextButton(onClick = { viewModel.downloadAndOpenFile(context, target, res.name) }) {
                                            Icon(Icons.Default.Download, contentDescription = null, modifier = Modifier.size(16.dp))
                                            Spacer(modifier = Modifier.width(4.dp))
                                            Text("Open", fontSize = 12.sp)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }

            // Existing Submission Receipt & Grade Card
            viewModel.currentSubmission?.let { sub ->
                Card(
                    shape = RoundedCornerShape(20.dp),
                    colors = CardDefaults.cardColors(containerColor = ScholarisSuccess.copy(alpha = 0.4f)),
                    border = BorderStroke(1.dp, ScholarisSuccessDark.copy(alpha = 0.35f)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Default.CheckCircle, contentDescription = null, tint = ScholarisSuccessDark)
                            Spacer(modifier = Modifier.width(8.dp))
                            Text("Submission Recorded (v${sub.version})", fontWeight = FontWeight.ExtraBold, color = ScholarisSuccessDark)
                        }
                        Text("Receipt ID: #${sub.receiptId ?: "RECORDED"}", fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold, color = ScholarisPrimary)
                        Text("Artifact: ${sub.effectiveFileName}", fontSize = 13.sp, color = ScholarisTextPrimary)
                        Text("Submitted: ${sub.effectiveSubmittedAt.take(19).replace("T", " ")}", fontSize = 11.sp, color = ScholarisTextSecondary)

                        if (sub.marksValue != null || sub.grade != null) {
                            Surface(shape = RoundedCornerShape(12.dp), color = MaterialTheme.colorScheme.surface, border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)) {
                                Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Icon(Icons.Default.Grade, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(16.dp))
                                        Spacer(modifier = Modifier.width(6.dp))
                                        Text(
                                            text = "Grade: ${sub.marksValue?.toInt() ?: 0}/${sub.grade?.maxMarks?.toInt() ?: assignment.maxMarks} (${sub.grade?.percentage?.toInt() ?: 0}%)",
                                            fontWeight = FontWeight.Bold,
                                            color = ScholarisSuccessDark
                                        )
                                    }
                                    if (!sub.effectiveFeedback.isNullOrBlank()) {
                                        Text("Feedback: ${sub.effectiveFeedback}", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurface)
                                    }
                                }
                            }
                        }

                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            val dlTarget = sub.effectiveFileKey ?: sub.effectiveFileUrl
                            if (!dlTarget.isNullOrBlank()) {
                                ScholarisAnimatedOutlinedButton(
                                    text = "Download",
                                    onClick = { viewModel.downloadAndOpenFile(context, dlTarget, sub.effectiveFileName) },
                                    modifier = Modifier.weight(1f),
                                    leadingIcon = { Icon(Icons.Default.Download, contentDescription = null, modifier = Modifier.size(16.dp), tint = ScholarisPrimary) }
                                )
                            }
                            ScholarisAnimatedOutlinedButton(
                                text = "Receipt",
                                onClick = {
                                    val receiptText = buildString {
                                        appendLine("=== SCHOLARIS SUBMISSION RECEIPT ===")
                                        appendLine("Receipt ID: ${sub.receiptId}")
                                        appendLine("Course: ${assignment.courseCode} - ${assignment.courseName}")
                                        appendLine("Assignment: ${assignment.title}")
                                        appendLine("File: ${sub.effectiveFileName}")
                                        appendLine("Submitted At: ${sub.effectiveSubmittedAt}")
                                        appendLine("Version: v${sub.version}")
                                    }
                                    NativePortalHelpers.shareTextOrJsonFile(
                                        context,
                                        "receipt_${sub.receiptId ?: sub.id}.txt",
                                        receiptText,
                                        "text/plain"
                                    )
                                },
                                modifier = Modifier.weight(1f),
                                leadingIcon = { Icon(Icons.Default.Share, contentDescription = null, modifier = Modifier.size(16.dp), tint = ScholarisPrimary) }
                            )
                            if (sub.grade == null) {
                                TextButton(onClick = { viewModel.retractSubmission(assignment.id) }) {
                                    Icon(Icons.Default.DeleteOutline, contentDescription = null, tint = ScholarisError, modifier = Modifier.size(16.dp))
                                    Text("Retract", color = ScholarisError, fontSize = 12.sp)
                                }
                            }
                        }
                    }
                }
            }

            // Submit / Resubmit Work Card
            val existing = viewModel.currentSubmission
            val canSubmitNow = existing == null || (assignment.allowResubmission && existing.version < assignment.maxResubmissions)
            if (canSubmitNow) {
                Card(
                    shape = RoundedCornerShape(20.dp),
                    colors = CardDefaults.cardColors(containerColor = ScholarisSurface),
                    border = BorderStroke(1.dp, ScholarisCardBorder),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Text(
                            text = if (existing == null) "Submit Your Coursework" else "Upload New Revision (v${existing.version + 1})",
                            fontSize = 16.sp,
                            fontWeight = FontWeight.Bold,
                            color = ScholarisTextPrimary
                        )

                        ScholarisAnimatedOutlinedButton(
                            text = viewModel.selectedFileName ?: "Attach File / Camera / OCR Scan",
                            onClick = { showAttachmentSheet = true },
                            modifier = Modifier.fillMaxWidth(),
                            leadingIcon = { Icon(Icons.Default.AttachFile, contentDescription = null, modifier = Modifier.size(18.dp), tint = ScholarisPrimary) }
                        )

                        OutlinedTextField(
                            value = viewModel.submissionUrl,
                            onValueChange = { viewModel.submissionUrl = it },
                            label = { Text("OR Project / Drive / GitHub URL (Optional)") },
                            leadingIcon = { Icon(Icons.Default.Link, contentDescription = null, tint = ScholarisPrimary) },
                            singleLine = true,
                            colors = authFieldColors(),
                            modifier = Modifier.fillMaxWidth()
                        )

                        OutlinedTextField(
                            value = viewModel.comments,
                            onValueChange = { viewModel.comments = it },
                            label = { Text("Submission Comments (Optional)") },
                            minLines = 2,
                            colors = authFieldColors(),
                            modifier = Modifier.fillMaxWidth()
                        )

                        if (viewModel.ocrNotes.isNotBlank()) {
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .background(ScholarisSurfaceVariant, RoundedCornerShape(10.dp))
                                    .padding(10.dp)
                            ) {
                                Text("Attached OCR Notes (${viewModel.ocrNotes.length} chars)", fontSize = 12.sp, color = ScholarisPrimary, fontWeight = FontWeight.SemiBold)
                            }
                        }

                        AnimatedVisibility(visible = !viewModel.errorMessage.isNullOrBlank()) {
                            Text(viewModel.errorMessage.orEmpty(), color = ScholarisError, fontSize = 12.sp)
                        }
                        AnimatedVisibility(visible = !viewModel.noticeMessage.isNullOrBlank()) {
                            Text(viewModel.noticeMessage.orEmpty(), color = ScholarisSuccessDark, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                        }

                        ScholarisCtaButton(
                            text = if (viewModel.isSubmitting) "Uploading & Signing Receipt..." else "Submit Work Now",
                            isLoading = viewModel.isSubmitting,
                            isSuccess = !viewModel.isSubmitting &&
                                viewModel.errorMessage.isNullOrBlank() &&
                                (viewModel.noticeMessage?.contains("submitted", ignoreCase = true) == true),
                            successText = "Submitted",
                            enabled = !viewModel.isSubmitting && (viewModel.selectedFileUri != null || viewModel.submissionUrl.isNotBlank()),
                            onClick = { viewModel.submitWork(assignment) }
                        )
                    }
                }
            }
        }
    }
}
