package edu.scholaris.portal.ui.components

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.Base64
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import edu.scholaris.portal.R
import edu.scholaris.portal.ui.theme.ScholarisAccent
import edu.scholaris.portal.ui.theme.ScholarisBorder
import edu.scholaris.portal.ui.theme.ScholarisPrimary
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.net.URL

/**
 * Renders user's profile picture (Base64 data URI or HTTP URL) cleanly in Jetpack Compose,
 * or falls back to the Scholaris crest + stylized two-letter initials instead of a plain "S" placeholder.
 */
@Composable
fun ScholarisAvatar(
    name: String?,
    avatarUrlOrBase64: String? = null,
    size: Dp = 44.dp,
    showBrandCrestWhenNoPhoto: Boolean = false,
    modifier: Modifier = Modifier
) {
    var loadedBitmap by remember(avatarUrlOrBase64) { mutableStateOf<ImageBitmap?>(null) }

    LaunchedEffect(avatarUrlOrBase64) {
        loadedBitmap = null
        val src = avatarUrlOrBase64?.trim().orEmpty()
        if (src.isBlank()) return@LaunchedEffect

        val decoded: Bitmap? = withContext(Dispatchers.IO) {
            runCatching {
                when {
                    src.startsWith("data:image", ignoreCase = true) && src.contains(",") -> {
                        val b64 = src.substringAfter(",")
                        val bytes = Base64.decode(b64, Base64.DEFAULT)
                        BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
                    }
                    src.startsWith("http://") || src.startsWith("https://") -> {
                        URL(src).openStream().use { stream ->
                            BitmapFactory.decodeStream(stream)
                        }
                    }
                    else -> null
                }
            }.getOrNull()
        }
        loadedBitmap = decoded?.asImageBitmap()
    }

    val initials = remember(name) {
        val parts = name.orEmpty().trim().split(Regex("\\s+")).filter { it.isNotBlank() }
        when {
            parts.size >= 2 -> "${parts.first().first().uppercaseChar()}${parts.last().first().uppercaseChar()}"
            parts.size == 1 -> parts.first().take(2).uppercase()
            else -> "SC"
        }
    }

    Surface(
        modifier = modifier.size(size).aspectRatio(1f),
        shape = CircleShape,
        color = Color.White,
        border = BorderStroke(1.5.dp, ScholarisBorder),
        shadowElevation = 3.dp
    ) {
        when {
            loadedBitmap != null -> {
                Image(
                    bitmap = loadedBitmap!!,
                    contentDescription = name ?: "User avatar",
                    contentScale = ContentScale.Crop,
                    modifier = Modifier
                        .fillMaxSize()
                        .clip(CircleShape)
                )
            }
            showBrandCrestWhenNoPhoto -> {
                Image(
                    painter = painterResource(id = R.drawable.scholaris_emblem),
                    contentDescription = "Scholaris Emblem",
                    contentScale = ContentScale.Crop,
                    modifier = Modifier
                        .fillMaxSize()
                        .clip(CircleShape)
                )
            }
            else -> {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(Brush.linearGradient(listOf(ScholarisPrimary, ScholarisAccent))),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = initials,
                        color = Color.White,
                        fontWeight = FontWeight.Bold,
                        fontSize = (size.value * 0.36f).coerceIn(12f, 34f).sp
                    )
                }
            }
        }
    }
}
