package edu.scholaris.portal.ui.components

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.FastOutSlowInEasing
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
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.waitForUpOrCancellation
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material3.Icon
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import edu.scholaris.portal.ui.theme.ScholarisDeepViolet
import edu.scholaris.portal.ui.theme.ScholarisDuskNight
import edu.scholaris.portal.ui.theme.ScholarisDuskSky
import edu.scholaris.portal.ui.theme.ScholarisOrangeCta
import edu.scholaris.portal.ui.theme.ScholarisSpace16
import edu.scholaris.portal.ui.theme.ScholarisSpace24
import edu.scholaris.portal.ui.theme.ScholarisSpace8
import edu.scholaris.portal.ui.theme.ScholarisSurfaceVariant
import edu.scholaris.portal.ui.theme.ScholarisVioletGlow
import kotlinx.coroutines.delay
import kotlin.math.roundToInt

/**
 * Interactive Native 3D Glass Card Hero responding to touch/pointer drag movement.
 * Pairs a 3D perspective card tilt with orbital Deep Violet + Orange CTA glow spheres
 * and night-to-day scroll progress synchronization.
 */
@Composable
fun Scholaris3DGlassHeroCard(
    title: String,
    subtitle: String,
    badgeText: String,
    primaryMetricLabel: String,
    primaryMetricValue: String,
    secondaryMetricLabel: String,
    secondaryMetricValue: String,
    footerLabel: String = "Role-Isolated Access",
    dayProgress: Float = 0f,
    modifier: Modifier = Modifier,
    onVerifyClick: (() -> Unit)? = null
) {
    val density = LocalDensity.current.density
    var targetRotX by remember { mutableFloatStateOf(0f) }
    var targetRotY by remember { mutableFloatStateOf(0f) }
    var cardWidthPx by remember { mutableFloatStateOf(1f) }
    var cardHeightPx by remember { mutableFloatStateOf(1f) }
    var isVerifiedPulse by remember { mutableStateOf(false) }

    LaunchedEffect(isVerifiedPulse) {
        if (isVerifiedPulse) {
            delay(1800)
            isVerifiedPulse = false
        }
    }

    val rotX by animateFloatAsState(
        targetValue = targetRotX,
        animationSpec = spring(dampingRatio = Spring.DampingRatioMediumBouncy, stiffness = Spring.StiffnessMediumLow),
        label = "TiltX"
    )
    val rotY by animateFloatAsState(
        targetValue = targetRotY,
        animationSpec = spring(dampingRatio = Spring.DampingRatioMediumBouncy, stiffness = Spring.StiffnessMediumLow),
        label = "TiltY"
    )

    val infiniteTransition = rememberInfiniteTransition(label = "GlassOrbFloat")
    val orbFloat by infiniteTransition.animateFloat(
        initialValue = -6f,
        targetValue = 6f,
        animationSpec = infiniteRepeatable(tween(2400, easing = FastOutSlowInEasing), RepeatMode.Reverse),
        label = "OrbY"
    )

    val clampedDay = dayProgress.coerceIn(0f, 1f)
    val nightGradientTop = lerp(ScholarisDuskNight, Color(0xFF2B1369), clampedDay)
    val nightGradientBottom = lerp(Color(0xFF1F1147), ScholarisDeepViolet, clampedDay)

    Box(
        modifier = modifier
            .fillMaxWidth()
            .onSizeChanged {
                cardWidthPx = it.width.coerceAtLeast(1).toFloat()
                cardHeightPx = it.height.coerceAtLeast(1).toFloat()
            }
            .pointerInput(Unit) {
                awaitEachGesture {
                    val down = awaitFirstDown(requireUnconsumed = false)
                    val nx = ((down.position.x / cardWidthPx) * 2f - 1f).coerceIn(-1f, 1f)
                    val ny = ((down.position.y / cardHeightPx) * 2f - 1f).coerceIn(-1f, 1f)
                    targetRotY = nx * 12f
                    targetRotX = -ny * 9f
                    while (true) {
                        val event = awaitPointerEvent()
                        val change = event.changes.firstOrNull() ?: break
                        if (!change.pressed) break
                        val mx = ((change.position.x / cardWidthPx) * 2f - 1f).coerceIn(-1f, 1f)
                        val my = ((change.position.y / cardHeightPx) * 2f - 1f).coerceIn(-1f, 1f)
                        targetRotY = mx * 12f
                        targetRotX = -my * 9f
                    }
                    targetRotX = 0f
                    targetRotY = 0f
                }
            }
            .clip(RoundedCornerShape(ScholarisSpace24))
            .background(Brush.linearGradient(listOf(nightGradientTop, nightGradientBottom)))
            .padding(ScholarisSpace16)
    ) {
        // Floating Deep Violet & Orange Glow Orbs
        Box(
            modifier = Modifier
                .size(96.dp)
                .offset { IntOffset(-16, orbFloat.roundToInt()) }
                .clip(CircleShape)
                .background(
                    Brush.radialGradient(
                        listOf(ScholarisVioletGlow.copy(alpha = 0.55f), Color.Transparent)
                    )
                )
        )
        Box(
            modifier = Modifier
                .size(80.dp)
                .align(Alignment.BottomEnd)
                .offset { IntOffset(12, (-orbFloat).roundToInt()) }
                .clip(CircleShape)
                .background(
                    Brush.radialGradient(
                        listOf(ScholarisOrangeCta.copy(alpha = 0.5f), Color.Transparent)
                    )
                )
        )

        // 3D Frosted Glass Card Surface
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .graphicsLayer {
                    rotationX = rotX
                    rotationY = rotY
                    cameraDistance = 12f * density
                }
                .clickable {
                    isVerifiedPulse = true
                    onVerifyClick?.invoke()
                },
            shape = RoundedCornerShape(ScholarisSpace24),
            color = Color(0xFF1B123F).copy(alpha = 0.72f),
            border = BorderStroke(1.2.dp, Color.White.copy(alpha = 0.28f)),
            shadowElevation = 12.dp
        ) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(
                        Brush.linearGradient(
                            colors = listOf(
                                Color.White.copy(alpha = 0.14f),
                                ScholarisVioletGlow.copy(alpha = 0.08f),
                                Color.Transparent
                            ),
                            start = Offset(0f, 0f),
                            end = Offset(600f + rotY * 24f, 400f - rotX * 24f)
                        )
                    )
                    .padding(ScholarisSpace16)
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(ScholarisSpace16)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier.weight(1f)
                        ) {
                            Surface(
                                shape = RoundedCornerShape(12.dp),
                                color = ScholarisDeepViolet,
                                border = BorderStroke(1.dp, ScholarisVioletGlow.copy(alpha = 0.6f)),
                                modifier = Modifier.size(36.dp)
                            ) {
                                Box(contentAlignment = Alignment.Center) {
                                    Icon(
                                        Icons.Default.Shield,
                                        contentDescription = null,
                                        tint = ScholarisDuskSky,
                                        modifier = Modifier.size(18.dp)
                                    )
                                }
                            }
                            Spacer(modifier = Modifier.width(ScholarisSpace8))
                            Column {
                                Text(
                                    text = title,
                                    color = ScholarisDuskSky,
                                    fontSize = 15.sp,
                                    fontWeight = FontWeight.Bold
                                )
                                Text(
                                    text = subtitle,
                                    color = Color(0xFFD8CCFF),
                                    fontSize = 11.sp
                                )
                            }
                        }

                        Surface(
                            shape = RoundedCornerShape(50),
                            color = ScholarisOrangeCta
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 4.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Icon(
                                    Icons.Default.AutoAwesome,
                                    contentDescription = null,
                                    tint = Color.White,
                                    modifier = Modifier.size(12.dp)
                                )
                                Text(
                                    text = badgeText,
                                    color = Color.White,
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold
                                )
                            }
                        }
                    }

                    Surface(
                        shape = RoundedCornerShape(ScholarisSpace16),
                        color = Color.White.copy(alpha = 0.1f),
                        border = BorderStroke(1.dp, Color.White.copy(alpha = 0.16f)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(ScholarisSpace16),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column {
                                Text(primaryMetricLabel, color = Color(0xFFD8CCFF), fontSize = 11.sp)
                                Spacer(modifier = Modifier.height(4.dp))
                                Text(
                                    text = primaryMetricValue,
                                    color = Color.White,
                                    fontSize = 24.sp,
                                    fontWeight = FontWeight.ExtraBold
                                )
                            }
                            Column(horizontalAlignment = Alignment.End) {
                                Text(secondaryMetricLabel, color = Color(0xFFD8CCFF), fontSize = 11.sp)
                                Spacer(modifier = Modifier.height(4.dp))
                                Text(
                                    text = secondaryMetricValue,
                                    color = Color(0xFFFDBA74),
                                    fontSize = 22.sp,
                                    fontWeight = FontWeight.ExtraBold
                                )
                            }
                        }
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(
                                Icons.Default.Lock,
                                contentDescription = null,
                                tint = ScholarisVioletGlow,
                                modifier = Modifier.size(14.dp)
                            )
                            Spacer(modifier = Modifier.width(6.dp))
                            Text(footerLabel, color = Color(0xFFE5DAFF), fontSize = 11.sp)
                        }

                        AnimatedContent(
                            targetState = isVerifiedPulse,
                            transitionSpec = { fadeIn(tween(180)) togetherWith fadeOut(tween(140)) },
                            label = "GlassVerifyPulse"
                        ) { verified ->
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Icon(
                                    Icons.Default.CheckCircle,
                                    contentDescription = null,
                                    tint = if (verified) Color(0xFF6EE7B7) else Color(0xFFFDBA74),
                                    modifier = Modifier.size(14.dp)
                                )
                                Spacer(modifier = Modifier.width(4.dp))
                                Text(
                                    text = if (verified) "Integrity Verified" else "Tap to tilt & verify",
                                    color = if (verified) Color(0xFF6EE7B7) else Color(0xFFFDBA74),
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.SemiBold
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

/**
 * Scroll-linked Night-to-Day horizon strip pairing with LazyList scroll progress (0f = Dusk Night, 1f = Dusk Day).
 */
@Composable
fun ScholarisNightToDayBridge(
    dayProgress: Float,
    title: String = "From Dusk Deadline to Dawn Review",
    subtitle: String = "Scroll to shift ambient sky from Night Dusk to Day Sky",
    modifier: Modifier = Modifier
) {
    val clamped = dayProgress.coerceIn(0f, 1f)
    val startBg = lerp(ScholarisDuskNight, ScholarisSurfaceVariant, clamped)
    val endBg = lerp(ScholarisDeepViolet.copy(alpha = 0.85f), ScholarisDuskSky, clamped)
    val titleColor = lerp(ScholarisDuskSky, Color(0xFF1B133A), clamped)
    val subColor = lerp(Color(0xFFD8CCFF), Color(0xFF4C3F78), clamped)

    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(ScholarisSpace16),
        border = BorderStroke(1.dp, ScholarisVioletGlow.copy(alpha = 0.25f)),
        shadowElevation = 2.dp
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(Brush.horizontalGradient(listOf(startBg, endBg)))
                .padding(horizontal = ScholarisSpace16, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.weight(1f)
            ) {
                Box(
                    modifier = Modifier
                        .size(28.dp)
                        .clip(CircleShape)
                        .background(
                            Brush.linearGradient(
                                listOf(
                                    lerp(Color(0xFFC4B5FD), Color(0xFFFDBA74), clamped),
                                    lerp(ScholarisDeepViolet, ScholarisOrangeCta, clamped)
                                )
                            )
                        )
                )
                Spacer(modifier = Modifier.width(ScholarisSpace8 + 4.dp))
                Column {
                    Text(
                        text = title,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Bold,
                        color = titleColor
                    )
                    Text(
                        text = subtitle,
                        fontSize = 11.sp,
                        color = subColor
                    )
                }
            }
            Surface(
                shape = RoundedCornerShape(50),
                color = ScholarisDuskNight.copy(alpha = 0.72f)
            ) {
                Text(
                    text = "${(clamped * 100).roundToInt()}% Day",
                    color = ScholarisDuskSky,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                )
            }
        }
    }
}
