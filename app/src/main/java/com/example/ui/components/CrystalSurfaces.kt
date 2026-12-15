package com.example.ui.components

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.PlaylistAdd
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.NotificationsActive
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import coil.request.CachePolicy
import coil.request.ImageRequest
import com.example.R
import com.example.model.AcousticPreset
import com.example.model.VideoItem
import com.example.model.WatchProgressEntry
import com.example.ui.theme.GlobalAppTheme
import com.example.ui.theme.LocalGlobalTheme
import kotlin.math.PI
import kotlin.math.sin

val RainbowCrystalRimBrush = Brush.linearGradient(
    colors = listOf(
        Color(0xFFF43F5E),
        Color(0xFFF59E0B),
        Color(0xFF10B981),
        Color(0xFFA855F7),
        Color(0xFFEC4899)
    )
)

val CrystalGlassSheenBrush = Brush.verticalGradient(
    colors = listOf(
        Color(0xFDFFFFFF),
        Color(0xEBFFFFFF),
        Color(0xD8F8FAFC)
    )
)

val CrystalGlassActiveSheenBrush = Brush.verticalGradient(
    colors = listOf(
        Color(0xFFFFFFFF),
        Color(0xF5FFF1F2),
        Color(0xECFEF3C7)
    )
)

val CrystalDarkHudSheenBrush = Brush.verticalGradient(
    colors = listOf(
        Color(0x4DFFFFFF),
        Color(0x26FFFFFF),
        Color(0x14FFFFFF)
    )
)

@Composable
fun CrystalBackdrop(
    theme: GlobalAppTheme = LocalGlobalTheme.current,
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit
) {
    // Pure luminous zero-bleed crystal glass backdrop
    Box(
        modifier = modifier
            .fillMaxSize()
            .drawBehind {
                drawRect(
                    brush = Brush.verticalGradient(
                        colors = listOf(theme.pageBgStart, theme.pageBgMid, theme.pageBgEnd)
                    )
                )
            }
    ) {
        content()
    }
}

@Composable
fun CrystalPill(
    label: String,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    leadingIcon: @Composable (() -> Unit)? = null
) {
    val theme = LocalGlobalTheme.current
    val textColor by animateColorAsState(
        targetValue = if (selected) theme.accentPrimary else theme.textPrimary,
        label = "pill_text"
    )
    Surface(
        onClick = onClick,
        modifier = modifier.heightIn(min = 40.dp),
        shape = CircleShape,
        color = Color.Transparent,
        shadowElevation = if (selected) 5.dp else 2.dp,
        border = if (selected) {
            BorderStroke(1.5.dp, RainbowCrystalRimBrush)
        } else {
            BorderStroke(1.dp, Color(0xD9FFFFFF))
        }
    ) {
        Box(
            modifier = Modifier
                .background(if (selected) CrystalGlassActiveSheenBrush else CrystalGlassSheenBrush)
                .padding(horizontal = 15.dp, vertical = 9.dp),
            contentAlignment = Alignment.Center
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                leadingIcon?.invoke()
                Text(
                    text = label,
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = if (selected) FontWeight.Bold else FontWeight.SemiBold,
                    color = textColor,
                    maxLines = 1
                )
            }
        }
    }
}

@Composable
fun CrystalIconButton(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    size: Dp = 48.dp,
    highlighted: Boolean = false,
    content: @Composable () -> Unit
) {
    Surface(
        onClick = onClick,
        modifier = modifier.size(size),
        shape = CircleShape,
        color = Color.Transparent,
        shadowElevation = if (highlighted) 5.dp else 3.dp,
        border = if (highlighted) {
            BorderStroke(1.5.dp, RainbowCrystalRimBrush)
        } else {
            BorderStroke(1.1.dp, Color(0xE6FFFFFF))
        }
    ) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(if (highlighted) CrystalGlassActiveSheenBrush else CrystalGlassSheenBrush),
            contentAlignment = Alignment.Center
        ) {
            content()
        }
    }
}

@Composable
fun RedRoundSubscribeButton(
    isSubscribed: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val activeBrush = Brush.verticalGradient(
        colors = listOf(
            Color(0xFFFF3B5C),
            Color(0xFFE11D48),
            Color(0xFFBE123C)
        )
    )
    val subscribedBrush = Brush.verticalGradient(
        colors = listOf(
            Color(0xFFFFF1F2),
            Color(0xFFFFE4E6)
        )
    )

    Surface(
        onClick = onClick,
        modifier = modifier.heightIn(min = 44.dp),
        shape = CircleShape,
        color = Color.Transparent,
        shadowElevation = if (isSubscribed) 2.dp else 6.dp,
        border = if (isSubscribed) {
            BorderStroke(1.5.dp, Color(0xFFE11D48))
        } else {
            BorderStroke(1.2.dp, Color(0x99FFFFFF))
        }
    ) {
        Box(
            modifier = Modifier
                .background(if (isSubscribed) subscribedBrush else activeBrush)
                .padding(horizontal = 20.dp, vertical = 10.dp),
            contentAlignment = Alignment.Center
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                if (isSubscribed) {
                    Icon(
                        imageVector = Icons.Filled.NotificationsActive,
                        contentDescription = null,
                        tint = Color(0xFFE11D48),
                        modifier = Modifier.size(16.dp)
                    )
                }
                Text(
                    text = if (isSubscribed) "Subscribed" else "Subscribe",
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = FontWeight.ExtraBold,
                    color = if (isSubscribed) Color(0xFFE11D48) else Color.White,
                    maxLines = 1
                )
            }
        }
    }
}

@Composable
fun BrandLogoHeader(
    modifier: Modifier = Modifier
) {
    val theme = LocalGlobalTheme.current
    Row(
        modifier = modifier,
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Box(
            modifier = Modifier
                .size(40.dp)
                .clip(RoundedCornerShape(13.dp))
                .background(Color(0xFFF8FAFC))
                .border(1.5.dp, RainbowCrystalRimBrush, RoundedCornerShape(13.dp)),
            contentAlignment = Alignment.Center
        ) {
            Image(
                painter = painterResource(id = R.drawable.rainbow_crystal_icon_1797336908727),
                contentDescription = "BananaPlay rainbow crystal emblem",
                contentScale = ContentScale.Crop,
                modifier = Modifier
                    .fillMaxSize()
                    .clip(RoundedCornerShape(12.dp))
            )
        }
        Column {
            Text(
                text = "BananaPlay",
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.ExtraBold,
                color = theme.textPrimary
            )
            Text(
                text = "CRYSTAL CINEMA",
                style = MaterialTheme.typography.labelSmall,
                color = theme.accentPrimary,
                fontWeight = FontWeight.Bold
            )
        }
    }
}

@Composable
fun CosmicVisualizerCanvas(
    isPlaying: Boolean,
    preset: AcousticPreset,
    modifier: Modifier = Modifier
) {
    val theme = LocalGlobalTheme.current
    val transition = rememberInfiniteTransition(label = "crystal_bars")
    val phase by transition.animateFloat(
        initialValue = 0f,
        targetValue = (2f * PI).toFloat(),
        animationSpec = infiniteRepeatable(
            animation = tween(
                durationMillis = (2600 / preset.orbitSpeed.coerceAtLeast(0.4f)).toInt(),
                easing = LinearEasing
            ),
            repeatMode = RepeatMode.Restart
        ),
        label = "visualizer_phase"
    )

    Canvas(modifier = modifier) {
        val barCount = preset.barWeights.size.coerceAtLeast(12)
        val gap = 4.dp.toPx()
        val barWidth = ((size.width - gap * (barCount - 1)) / barCount).coerceAtLeast(3f)

        for (i in 0 until barCount) {
            val weight = preset.barWeights[i % preset.barWeights.size]
            val wave = if (isPlaying) {
                0.35f + 0.65f * ((sin(phase + i * 0.55f) + 1f) * 0.5f)
            } else {
                0.18f
            }
            val barH = (size.height * wave * weight * 0.85f).coerceIn(size.height * 0.10f, size.height)
            val x = i * (barWidth + gap)
            val top = size.height - barH

            drawRoundRect(
                brush = Brush.verticalGradient(
                    colors = listOf(theme.accentPrimary, theme.accentSecondary)
                ),
                topLeft = Offset(x, top),
                size = Size(barWidth, barH),
                cornerRadius = CornerRadius(barWidth / 2f, barWidth / 2f)
            )
        }
    }
}

@Composable
fun VideoFeedCard(
    video: VideoItem,
    progress: WatchProgressEntry?,
    inQueue: Boolean,
    onPlay: () -> Unit,
    onToggleQueue: () -> Unit,
    modifier: Modifier = Modifier
) {
    val theme = LocalGlobalTheme.current
    val context = LocalContext.current
    val imageRequest = remember(video.thumbnail) {
        ImageRequest.Builder(context)
            .data(video.thumbnail)
            .memoryCachePolicy(CachePolicy.ENABLED)
            .diskCachePolicy(CachePolicy.ENABLED)
            .crossfade(false)
            .build()
    }

    Surface(
        modifier = modifier
            .fillMaxWidth()
            .testTag("video_card_${video.id}")
            .clickable(onClick = onPlay),
        shape = RoundedCornerShape(24.dp),
        color = Color.Transparent,
        shadowElevation = 4.dp,
        border = BorderStroke(1.2.dp, Color(0xE6FFFFFF))
    ) {
        Column(modifier = Modifier.background(CrystalGlassSheenBrush)) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .aspectRatio(16f / 9f)
                    .padding(6.dp)
                    .clip(RoundedCornerShape(18.dp))
                    .background(Color(0xFFF1F5F9))
            ) {
                AsyncImage(
                    model = imageRequest,
                    contentDescription = video.title,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.fillMaxSize()
                )

                // Duration or LIVE Crystal Pill
                Surface(
                    modifier = Modifier
                        .align(Alignment.BottomEnd)
                        .padding(10.dp),
                    shape = CircleShape,
                    color = if (video.isLive) Color(0xE6E11D48) else Color(0xCC0F172A),
                    border = BorderStroke(0.8.dp, Color(0x66FFFFFF))
                ) {
                    Text(
                        text = video.duration,
                        style = MaterialTheme.typography.labelSmall,
                        color = Color.White,
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier.padding(horizontal = 9.dp, vertical = 3.dp)
                    )
                }

                // Resume progress indicator bar
                if (progress != null && progress.durationSec > 10L) {
                    val ratio = (progress.currentSec.toFloat() / progress.durationSec.toFloat()).coerceIn(0.03f, 1f)
                    Box(
                        modifier = Modifier
                            .align(Alignment.BottomStart)
                            .fillMaxWidth()
                            .height(4.dp)
                            .background(Color.White.copy(alpha = 0.4f))
                    ) {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth(ratio)
                                .height(4.dp)
                                .background(RainbowCrystalRimBrush)
                        )
                    }
                }
            }

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(start = 12.dp, end = 10.dp, top = 6.dp, bottom = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                // Channel Avatar with Crystal Rim
                Box(
                    modifier = Modifier
                        .size(40.dp)
                        .clip(CircleShape)
                        .background(Color(video.channelAccentHex))
                        .border(1.2.dp, Color(0xCCFFFFFF), CircleShape),
                    contentAlignment = Alignment.Center
                ) {
                    if (!video.channelAvatar.isNullOrBlank()) {
                        AsyncImage(
                            model = video.channelAvatar,
                            contentDescription = video.channel,
                            contentScale = ContentScale.Crop,
                            modifier = Modifier.fillMaxSize()
                        )
                    } else {
                        Text(
                            text = video.channelInitials,
                            style = MaterialTheme.typography.labelMedium,
                            color = Color.White,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }

                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = video.title,
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold,
                        color = theme.textPrimary,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis
                    )
                    Spacer(Modifier.height(3.dp))
                    Text(
                        text = "${video.channel} · ${video.views} · ${video.publishedAt}",
                        style = MaterialTheme.typography.bodySmall,
                        color = theme.textSecondary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }

                CrystalIconButton(
                    onClick = onToggleQueue,
                    size = 42.dp,
                    highlighted = inQueue,
                    modifier = Modifier.testTag("queue_btn_${video.id}")
                ) {
                    Icon(
                        imageVector = if (inQueue) Icons.Filled.Check else Icons.AutoMirrored.Filled.PlaylistAdd,
                        contentDescription = if (inQueue) "Remove from queue" else "Add to watch later",
                        tint = if (inQueue) theme.accentPrimary else theme.textSecondary,
                        modifier = Modifier.size(20.dp)
                    )
                }
            }
        }
    }
}
