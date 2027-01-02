package edu.scholaris.portal.ui.navigation

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavHostController
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import edu.scholaris.portal.data.repository.AuthRepository
import edu.scholaris.portal.data.repository.PortalRepository
import edu.scholaris.portal.ui.components.BottomTab
import edu.scholaris.portal.ui.components.ContactAuthoritySheet
import edu.scholaris.portal.ui.components.NotificationsSheet
import edu.scholaris.portal.ui.components.ScholarisBottomBar
import edu.scholaris.portal.ui.components.ScholarisTopHeader
import edu.scholaris.portal.ui.screens.assignments.AssignmentDetailScreen
import edu.scholaris.portal.ui.screens.assignments.AssignmentDetailViewModel
import edu.scholaris.portal.ui.screens.auth.CreateAccountScreen
import edu.scholaris.portal.ui.screens.auth.CreateAccountViewModel
import edu.scholaris.portal.ui.screens.auth.SignInScreen
import edu.scholaris.portal.ui.screens.auth.SignInViewModel
import edu.scholaris.portal.ui.screens.courses.CoursesScreen
import edu.scholaris.portal.ui.screens.dashboard.AdminDashboard
import edu.scholaris.portal.ui.screens.dashboard.DashboardScreen
import edu.scholaris.portal.ui.screens.dashboard.DashboardViewModel
import edu.scholaris.portal.ui.screens.dashboard.FacultyDashboard
import edu.scholaris.portal.ui.screens.feedback.FeedbackHubScreen
import edu.scholaris.portal.ui.screens.profile.ProfileScreen
import edu.scholaris.portal.ui.screens.settings.SettingsScreen
import edu.scholaris.portal.ui.screens.splash.SplashScreen
import edu.scholaris.portal.ui.screens.tasks.TasksScreen
import edu.scholaris.portal.ui.theme.ScholarisError
import edu.scholaris.portal.ui.theme.ScholarisSuccessDark
import edu.scholaris.portal.ui.update.AppUpdateViewModel
import edu.scholaris.portal.ui.update.UpdateBanner
import edu.scholaris.portal.ui.update.UpdateDialog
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
    val scope = rememberCoroutineScope()
    val updates: AppUpdateViewModel = viewModel()
    UpdateDialog(updates)

    NavHost(
        navController = navController,
        startDestination = Screen.Splash.route,
        enterTransition = { fadeIn(animationSpec = tween(250)) },
        exitTransition = { fadeOut(animationSpec = tween(200)) }
    ) {
        composable(Screen.Splash.route) {
            SplashScreen(
                onSplashFinished = {
                    scope.launch {
                        val validSession = if (authRepository.isLoggedIn()) {
                            authRepository.checkSessionWithServer()
                        } else {
                            false
                        }
                        val dest = if (validSession) Screen.MainHost.route else Screen.SignIn.route
                        navController.navigate(dest) {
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
            MainPortalHost(
                updates = updates,
                authRepository = authRepository,
                portalRepository = portalRepository,
                onOpenSettings = { navController.navigate(Screen.Settings.route) },
                onOpenAssignment = { asgId ->
                    navController.navigate(Screen.AssignmentDetail.createRoute(asgId))
                },
                onSignOut = {
                    scope.launch {
                        authRepository.logoutRemote()
                        navController.navigate(Screen.SignIn.route) {
                            popUpTo(0) { inclusive = true }
                        }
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
                    scope.launch {
                        authRepository.logoutRemote()
                        navController.navigate(Screen.SignIn.route) {
                            popUpTo(0) { inclusive = true }
                        }
                    }
                }
            )
        }

        composable(
            route = Screen.AssignmentDetail.route,
            arguments = listOf(navArgument("assignmentId") { type = NavType.StringType })
        ) { backStackEntry ->
            val assignmentId = backStackEntry.arguments?.getString("assignmentId") ?: ""
            val cachedAssignment = portalRepository.getCachedData()?.assignments?.find { it.id == assignmentId }
            val detailVm = remember { AssignmentDetailViewModel(authRepository, portalRepository) }

            if (cachedAssignment != null) {
                AssignmentDetailScreen(
                    assignment = cachedAssignment,
                    viewModel = detailVm,
                    onBackClick = { navController.popBackStack() }
                )
            } else {
                Box(
                    modifier = Modifier.fillMaxSize(),
                    contentAlignment = androidx.compose.ui.Alignment.Center
                ) {
                    TextButton(onClick = { navController.popBackStack() }) {
                        Text("Assignment not found • Tap to go back")
                    }
                }
            }
        }
    }
}

@Composable
private fun MainPortalHost(
    updates: AppUpdateViewModel,
    authRepository: AuthRepository,
    portalRepository: PortalRepository,
    onOpenSettings: () -> Unit,
    onOpenAssignment: (String) -> Unit,
    onSignOut: () -> Unit
) {
    var selectedTab by remember { mutableStateOf(BottomTab.HOME) }
    val dashboardVm = remember { DashboardViewModel(authRepository, portalRepository) }
    val user = dashboardVm.currentUser
    val snackbarHostState = remember { SnackbarHostState() }

    var showNotificationsSheet by remember { mutableStateOf(false) }
    var showContactSheet by remember { mutableStateOf(false) }

    LaunchedEffect(dashboardVm.noticeMessage, dashboardVm.errorMessage) {
        val msg = dashboardVm.noticeMessage ?: dashboardVm.errorMessage
        if (!msg.isNullOrBlank()) {
            snackbarHostState.showSnackbar(msg)
            dashboardVm.clearBanners()
        }
    }

    if (showNotificationsSheet) {
        NotificationsSheet(
            notifications = dashboardVm.notifications,
            onMarkRead = { dashboardVm.markNotificationRead(it) },
            onMarkAllRead = { dashboardVm.markAllNotificationsRead() },
            onDelete = { dashboardVm.deleteNotification(it) },
            onDismiss = { showNotificationsSheet = false }
        )
    }

    if (showContactSheet) {
        ContactAuthoritySheet(
            user = user,
            viewModel = dashboardVm,
            onDismiss = { showContactSheet = false }
        )
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        snackbarHost = {
            SnackbarHost(hostState = snackbarHostState) { data ->
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = if (data.visuals.message.contains("fail", true) || data.visuals.message.contains("error", true)) {
                        ScholarisError
                    } else {
                        ScholarisSuccessDark
                    },
                    modifier = Modifier.padding(12.dp)
                ) {
                    Text(
                        text = data.visuals.message,
                        color = Color.White,
                        fontSize = 13.sp,
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp)
                    )
                }
            }
        },
        topBar = {
            ScholarisTopHeader(
                user = user,
                unreadCount = dashboardVm.unreadNotificationCount,
                isSyncing = dashboardVm.isLoading || dashboardVm.isActionRunning,
                onRefreshClick = { dashboardVm.loadPortalData(forceRefresh = true) },
                onNotificationsClick = { showNotificationsSheet = true },
                onContactSupportClick = { showContactSheet = true },
                onSettingsClick = onOpenSettings
            )
        },
        bottomBar = {
            ScholarisBottomBar(
                currentTab = selectedTab,
                role = user?.role,
                onTabSelected = { selectedTab = it }
            )
        }
    ) { paddingValues ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(paddingValues)
        ) {
            if (selectedTab == BottomTab.HOME) UpdateBanner(updates)
            AnimatedContent(
                targetState = selectedTab,
                transitionSpec = {
                    fadeIn(tween(220)).togetherWith(fadeOut(tween(150)))
                },
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1f),
                label = "BottomTabContent"
            ) { tab ->
                when (tab) {
                    BottomTab.HOME -> when (user?.role) {
                        "admin" -> AdminDashboard(
                            viewModel = dashboardVm,
                            initialSection = "overview",
                            onShowNotice = { dashboardVm.showNotice(it) }
                        )
                        "faculty" -> FacultyDashboard(
                            viewModel = dashboardVm,
                            onNavigateToAssignment = { asg -> onOpenAssignment(asg.id) },
                            onShowNotice = { dashboardVm.showNotice(it) },
                            initialSection = "analytics"
                        )
                        else -> DashboardScreen(
                            viewModel = dashboardVm,
                            onAssignmentClick = { asg -> onOpenAssignment(asg.id) },
                            onSwipeReminderNotice = { dashboardVm.showNotice("Open task to upload & receive instant receipt.") },
                            onNavigateTab = { selectedTab = it }
                        )
                    }

                    BottomTab.COURSES -> CoursesScreen(
                        viewModel = dashboardVm,
                        onOpenCourseTasks = { course ->
                            dashboardVm.selectedCourseIdFilter = course.id
                            selectedTab = BottomTab.TASKS
                        }
                    )

                    BottomTab.TASKS -> when (user?.role) {
                        "admin" -> AdminDashboard(
                            viewModel = dashboardVm,
                            initialSection = "users",
                            onShowNotice = { dashboardVm.showNotice(it) }
                        )
                        "faculty" -> FacultyDashboard(
                            viewModel = dashboardVm,
                            onNavigateToAssignment = { asg -> onOpenAssignment(asg.id) },
                            onShowNotice = { dashboardVm.showNotice(it) },
                            initialSection = "queue"
                        )
                        else -> TasksScreen(
                            viewModel = dashboardVm,
                            onAssignmentClick = { asg -> onOpenAssignment(asg.id) },
                            onSwipeReminderNotice = { dashboardVm.showNotice("Tap card to upload coursework or inspect receipt.") }
                        )
                    }

                    BottomTab.FEEDBACK -> FeedbackHubScreen(viewModel = dashboardVm)

                    BottomTab.PROFILE -> ProfileScreen(
                        user = user,
                        viewModel = dashboardVm,
                        onOpenSettings = onOpenSettings,
                        onSignOut = onSignOut
                    )
                }
            }
        }
    }
}
