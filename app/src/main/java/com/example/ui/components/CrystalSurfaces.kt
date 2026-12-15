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
import androidx.compose.foundation.layout.BoxScope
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
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp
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

/**
 * Rich jewel-polish vertical gradient inspired by high-gloss 3D crystal pills.
 */
fun glossyJewelBaseBrush(accentPrimary: Color, accentSecondary: Color): Brush {
    val topGlow = lerp(accentPrimary, Color.White, 0.14f)
    val midJewel = lerp(accentPrimary, Color(0xFF2B061E), 0.28f)
    val deepBase = lerp(accentSecondary, Color(0xFF1B0314), 0.56f)
    val bottomBounce = lerp(accentPrimary, Color(0xFF3A0828), 0.36f)
    return Brush.verticalGradient(
        colorStops = arrayOf(
            0.00f to topGlow,
            0.46f to midJewel,
            0.55f to deepBase,
            1.00f to bottomBounce
        )
    )
}

/**
 * Frosted satin-jewel glass gradient for unselected glossy pills and 360-degree circles.
 */
fun glossyFrostedPillBrush(accentPrimary: Color, accentSecondary: Color): Brush {
    val top = Color(0xFCFFFFFF)
    val mid = lerp(Color(0xFFF6F2F8), accentPrimary, 0.14f)
    val lower = lerp(Color(0xFFEDE6F2), accentSecondary, 0.18f)
    return Brush.verticalGradient(
        colorStops = arrayOf(
            0.00f to top,
            0.48f to mid,
            0.55f to lower,
            1.00f to lerp(Color(0xFFF8F4FA), accentPrimary, 0.12f)
        )
    )
}

/**
 * Draws the signature curved glossy upper glass highlight dome + crisp bottom specular reflection
 * matching the polished crystal pill aesthetic.
 */
fun Modifier.glossyCrystalPolishOverlay(
    isSelected: Boolean,
    isCircle: Boolean = false
): Modifier = this.drawWithContent {
    val insetX = if (isCircle) size.width * 0.10f else 3.5.dp.toPx()
    val insetTop = if (isCircle) size.height * 0.06f else 2.2.dp.toPx()
    val domeWidth = (size.width - insetX * 2f).coerceAtLeast(1f)
    val domeHeight = (size.height * (if (isCircle) 0.46f else 0.50f)).coerceAtLeast(1f)
    val corner = if (isCircle) domeWidth / 2f else domeHeight / 2f

    // Curved top specular glass reflection dome
    drawRoundRect(
        brush = Brush.verticalGradient(
            colors = if (isSelected) {
                listOf(
                    Color.White.copy(alpha = 0.66f),
                    Color.White.copy(alpha = 0.28f),
                    Color.White.copy(alpha = 0.04f)
                )
            } else {
                listOf(
                    Color.White.copy(alpha = 0.92f),
                    Color.White.copy(alpha = 0.44f),
                    Color.White.copy(alpha = 0.04f)
                )
            },
            startY = insetTop,
            endY = insetTop + domeHeight
        ),
        topLeft = Offset(insetX, insetTop),
        size = Size(domeWidth, domeHeight),
        cornerRadius = CornerRadius(corner, corner)
    )

    // Bottom horizontal specular rim reflection
    val bottomGleamHeight = 2.6.dp.toPx()
    drawRoundRect(
        brush = Brush.horizontalGradient(
            colors = listOf(
                Color.Transparent,
                Color.White.copy(alpha = if (isSelected) 0.52f else 0.72f),
                Color.Transparent
            )
        ),
        topLeft = Offset(insetX * 1.4f, size.height - bottomGleamHeight - 1.5.dp.toPx()),
        size = Size((size.width - insetX * 2.8f).coerceAtLeast(1f), bottomGleamHeight),
        cornerRadius = CornerRadius(bottomGleamHeight, bottomGleamHeight)
    )

    // Draw button label & icon crisp on top of the specular polish
    drawContent()
}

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
    enabled: Boolean = true,
    showDiamondsWhenSelected: Boolean = false,
    leadingIcon: @Composable (() -> Unit)? = null
) {
    val theme = LocalGlobalTheme.current
    val textColor by animateColorAsState(
        targetValue = if (selected) Color.White else theme.textPrimary,
        label = "pill_text"
    )
    val bgBrush = if (selected) {
        glossyJewelBaseBrush(theme.accentPrimary, theme.accentSecondary)
    } else {
        glossyFrostedPillBrush(theme.accentPrimary, theme.accentSecondary)
    }
    val borderBrush = if (selected) {
        Brush.verticalGradient(listOf(Color(0xFFFFFFFF), Color(0xE8FFFFFF), Color(0xFFFFFFFF)))
    } else {
        Brush.verticalGradient(
            listOf(
                Color(0xFFFFFFFF),
                theme.accentPrimary.copy(alpha = 0.34f),
                Color(0xF5FFFFFF)
            )
        )
    }

    Surface(
        onClick = onClick,
        enabled = enabled,
        modifier = modifier.heightIn(min = 42.dp),
        shape = CircleShape,
        color = Color.Transparent,
        shadowElevation = if (selected) 7.dp else 4.dp,
        border = BorderStroke(1.5.dp, borderBrush)
    ) {
        Box(
            modifier = Modifier
                .background(bgBrush)
                .glossyCrystalPolishOverlay(isSelected = selected, isCircle = false)
                .padding(horizontal = 16.dp, vertical = 9.dp),
            contentAlignment = Alignment.Center
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                if (leadingIcon != null) {
                    leadingIcon.invoke()
                } else if (selected && showDiamondsWhenSelected) {
                    Text(
                        text = "◆",
                        style = MaterialTheme.typography.labelSmall,
                        color = Color.White.copy(alpha = 0.92f)
                    )
                }
                Text(
                    text = label,
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = FontWeight.Bold,
                    color = textColor,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                if (selected && showDiamondsWhenSelected && leadingIcon == null) {
                    Text(
                        text = "◆",
                        style = MaterialTheme.typography.labelSmall,
                        color = Color.White.copy(alpha = 0.92f)
                    )
                }
            }
        }
    }
}

/**
 * Full-width or primary glossy polished pill CTA button matching the same crystal polish.
 */
@Composable
fun GlossyCrystalActionButton(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    accentPrimary: Color = LocalGlobalTheme.current.accentPrimary,
    accentSecondary: Color = LocalGlobalTheme.current.accentSecondary,
    content: @Composable () -> Unit
) {
    Surface(
        onClick = onClick,
        enabled = enabled,
        modifier = modifier.heightIn(min = 48.dp),
        shape = CircleShape,
        color = Color.Transparent,
        shadowElevation = 7.dp,
        border = BorderStroke(1.6.dp, Color(0xF5FFFFFF))
    ) {
        Box(
            modifier = Modifier
                .background(glossyJewelBaseBrush(accentPrimary, accentSecondary))
                .glossyCrystalPolishOverlay(isSelected = true, isCircle = false)
                .padding(horizontal = 20.dp, vertical = 12.dp),
            contentAlignment = Alignment.Center
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.Center
            ) {
                content()
            }
        }
    }
}

/**
 * 360-degree perfectly round glossy crystal button (1:1 circle) with curved glass specular polish.
 */
@Composable
fun CrystalIconButton(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    size: Dp = 48.dp,
    highlighted: Boolean = false,
    content: @Composable BoxScope.() -> Unit
) {
    val theme = LocalGlobalTheme.current
    val bgBrush = if (highlighted) {
        glossyJewelBaseBrush(theme.accentPrimary, theme.accentSecondary)
    } else {
        glossyFrostedPillBrush(theme.accentPrimary, theme.accentSecondary)
    }
    val borderBrush = if (highlighted) {
        Brush.verticalGradient(listOf(Color.White, Color(0xEBFFFFFF), Color.White))
    } else {
        Brush.verticalGradient(
            listOf(
                Color.White,
                theme.accentPrimary.copy(alpha = 0.32f),
                Color.White
            )
        )
    }

    Surface(
        onClick = onClick,
        modifier = modifier.size(size),
        shape = CircleShape,
        color = Color.Transparent,
        shadowElevation = if (highlighted) 7.dp else 4.dp,
        border = BorderStroke(1.5.dp, borderBrush)
    ) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(bgBrush)
                .glossyCrystalPolishOverlay(isSelected = highlighted, isCircle = true),
            contentAlignment = Alignment.Center,
            content = content
        )
    }
}

@Composable
fun RedRoundSubscribeButton(
    isSubscribed: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val activeBrush = glossyJewelBaseBrush(Color(0xFFFF2449), Color(0xFF9F1239))
    val subscribedBrush = glossyFrostedPillBrush(Color(0xFFE11D48), Color(0xFFFB7185))

    Surface(
        onClick = onClick,
        modifier = modifier.heightIn(min = 44.dp),
        shape = CircleShape,
        color = Color.Transparent,
        shadowElevation = if (isSubscribed) 4.dp else 7.dp,
        border = if (isSubscribed) {
            BorderStroke(1.5.dp, Color(0xFFE11D48))
        } else {
            BorderStroke(1.5.dp, Color(0xF5FFFFFF))
        }
    ) {
        Box(
            modifier = Modifier
                .background(if (isSubscribed) subscribedBrush else activeBrush)
                .glossyCrystalPolishOverlay(isSelected = !isSubscribed, isCircle = false)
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
                .clip(CircleShape)
                .background(Color(0xFFF8FAFC))
                .border(1.5.dp, RainbowCrystalRimBrush, CircleShape),
            contentAlignment = Alignment.Center
        ) {
            Image(
                painter = painterResource(id = R.drawable.rainbow_crystal_icon_1797336908727),
                contentDescription = "BananaPlay rainbow crystal emblem",
                contentScale = ContentScale.Crop,
                modifier = Modifier
                    .fillMaxSize()
                    .clip(CircleShape)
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
                        tint = if (inQueue) Color.White else theme.textSecondary,
                        modifier = Modifier.size(20.dp)
                    )
                }
            }
        }
    }
}
