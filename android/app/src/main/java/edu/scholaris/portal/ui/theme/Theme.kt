package edu.scholaris.portal.ui.theme

import android.app.Activity
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.SideEffect
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalView
import androidx.core.view.WindowCompat

private val LightColorScheme = lightColorScheme(
    primary = ScholarisPrimary,
    onPrimary = ScholarisSurface,
    primaryContainer = ScholarisSurfaceVariant,
    onPrimaryContainer = ScholarisPrimary,
    secondary = ScholarisAccent,
    onSecondary = ScholarisSurface,
    background = ScholarisBackground,
    onBackground = ScholarisTextPrimary,
    surface = ScholarisSurface,
    onSurface = ScholarisTextPrimary,
    surfaceVariant = ScholarisSurfaceVariant,
    onSurfaceVariant = ScholarisTextSecondary,
    outline = ScholarisBorder,
    outlineVariant = ScholarisCardBorder,
    error = ScholarisError
)

@Composable
fun ScholarisTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit
) {
    val colorScheme = LightColorScheme
    val view = LocalView.current
    if (!view.isInEditMode) {
        SideEffect {
            val window = (view.context as Activity).window
            window.statusBarColor = ScholarisBackground.toArgb()
            window.navigationBarColor = ScholarisBackground.toArgb()
            WindowCompat.getInsetsController(window, view).isAppearanceLightStatusBars = true
            WindowCompat.getInsetsController(window, view).isAppearanceLightNavigationBars = true
        }
    }

    MaterialTheme(
        colorScheme = colorScheme,
        typography = Typography,
        shapes = ScholarisShapes,
        content = content
    )
}
