package edu.scholaris.portal.ui.theme

import android.app.Activity
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.SideEffect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalView
import androidx.core.view.WindowCompat

private val LightColorScheme = lightColorScheme(
    primary = ScholarisPrimary,
    onPrimary = Color.White,
    primaryContainer = ScholarisSurfaceVariant,
    onPrimaryContainer = ScholarisPrimary,
    secondary = ScholarisAccent,
    onSecondary = Color.White,
    tertiary = ScholarisOrangeCta,
    onTertiary = Color.White,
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

private val DarkColorScheme = darkColorScheme(
    primary = ScholarisVioletGlow,
    onPrimary = Color.White,
    primaryContainer = ScholarisDarkSurfaceVariant,
    onPrimaryContainer = ScholarisDarkTextPrimary,
    secondary = ScholarisDeepViolet,
    onSecondary = Color.White,
    tertiary = ScholarisOrangeCta,
    onTertiary = Color.White,
    background = ScholarisDarkBackground,
    onBackground = ScholarisDarkTextPrimary,
    surface = ScholarisDarkSurface,
    onSurface = ScholarisDarkTextPrimary,
    surfaceVariant = ScholarisDarkSurfaceVariant,
    onSurfaceVariant = ScholarisDarkTextSecondary,
    outline = ScholarisDarkBorder,
    outlineVariant = ScholarisDarkCardBorder,
    error = Color(0xFFFB7185)
)

@Composable
fun ScholarisTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit
) {
    val colorScheme = if (darkTheme) DarkColorScheme else LightColorScheme
    val view = LocalView.current
    if (!view.isInEditMode) {
        SideEffect {
            val window = (view.context as Activity).window
            val barColor = if (darkTheme) ScholarisDarkBackground else ScholarisBackground
            window.statusBarColor = barColor.toArgb()
            window.navigationBarColor = barColor.toArgb()
            WindowCompat.getInsetsController(window, view).isAppearanceLightStatusBars = !darkTheme
            WindowCompat.getInsetsController(window, view).isAppearanceLightNavigationBars = !darkTheme
        }
    }

    MaterialTheme(
        colorScheme = colorScheme,
        typography = Typography,
        shapes = ScholarisShapes,
        content = content
    )
}
