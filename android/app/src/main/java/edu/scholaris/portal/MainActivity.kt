package edu.scholaris.portal

import android.graphics.Color
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import edu.scholaris.portal.ui.navigation.NavGraph
import edu.scholaris.portal.ui.theme.ScholarisTheme

class MainActivity : ComponentActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.auto(Color.TRANSPARENT, Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.auto(Color.TRANSPARENT, Color.TRANSPARENT)
        )

        val app = application as ScholarisApp

        setContent {
            ScholarisTheme {
                NavGraph(
                    authRepository = app.authRepository,
                    portalRepository = app.portalRepository
                )
            }
        }
    }
}
