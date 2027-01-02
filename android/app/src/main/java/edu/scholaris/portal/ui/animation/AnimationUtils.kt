package edu.scholaris.portal.ui.animation

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.waitForUpOrCancellation
import androidx.compose.foundation.hoverable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsHoveredAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import edu.scholaris.portal.ui.theme.ScholarisAccent
import edu.scholaris.portal.ui.theme.ScholarisButtonHeight
import edu.scholaris.portal.ui.theme.ScholarisOrangeCta
import edu.scholaris.portal.ui.theme.ScholarisOrangeCtaPressed
import edu.scholaris.portal.ui.theme.ScholarisPrimary
import edu.scholaris.portal.ui.theme.scholarisSuccessBadgeColors
import kotlinx.coroutines.delay

/**
 * Non-consuming spring press scale modifier for Buttons, Cards, and chips.
 * Preserves child clicks while giving physical tactile press feedback.
 */
fun Modifier.bounceClick(
    enabled: Boolean = true,
    targetScale: Float = 0.96f
): Modifier = composed {
    if (!enabled) return@composed this
    val interactionSource = remember { MutableInteractionSource() }
    val isHovered by interactionSource.collectIsHoveredAsState()
    var isPressed by remember { mutableStateOf(false) }
    val scale by animateFloatAsState(
        targetValue = when {
            isPressed -> targetScale
            isHovered -> 1.02f
            else -> 1f
        },
        animationSpec = spring(
            dampingRatio = Spring.DampingRatioMediumBouncy,
            stiffness = Spring.StiffnessMediumLow
        ),
        label = "BouncePressScale"
    )
    this
        .hoverable(interactionSource = interactionSource, enabled = enabled)
        .graphicsLayer {
            scaleX = scale
            scaleY = scale
        }
        .pointerInput(enabled) {
            awaitPointerEventScope {
                while (true) {
                    awaitFirstDown(requireUnconsumed = false)
                    isPressed = true
                    waitForUpOrCancellation()
                    isPressed = false
                }
            }
        }
}

/**
 * Interactive clickable variant with spring press scale (for Rows, Cards, Tab pills).
 */
fun Modifier.bounceClick(
    enabled: Boolean = true,
    targetScale: Float = 0.96f,
    onClick: () -> Unit
): Modifier = composed {
    val interactionSource = remember { MutableInteractionSource() }
    this
        .bounceClick(enabled = enabled, targetScale = targetScale)
        .clickable(
            interactionSource = interactionSource,
            indication = null,
            enabled = enabled,
            onClick = onClick
        )
}

/**
 * Staggered spring slide+fade entrance for cards, list items, and dashboard sections.
 */
@Composable
fun StaggeredEntrance(
    index: Int = 0,
    delayStepMs: Int = 45,
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit
) {
    var visible by remember { mutableStateOf(false) }
    LaunchedEffect(index) {
        if (index > 0) delay((index.coerceAtMost(8) * delayStepMs).toLong())
        visible = true
    }
    AnimatedVisibility(
        visible = visible,
        modifier = modifier,
        enter = fadeIn(tween(340, easing = FastOutSlowInEasing)) +
            slideInVertically(
                animationSpec = spring(
                    dampingRatio = Spring.DampingRatioLowBouncy,
                    stiffness = Spring.StiffnessMediumLow
                ),
                initialOffsetY = { it / 5 }
            )
    ) {
        content()
    }
}

/**
 * Native Compose counterpart to website ShinyButton: gradient fill,
 * sweeping light shimmer reflection, spring press physics, and loading state.
 */
@Composable
fun ScholarisShinyButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    isLoading: Boolean = false,
    isSuccess: Boolean = false,
    successText: String = "Confirmed",
    height: Dp = ScholarisButtonHeight,
    containerColors: List<Color> = listOf(ScholarisPrimary, ScholarisAccent),
    contentColor: Color = Color.White,
    leadingIcon: (@Composable () -> Unit)? = null
) {
    val infiniteTransition = rememberInfiniteTransition(label = "ShinyButtonSweep")
    val sweepProgress by infiniteTransition.animateFloat(
        initialValue = -0.6f,
        targetValue = 1.6f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 2400, easing = LinearEasing),
            repeatMode = RepeatMode.Restart
        ),
        label = "SweepOffset"
    )

    val shape = RoundedCornerShape(16.dp)
    val effectiveEnabled = enabled && !isLoading
    val resolvedColors = if (isSuccess) {
        listOf(Color(0xFF059669), Color(0xFF10B981))
    } else {
        containerColors
    }

    Surface(
        modifier = modifier
            .fillMaxWidth()
            .height(height)
            .bounceClick(enabled = effectiveEnabled, targetScale = 0.965f)
            .clip(shape)
            .clickable(enabled = effectiveEnabled && !isSuccess, onClick = onClick),
        shape = shape,
        shadowElevation = if (effectiveEnabled) 8.dp else 0.dp,
        color = Color.Transparent
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .background(
                    brush = Brush.horizontalGradient(
                        colors = if (effectiveEnabled) {
                            resolvedColors
                        } else {
                            resolvedColors.map { it.copy(alpha = 0.45f) }
                        }
                    )
                )
                .drawWithContent {
                    drawContent()
                    if (effectiveEnabled && !isSuccess) {
                        val width = size.width
                        val heightPx = size.height
                        val startX = width * sweepProgress
                        drawRect(
                            brush = Brush.linearGradient(
                                colors = listOf(
                                    Color.Transparent,
                                    Color.White.copy(alpha = 0.24f),
                                    Color.Transparent
                                ),
                                start = Offset(startX, 0f),
                                end = Offset(startX + width * 0.35f, heightPx)
                            )
                        )
                    }
                },
            contentAlignment = Alignment.Center
        ) {
            AnimatedContent(
                targetState = when {
                    isSuccess -> "success"
                    isLoading -> "loading"
                    else -> "idle"
                },
                transitionSpec = {
                    (fadeIn(tween(180)) + scaleIn(initialScale = 0.94f, animationSpec = tween(180)))
                        .togetherWith(fadeOut(tween(140)) + scaleOut(targetScale = 0.94f, animationSpec = tween(140)))
                },
                label = "ButtonMicroState"
            ) { state ->
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.Center,
                    modifier = Modifier.padding(horizontal = 18.dp)
                ) {
                    when (state) {
                        "success" -> {
                            Icon(
                                imageVector = Icons.Default.CheckCircle,
                                contentDescription = null,
                                tint = contentColor,
                                modifier = Modifier.size(18.dp)
                            )
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(
                                text = successText,
                                color = contentColor,
                                fontWeight = FontWeight.Bold,
                                fontSize = 15.sp,
                                style = MaterialTheme.typography.labelLarge
                            )
                        }
                        "loading" -> {
                            CircularProgressIndicator(
                                color = contentColor,
                                strokeWidth = 2.2.dp,
                                modifier = Modifier.size(18.dp)
                            )
                            Spacer(modifier = Modifier.width(10.dp))
                            Text(
                                text = text,
                                color = contentColor,
                                fontWeight = FontWeight.Bold,
                                fontSize = 15.sp,
                                style = MaterialTheme.typography.labelLarge
                            )
                        }
                        else -> {
                            if (leadingIcon != null) {
                                leadingIcon()
                                Spacer(modifier = Modifier.width(8.dp))
                            }
                            Text(
                                text = text,
                                color = contentColor,
                                fontWeight = FontWeight.Bold,
                                fontSize = 15.sp,
                                style = MaterialTheme.typography.labelLarge
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun ScholarisCtaButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    isLoading: Boolean = false,
    isSuccess: Boolean = false,
    successText: String = "Confirmed",
    height: Dp = ScholarisButtonHeight,
    leadingIcon: (@Composable () -> Unit)? = null
) {
    ScholarisShinyButton(
        text = text,
        onClick = onClick,
        modifier = modifier,
        enabled = enabled,
        isLoading = isLoading,
        isSuccess = isSuccess,
        successText = successText,
        height = height,
        containerColors = listOf(ScholarisOrangeCta, ScholarisOrangeCtaPressed),
        contentColor = Color.White,
        leadingIcon = leadingIcon
    )
}

@Composable
fun ScholarisAnimatedOutlinedButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    isSuccess: Boolean = false,
    successText: String = "Done",
    borderColor: Color = MaterialTheme.colorScheme.primary.copy(alpha = 0.45f),
    contentColor: Color = MaterialTheme.colorScheme.primary,
    containerColor: Color = MaterialTheme.colorScheme.surface,
    paddingValues: PaddingValues = PaddingValues(horizontal = 16.dp, vertical = 12.dp),
    leadingIcon: (@Composable () -> Unit)? = null
) {
    val (succBg, succFg) = scholarisSuccessBadgeColors()
    val activeBorder = if (isSuccess) succFg.copy(alpha = 0.45f) else borderColor
    val activeContent = if (isSuccess) succFg else contentColor
    val activeContainer = if (isSuccess) succBg else containerColor

    Surface(
        modifier = modifier
            .bounceClick(enabled = enabled, targetScale = 0.96f)
            .clip(RoundedCornerShape(14.dp))
            .clickable(enabled = enabled && !isSuccess, onClick = onClick),
        shape = RoundedCornerShape(14.dp),
        color = if (enabled) activeContainer else activeContainer.copy(alpha = 0.6f),
        border = BorderStroke(1.dp, activeBorder)
    ) {
        Row(
            modifier = Modifier.padding(paddingValues),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.Center
        ) {
            if (isSuccess) {
                Icon(
                    imageVector = Icons.Default.CheckCircle,
                    contentDescription = null,
                    tint = activeContent,
                    modifier = Modifier.size(16.dp)
                )
                Spacer(modifier = Modifier.width(8.dp))
                Text(
                    text = successText,
                    color = activeContent,
                    fontWeight = FontWeight.SemiBold,
                    fontSize = 14.sp
                )
            } else {
                if (leadingIcon != null) {
                    leadingIcon()
                    Spacer(modifier = Modifier.width(8.dp))
                }
                Text(
                    text = text,
                    color = if (enabled) activeContent else activeContent.copy(alpha = 0.5f),
                    fontWeight = FontWeight.SemiBold,
                    fontSize = 14.sp
                )
            }
        }
    }
}
