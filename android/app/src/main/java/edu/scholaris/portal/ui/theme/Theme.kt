package edu.scholaris.portal.ui.theme

import android.app.Activity
import android.os.Build
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.SideEffect
import androidx.compose.ui.graphics.Color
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
    error = ScholarisError,
    errorContainer = ScholarisOverdueBadge,
    onErrorContainer = ScholarisOverdueText
)

private val DarkColorScheme = darkColorScheme(
    primary = ScholarisDarkPrimaryTint,
    onPrimary = ScholarisDarkBackground,
    primaryContainer = ScholarisDarkSurfaceVariant,
    onPrimaryContainer = ScholarisDarkTextPrimary,
    secondary = ScholarisVioletGlow,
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
    error = ScholarisDarkOverdueText,
    errorContainer = ScholarisDarkOverdueBadge,
    onErrorContainer = ScholarisDarkOverdueText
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
            val activity = view.context as? Activity ?: return@SideEffect
            val window = activity.window
            val controller = WindowCompat.getInsetsController(window, window.decorView)
            controller.isAppearanceLightStatusBars = !darkTheme
            controller.isAppearanceLightNavigationBars = !darkTheme
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                window.isNavigationBarContrastEnforced = false
            }
        }
    }

    MaterialTheme(
        colorScheme = colorScheme,
        typography = Typography,
        shapes = ScholarisShapes,
        content = content
    )
}

@Composable
fun isScholarisDarkTheme(): Boolean =
    MaterialTheme.colorScheme.background == ScholarisDarkBackground

@Composable
fun scholarisSuccessBadgeColors(): Pair<Color, Color> =
    if (isScholarisDarkTheme()) ScholarisDarkSuccessBadge to ScholarisDarkSuccessText
    else ScholarisSuccess to ScholarisSuccessDark

@Composable
fun scholarisPendingBadgeColors(): Pair<Color, Color> =
    if (isScholarisDarkTheme()) ScholarisDarkPendingBadge to ScholarisDarkPendingText
    else ScholarisPendingBadge to ScholarisPendingText

@Composable
fun scholarisOverdueBadgeColors(): Pair<Color, Color> =
    if (isScholarisDarkTheme()) ScholarisDarkOverdueBadge to ScholarisDarkOverdueText
    else ScholarisOverdueBadge to ScholarisOverdueText
