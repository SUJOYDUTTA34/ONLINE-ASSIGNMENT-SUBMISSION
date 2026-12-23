package edu.scholaris.portal.ui.screens.assignments

import android.net.Uri
import android.provider.OpenableColumns
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.AttachFile
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Description
import androidx.compose.material.icons.filled.DocumentScanner
import androidx.compose.material.icons.filled.Receipt
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarDuration
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.SnackbarResult
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import edu.scholaris.portal.data.api.AssignmentDto
import edu.scholaris.portal.ui.components.AttachmentBottomSheet
import edu.scholaris.portal.ui.components.OcrScannerDialog
import edu.scholaris.portal.ui.theme.ScholarisAccent
import edu.scholaris.portal.ui.theme.ScholarisBackground
import edu.scholaris.portal.ui.theme.ScholarisBorder
import edu.scholaris.portal.ui.theme.ScholarisButtonHeight
import edu.scholaris.portal.ui.theme.ScholarisCardBorder
import edu.scholaris.portal.ui.theme.ScholarisError
import edu.scholaris.portal.ui.theme.ScholarisPrimary
import edu.scholaris.portal.ui.theme.ScholarisSuccess
import edu.scholaris.portal.ui.theme.ScholarisSuccessDark
import edu.scholaris.portal.ui.theme.ScholarisSurface
import edu.scholaris.portal.ui.theme.ScholarisSurfaceVariant
import edu.scholaris.portal.ui.theme.ScholarisTextPrimary
import edu.scholaris.portal.ui.theme.ScholarisTextSecondary
import kotlinx.coroutines.launch
import java.io.File
import java.io.FileOutputStream

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AssignmentDetailScreen(
    assignment: AssignmentDto,
    viewModel: AssignmentDetailViewModel,
    onBackClick: () -> Unit
) {
    val context = LocalContext.current
    val coroutineScope = rememberCoroutineScope()
    val snackbarHostState = remember { SnackbarHostState() }
    val sheetState = rememberModalBottomSheetState()
    var showBottomSheet by remember { mutableStateOf(false) }
    var showOcrScanner by remember { mutableStateOf(false) }
    var showReceiptDialog by remember { mutableStateOf(false) }

    LaunchedEffect(assignment.id) {
        viewModel.initAssignment(assignment.id)
    }

    // System File Picker Launcher
    val filePickerLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.GetContent()
    ) { uri: Uri? ->
        uri?.let {
            val cursor = context.contentResolver.query(it, null, null, null, null)
            var displayName = "attached_file.pdf"
            cursor?.use { c ->
                if (c.moveToFirst()) {
                    val nameIdx = c.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                    if (nameIdx >= 0) {
                        displayName = c.getString(nameIdx)
                    }
                }
            }
            val mimeType = context.contentResolver.getType(it) ?: "application/octet-stream"
            viewModel.onFileSelected(it, displayName, mimeType)
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Text(
                        text = "Assignment Details",
                        fontWeight = FontWeight.Bold,
                        color = ScholarisTextPrimary
                    )
                },
                navigationIcon = {
                    IconButton(onClick = onBackClick) {
                        Icon(
                            Icons.Default.ArrowBack,
                            contentDescription = "Back",
                            tint = ScholarisPrimary
                        )
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = ScholarisBackground)
            )
        },
        snackbarHost = { SnackbarHost(snackbarHostState) },
        containerColor = ScholarisBackground
    ) { paddingValues ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(paddingValues)
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(20.dp)
                    .verticalScroll(rememberScrollState())
            ) {
                // Course Code Badge & Title Card
                Surface(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(20.dp),
                    color = ScholarisSurface,
                    shadowElevation = 2.dp,
                    border = androidx.compose.foundation.BorderStroke(1.dp, ScholarisCardBorder)
                ) {
                    Column(modifier = Modifier.padding(20.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Box(
                                modifier = Modifier
                                    .background(ScholarisSurfaceVariant, shape = RoundedCornerShape(8.dp))
                                    .padding(horizontal = 10.dp, vertical = 4.dp)
                            ) {
                                Text(
                                    text = assignment.courseCode.ifEmpty { "CS-101" },
                                    color = ScholarisPrimary,
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Bold
                                )
                            }

                            Text(
                                text = "${assignment.maxMarks} Marks",
                                fontSize = 13.sp,
                                color = ScholarisAccent,
                                fontWeight = FontWeight.Bold
                            )
                        }

                        Spacer(modifier = Modifier.height(12.dp))

                        Text(
                            text = assignment.title,
                            fontSize = 22.sp,
                            fontWeight = FontWeight.Bold,
                            color = ScholarisTextPrimary
                        )

                        Spacer(modifier = Modifier.height(6.dp))

                        Text(
                            text = assignment.courseName.ifEmpty { "General Course" },
                            fontSize = 14.sp,
                            color = ScholarisTextSecondary
                        )

                        Spacer(modifier = Modifier.height(14.dp))

                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(
                                Icons.Default.Schedule,
                                contentDescription = null,
                                tint = ScholarisTextSecondary,
                                modifier = Modifier.size(16.dp)
                            )
                            Spacer(modifier = Modifier.width(6.dp))
                            Text(
                                text = "Due Date: ${assignment.dueAt.take(16).replace('T', ' ')}",
                                fontSize = 13.sp,
                                color = ScholarisTextSecondary,
                                fontWeight = FontWeight.Medium
                            )
                        }
                    }
                }

                Spacer(modifier = Modifier.height(16.dp))

                // Instructions & Requirements Card
                Surface(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(20.dp),
                    color = ScholarisSurface,
                    shadowElevation = 2.dp,
                    border = androidx.compose.foundation.BorderStroke(1.dp, ScholarisCardBorder)
                ) {
                    Column(modifier = Modifier.padding(20.dp)) {
                        Text(
                            text = "Instructions & Requirements",
                            fontSize = 16.sp,
                            fontWeight = FontWeight.Bold,
                            color = ScholarisTextPrimary
                        )
                        Spacer(modifier = Modifier.height(8.dp))
                        Text(
                            text = assignment.instructions.ifEmpty { assignment.description.ifEmpty { "Complete all questions and upload your coursework file before the deadline." } },
                            fontSize = 14.sp,
                            color = ScholarisTextSecondary,
                            lineHeight = 20.sp
                        )

                        Spacer(modifier = Modifier.height(12.dp))

                        Row(
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            val types = if (assignment.allowedFileTypes.isNotEmpty()) assignment.allowedFileTypes.joinToString(", ") else "PDF, DOCX, ZIP, TXT"
                            Text(
                                text = "Allowed Formats: $types",
                                fontSize = 12.sp,
                                color = ScholarisPrimary,
                                fontWeight = FontWeight.Medium
                            )
                        }
                    }
                }

                Spacer(modifier = Modifier.height(16.dp))

                // Submission Attachment Status Card
                Surface(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(20.dp),
                    color = ScholarisSurface,
                    shadowElevation = 2.dp,
                    border = androidx.compose.foundation.BorderStroke(1.dp, ScholarisCardBorder)
                ) {
                    Column(modifier = Modifier.padding(20.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = "Submission File Attachment",
                                fontSize = 16.sp,
                                fontWeight = FontWeight.Bold,
                                color = ScholarisTextPrimary
                            )

                            // Quick OCR Trigger Button
                            IconButton(onClick = { showOcrScanner = true }) {
                                Icon(Icons.Default.DocumentScanner, contentDescription = "OCR Text Scanner", tint = ScholarisPrimary)
                            }
                        }

                        Spacer(modifier = Modifier.height(12.dp))

                        val existingSub = viewModel.existingSubmission
                        if (existingSub != null) {
                            // Submission Complete State
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .background(ScholarisSuccess, shape = RoundedCornerShape(12.dp))
                                    .padding(16.dp)
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Icon(
                                        Icons.Default.CheckCircle,
                                        contentDescription = null,
                                        tint = ScholarisSuccessDark,
                                        modifier = Modifier.size(28.dp)
                                    )
                                    Spacer(modifier = Modifier.width(12.dp))
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            text = "Assignment Submitted",
                                            fontWeight = FontWeight.Bold,
                                            color = ScholarisSuccessDark,
                                            fontSize = 15.sp
                                        )
                                        Text(
                                            text = existingSub.fileName ?: "Uploaded File",
                                            fontSize = 13.sp,
                                            color = ScholarisSuccessDark.copy(alpha = 0.8f)
                                        )
                                        existingSub.receiptId?.let { receipt ->
                                            Text(
                                                text = "Receipt: $receipt",
                                                fontSize = 11.sp,
                                                fontWeight = FontWeight.SemiBold,
                                                color = ScholarisSuccessDark
                                            )
                                        }
                                    }
                                }
                            }
                        } else if (viewModel.selectedFileName != null) {
                            // Attached File Preview State
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .background(ScholarisSurfaceVariant, shape = RoundedCornerShape(12.dp))
                                    .padding(16.dp)
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Icon(
                                        Icons.Default.Description,
                                        contentDescription = null,
                                        tint = ScholarisPrimary,
                                        modifier = Modifier.size(28.dp)
                                    )
                                    Spacer(modifier = Modifier.width(12.dp))
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            text = viewModel.selectedFileName ?: "Selected file",
                                            fontWeight = FontWeight.Bold,
                                            color = ScholarisTextPrimary,
                                            fontSize = 14.sp
                                        )
                                        Text(
                                            text = "Ready to upload",
                                            fontSize = 12.sp,
                                            color = ScholarisTextSecondary
                                        )
                                    }
                                    TextButton(onClick = { showBottomSheet = true }) {
                                        Text("Change", color = ScholarisPrimary)
                                    }
                                }
                            }
                        } else {
                            // No File Selected State
                            OutlinedButton(
                                onClick = { showBottomSheet = true },
                                shape = RoundedCornerShape(12.dp),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(48.dp)
                            ) {
                                Icon(Icons.Default.Add, contentDescription = null, tint = ScholarisPrimary)
                                Spacer(modifier = Modifier.width(8.dp))
                                Text("Attach Coursework File", color = ScholarisPrimary, fontWeight = FontWeight.Bold)
                            }
                        }

                        // Error message
                        AnimatedVisibility(
                            visible = viewModel.uploadErrorMessage != null,
                            enter = fadeIn(),
                            exit = fadeOut()
                        ) {
                            viewModel.uploadErrorMessage?.let { err ->
                                Text(
                                    text = err,
                                    color = ScholarisError,
                                    fontSize = 13.sp,
                                    modifier = Modifier.padding(top = 12.dp)
                                )
                            }
                        }

                        Spacer(modifier = Modifier.height(20.dp))

                        // Primary 54dp Submit Action Button
                        Button(
                            onClick = {
                                viewModel.submitAssignment(assignment) { result ->
                                    coroutineScope.launch {
                                        val snackbarResult = snackbarHostState.showSnackbar(
                                            message = "Assignment submitted successfully!",
                                            actionLabel = "View",
                                            duration = SnackbarDuration.Long
                                        )
                                        if (snackbarResult == SnackbarResult.ActionPerformed) {
                                            showReceiptDialog = true
                                        }
                                    }
                                }
                            },
                            enabled = !viewModel.isUploading && viewModel.existingSubmission == null && viewModel.selectedFileUri != null,
                            shape = RoundedCornerShape(14.dp),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = ScholarisPrimary,
                                contentColor = Color.White
                            ),
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(ScholarisButtonHeight)
                        ) {
                            if (viewModel.isUploading) {
                                CircularProgressIndicator(
                                    color = Color.White,
                                    modifier = Modifier.size(24.dp),
                                    strokeWidth = 2.dp
                                )
                            } else {
                                Icon(Icons.Default.AttachFile, contentDescription = null)
                                Spacer(modifier = Modifier.width(8.dp))
                                Text(
                                    text = if (viewModel.existingSubmission != null) "Already Submitted" else "Confirm & Submit Assignment",
                                    fontSize = 15.sp,
                                    fontWeight = FontWeight.Bold
                                )
                            }
                        }
                    }
                }
            }
        }

        // Attachment Options Modal Bottom Sheet
        if (showBottomSheet) {
            AttachmentBottomSheet(
                sheetState = sheetState,
                onDismiss = { showBottomSheet = false },
                onChooseFile = { filePickerLauncher.launch("*/*") },
                onTakePhoto = { filePickerLauncher.launch("image/*") },
                onOcrScan = { showOcrScanner = true }
            )
        }

        // OCR Scanner Dialog
        if (showOcrScanner) {
            OcrScannerDialog(
                onDismiss = { showOcrScanner = false },
                onTextExtracted = { scannedText ->
                    val file = File(context.cacheDir, "scanned_coursework_${System.currentTimeMillis()}.txt")
                    FileOutputStream(file).use { out ->
                        out.write(scannedText.toByteArray())
                    }
                    val uri = Uri.fromFile(file)
                    viewModel.onFileSelected(uri, file.name, "text/plain")
                }
            )
        }

        // Receipt Details Dialog (Triggered by "View" action on Snackbar)
        if (showReceiptDialog) {
            val res = viewModel.submissionSuccessResult
            AlertDialog(
                onDismissRequest = { showReceiptDialog = false },
                icon = {
                    Icon(
                        Icons.Default.Receipt,
                        contentDescription = null,
                        tint = ScholarisPrimary,
                        modifier = Modifier.size(36.dp)
                    )
                },
                title = {
                    Text(
                        text = "Submission Confirmation Receipt",
                        fontWeight = FontWeight.Bold,
                        fontSize = 18.sp
                    )
                },
                text = {
                    Column {
                        Text(
                            text = "Your coursework file was verified and securely stored in the private vault.",
                            fontSize = 13.sp,
                            color = ScholarisTextSecondary
                        )
                        Spacer(modifier = Modifier.height(14.dp))
                        Text(
                            text = "Receipt ID: ${res?.receiptId ?: "REC-CONFIRMED"}",
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Bold,
                            color = ScholarisPrimary
                        )
                        Spacer(modifier = Modifier.height(4.dp))
                        Text(
                            text = "Submission ID: ${res?.submissionId ?: "SUB-SAVED"}",
                            fontSize = 12.sp,
                            color = ScholarisTextSecondary
                        )
                        Spacer(modifier = Modifier.height(4.dp))
                        Text(
                            text = "Filename: ${res?.filename ?: viewModel.selectedFileName}",
                            fontSize = 12.sp,
                            color = ScholarisTextSecondary
                        )
                    }
                },
                confirmButton = {
                    Button(
                        onClick = { showReceiptDialog = false },
                        colors = ButtonDefaults.buttonColors(containerColor = ScholarisPrimary)
                    ) {
                        Text("Done")
                    }
                }
            )
        }
    }
}
