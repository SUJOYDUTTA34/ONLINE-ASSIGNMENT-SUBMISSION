package edu.scholaris.portal.ui.navigation

import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarDuration
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavHostController
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import edu.scholaris.portal.data.api.AssignmentDto
import edu.scholaris.portal.data.repository.AuthRepository
import edu.scholaris.portal.data.repository.PortalRepository
import edu.scholaris.portal.ui.components.BottomTab
import edu.scholaris.portal.ui.components.ExpandableFabMenu
import edu.scholaris.portal.ui.components.OcrScannerDialog
import edu.scholaris.portal.ui.components.ScholarisBottomBar
import edu.scholaris.portal.ui.screens.assignments.AssignmentDetailScreen
import edu.scholaris.portal.ui.screens.assignments.AssignmentDetailViewModel
import edu.scholaris.portal.ui.screens.auth.CreateAccountScreen
import edu.scholaris.portal.ui.screens.auth.CreateAccountViewModel
import edu.scholaris.portal.ui.screens.auth.SignInScreen
import edu.scholaris.portal.ui.screens.auth.SignInViewModel
import edu.scholaris.portal.ui.screens.dashboard.AdminDashboard
import edu.scholaris.portal.ui.screens.dashboard.DashboardScreen
import edu.scholaris.portal.ui.screens.dashboard.DashboardViewModel
import edu.scholaris.portal.ui.screens.dashboard.FacultyDashboard
import edu.scholaris.portal.ui.screens.profile.ProfileScreen
import edu.scholaris.portal.ui.screens.settings.SettingsScreen
import edu.scholaris.portal.ui.screens.splash.SplashScreen
import edu.scholaris.portal.ui.screens.tasks.TasksScreen
import edu.scholaris.portal.ui.update.AppUpdateViewModel
import edu.scholaris.portal.ui.update.UpdateBanner
import edu.scholaris.portal.ui.update.UpdateDialog
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

sealed class Screen(val route: String) {
    object Splash : Screen("splash")
    object SignIn : Screen("signin")
    object CreateAccount : Screen("create_account")
    object MainHost : Screen("main_host")
    object Settings : Screen("settings")
    object AssignmentDetail : Screen("assignment_detail/{assignmentId}") {
        fun createRoute(assignmentId: String) = "assignment_detail/$assignmentId"
    }
}

@Composable
fun NavGraph(
    navController: NavHostController = rememberNavController(),
    authRepository: AuthRepository,
    portalRepository: PortalRepository
) {
    val updates: AppUpdateViewModel = viewModel()
    UpdateDialog(updates)
    NavHost(
        navController = navController,
        startDestination = Screen.Splash.route,
        enterTransition = { fadeIn(animationSpec = tween(250)) },
        exitTransition = { fadeOut(animationSpec = tween(250)) }
    ) {
        composable(Screen.Splash.route) {
            SplashScreen(
                onSplashFinished = {
                    if (authRepository.isLoggedIn()) {
                        navController.navigate(Screen.MainHost.route) {
                            popUpTo(Screen.Splash.route) { inclusive = true }
                        }
                    } else {
                        navController.navigate(Screen.SignIn.route) {
                            popUpTo(Screen.Splash.route) { inclusive = true }
                        }
                    }
                }
            )
        }

        composable(Screen.SignIn.route) {
            val signInVm = remember { SignInViewModel(authRepository) }
            SignInScreen(
                viewModel = signInVm,
                onNavigateToCreateAccount = {
                    navController.navigate(Screen.CreateAccount.route)
                },
                onSignInSuccess = {
                    navController.navigate(Screen.MainHost.route) {
                        popUpTo(Screen.SignIn.route) { inclusive = true }
                    }
                }
            )
        }

        composable(Screen.CreateAccount.route) {
            val createAccountVm = remember { CreateAccountViewModel(authRepository, portalRepository) }
            CreateAccountScreen(
                viewModel = createAccountVm,
                onNavigateToSignIn = {
                    navController.popBackStack()
                },
                onRegistrationSuccess = {
                    navController.navigate(Screen.MainHost.route) {
                        popUpTo(Screen.SignIn.route) { inclusive = true }
                    }
                }
            )
        }

        composable(Screen.MainHost.route) {
            MainHostContainer(
                updates = updates,
                authRepository = authRepository,
                portalRepository = portalRepository,
                onNavigateToAssignment = { assignment ->
                    navController.navigate(Screen.AssignmentDetail.createRoute(assignment.id))
                },
                onNavigateToSettings = {
                    navController.navigate(Screen.Settings.route)
                },
                onSignOut = {
                    authRepository.logout()
                    navController.navigate(Screen.SignIn.route) {
                        popUpTo(Screen.MainHost.route) { inclusive = true }
                    }
                }
            )
        }

        composable(Screen.Settings.route) {
            SettingsScreen(
                updates = updates,
                authRepository = authRepository,
                portalRepository = portalRepository,
                onBackClick = { navController.popBackStack() },
                onSignOut = {
                    authRepository.logout()
                    navController.navigate(Screen.SignIn.route) {
                        popUpTo(Screen.Settings.route) { inclusive = true }
                    }
                }
            )
        }

        composable(
            route = Screen.AssignmentDetail.route,
            arguments = listOf(navArgument("assignmentId") { type = NavType.StringType })
        ) { backStackEntry ->
            val assignmentId = backStackEntry.arguments?.getString("assignmentId") ?: ""
            val cachedData = portalRepository.getCachedData()
            val assignment = cachedData?.assignments?.firstOrNull { it.id == assignmentId }
                ?: AssignmentDto(id = assignmentId, title = "Coursework Assignment")

            val detailVm = remember { AssignmentDetailViewModel(authRepository, portalRepository) }

            AssignmentDetailScreen(
                assignment = assignment,
                viewModel = detailVm,
                onBackClick = { navController.popBackStack() }
            )
        }
    }
}

@Composable
fun MainHostContainer(
    updates: AppUpdateViewModel,
    authRepository: AuthRepository,
    portalRepository: PortalRepository,
    onNavigateToAssignment: (AssignmentDto) -> Unit,
    onNavigateToSettings: () -> Unit,
    onSignOut: () -> Unit
) {
    var selectedTab by remember { mutableStateOf(BottomTab.HOME) }
    var showOcrScannerDialog by remember { mutableStateOf(false) }
    val dashboardVm = remember { DashboardViewModel(authRepository, portalRepository) }
    val currentUser = authRepository.getCurrentUser()
    val snackbarHostState = remember { SnackbarHostState() }
    val coroutineScope = rememberCoroutineScope()

    // Real-Time Session Monitoring
    LaunchedEffect(Unit) {
        while (true) {
            delay(12000)
            val isValid = authRepository.checkSessionWithServer()
            if (!isValid) {
                onSignOut()
                break
            }
        }
    }

    val showNotice: (String) -> Unit = { message ->
        coroutineScope.launch {
            snackbarHostState.showSnackbar(
                message = message,
                duration = SnackbarDuration.Short
            )
        }
    }

    Scaffold(
        topBar = {
            if (selectedTab == BottomTab.HOME && currentUser?.role in listOf("admin", "faculty")) {
                UpdateBanner(updates)
            }
        },
        bottomBar = {
            ScholarisBottomBar(
                currentTab = selectedTab,
                onTabSelected = { selectedTab = it }
            )
        },
        snackbarHost = { SnackbarHost(snackbarHostState) }
    ) { paddingValues ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(paddingValues)
        ) {
            when (selectedTab) {
                BottomTab.HOME -> {
                    when (currentUser?.role) {
                        "faculty" -> {
                            FacultyDashboard(
                                viewModel = dashboardVm,
                                onNavigateToAssignment = onNavigateToAssignment,
                                onShowNotice = showNotice
                            )
                        }
                        "admin" -> {
                            AdminDashboard(
                                viewModel = dashboardVm,
                                onShowNotice = showNotice
                            )
                        }
                        else -> {
                            DashboardScreen(
                                updates = updates,
                                viewModel = dashboardVm,
                                onAssignmentClick = onNavigateToAssignment,
                                onSwipeReminderNotice = {
                                    showNotice("Reminders feature is not available on current backend.")
                                }
                            )
                        }
                    }
                }
                BottomTab.TASKS -> {
                    TasksScreen(
                        viewModel = dashboardVm,
                        onAssignmentClick = onNavigateToAssignment,
                        onSwipeReminderNotice = {
                            showNotice("Reminders feature is not available on current backend.")
                        }
                    )
                }
                BottomTab.PROFILE -> {
                    ProfileScreen(
                        user = currentUser,
                        onOpenSettings = onNavigateToSettings,
                        onSignOut = onSignOut
                    )
                }
            }

            // Expandable Floating Action Menu
            ExpandableFabMenu(
                onUploadClick = {
                    val firstAssignment = dashboardVm.assignments.firstOrNull()
                    if (firstAssignment != null) {
                        onNavigateToAssignment(firstAssignment)
                    } else {
                        showNotice("No active assignments available for upload.")
                    }
                },
                onRefreshClick = {
                    dashboardVm.refresh()
                    showNotice("Refreshing portal data...")
                },
                onScanClick = {
                    showOcrScannerDialog = true
                },
                modifier = Modifier
                    .align(Alignment.BottomEnd)
                    .padding(end = 16.dp, bottom = 16.dp)
            )

            // Global OCR Document Text Scanner Dialog
            if (showOcrScannerDialog) {
                OcrScannerDialog(
                    onDismiss = { showOcrScannerDialog = false },
                    onTextExtracted = { text ->
                        showNotice("Scanned ${text.length} chars of coursework text with ML Kit OCR.")
                    }
                )
            }
        }
    }
}
