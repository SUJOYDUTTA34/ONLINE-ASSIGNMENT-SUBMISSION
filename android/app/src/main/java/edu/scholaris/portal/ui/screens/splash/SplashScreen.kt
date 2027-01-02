package edu.scholaris.portal.ui.screens.splash

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.slideInVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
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
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import edu.scholaris.portal.R
import edu.scholaris.portal.ui.theme.ScholarisAccent
import edu.scholaris.portal.ui.theme.ScholarisBorder
import edu.scholaris.portal.ui.theme.ScholarisDuskNight
import edu.scholaris.portal.ui.theme.ScholarisDuskSky
import edu.scholaris.portal.ui.theme.ScholarisOrangeCta
import edu.scholaris.portal.ui.theme.ScholarisPrimary
import edu.scholaris.portal.ui.theme.ScholarisSpace16
import edu.scholaris.portal.ui.theme.ScholarisSpace24
import edu.scholaris.portal.ui.theme.ScholarisSpace32
import edu.scholaris.portal.ui.theme.ScholarisSpace8
import edu.scholaris.portal.ui.theme.isScholarisDarkTheme
import kotlinx.coroutines.delay

@Composable
fun SplashScreen(
    onSplashFinished: () -> Unit
) {
    val logoScale = remember { Animatable(0.45f) }
    val logoAlpha = remember { Animatable(0f) }
    val progressWidth = remember { Animatable(0f) }
    var showTitle by remember { mutableStateOf(false) }
    var showSubtitle by remember { mutableStateOf(false) }

    val infiniteTransition = rememberInfiniteTransition(label = "SplashAura")
    val ringRotation by infiniteTransition.animateFloat(
        initialValue = 0f,
        targetValue = 360f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 6000, easing = LinearEasing),
            repeatMode = RepeatMode.Restart
        ),
        label = "RingSpin"
    )
    val pulseScale by infiniteTransition.animateFloat(
        initialValue = 0.96f,
        targetValue = 1.07f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 1200, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Reverse
        ),
        label = "AuraPulse"
    )

    LaunchedEffect(Unit) {
        logoAlpha.animateTo(1f, tween(320))
        logoScale.animateTo(
            targetValue = 1f,
            animationSpec = spring(
                dampingRatio = Spring.DampingRatioMediumBouncy,
                stiffness = Spring.StiffnessLow
            )
        )
        showTitle = true
        delay(120)
        showSubtitle = true
        progressWidth.animateTo(1f, tween(900, easing = FastOutSlowInEasing))
        delay(180)
        onSplashFinished()
    }

    val density = LocalDensity.current.density
    val dawnProgress = progressWidth.value.coerceIn(0f, 1f)
    val isDark = isScholarisDarkTheme()
    val endTop = MaterialTheme.colorScheme.background
    val endMid = MaterialTheme.colorScheme.surfaceVariant
    val endBottom = MaterialTheme.colorScheme.background
    val skyTop = if (isDark) endTop else lerp(ScholarisDuskNight, endTop, dawnProgress)
    val skyMid = lerp(Color(0xFF241054), endMid, dawnProgress)
    val skyBottom = lerp(ScholarisPrimary.copy(alpha = 0.85f), endBottom, dawnProgress)
    val titleColor = lerp(ScholarisDuskSky, MaterialTheme.colorScheme.onBackground, dawnProgress)
    val subtitleColor = lerp(Color(0xFFD8CCFF), MaterialTheme.colorScheme.onSurfaceVariant, dawnProgress)

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Brush.verticalGradient(colors = listOf(skyTop, skyMid, skyBottom))),
        contentAlignment = Alignment.Center
    ) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
            modifier = Modifier.padding(horizontal = ScholarisSpace32)
        ) {
            Box(
                contentAlignment = Alignment.Center,
                modifier = Modifier.size(168.dp)
            ) {
                // Rotating orbital halo in 60-30-10 Deep Violet & Orange CTA
                Box(
                    modifier = Modifier
                        .size(152.dp)
                        .scale(pulseScale)
                        .rotate(ringRotation)
                        .clip(CircleShape)
                        .background(
                            Brush.sweepGradient(
                                colors = listOf(
                                    ScholarisPrimary.copy(alpha = 0.45f),
                                    ScholarisAccent.copy(alpha = 0.75f),
                                    ScholarisOrangeCta.copy(alpha = 0.55f),
                                    ScholarisPrimary.copy(alpha = 0.45f)
                                )
                            )
                        )
                )

                // Crisp circular crest emblem card with 3D tilt settle
                Surface(
                    modifier = Modifier
                        .size(128.dp)
                        .scale(logoScale.value)
                        .alpha(logoAlpha.value)
                        .graphicsLayer {
                            rotationX = (1f - dawnProgress) * 8f
                            cameraDistance = 12f * density
                        },
                    shape = CircleShape,
                    color = Color.White,
                    shadowElevation = 16.dp,
                    border = BorderStroke(2.dp, ScholarisBorder)
                ) {
                    Image(
                        painter = painterResource(id = R.drawable.scholaris_emblem),
                        contentDescription = "Scholaris Academic Crest",
                        contentScale = ContentScale.Crop,
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(ScholarisSpace8)
                            .clip(CircleShape)
                    )
                }
            }

            Spacer(modifier = Modifier.height(ScholarisSpace24))

            AnimatedVisibility(
                visible = showTitle,
                enter = fadeIn(tween(360)) + slideInVertically(initialOffsetY = { it / 2 })
            ) {
                Text(
                    text = "Scholaris",
                    fontSize = 36.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = titleColor,
                    letterSpacing = (-0.8).sp,
                    textAlign = TextAlign.Center
                )
            }

            Spacer(modifier = Modifier.height(ScholarisSpace8))

            AnimatedVisibility(
                visible = showSubtitle,
                enter = fadeIn(tween(420)) + slideInVertically(initialOffsetY = { it / 2 })
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(
                        text = "Academic Coursework & Assessment Portal",
                        fontSize = 14.sp,
                        fontWeight = FontWeight.Medium,
                        color = subtitleColor,
                        textAlign = TextAlign.Center
                    )
                    Spacer(modifier = Modifier.height(ScholarisSpace24))
                    Box(
                        modifier = Modifier
                            .width(160.dp)
                            .height(8.dp)
                            .clip(RoundedCornerShape(ScholarisSpace8))
                            .background(ScholarisPrimary.copy(alpha = 0.22f))
                    ) {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth(progressWidth.value)
                                .height(8.dp)
                                .clip(RoundedCornerShape(ScholarisSpace8))
                                .background(
                                    Brush.horizontalGradient(
                                        listOf(ScholarisPrimary, ScholarisAccent, ScholarisOrangeCta)
                                    )
                                )
                        )
                    }
                }
            }
        }
    }
}
