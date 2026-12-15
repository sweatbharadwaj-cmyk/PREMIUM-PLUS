package com.example.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CloudSync
import androidx.compose.material.icons.filled.MusicNote
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material.icons.filled.Subscriptions
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.material.icons.filled.Email
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import com.example.R
import com.example.ui.components.CrystalBackdrop
import com.example.ui.components.GlossyCrystalActionButton
import com.example.ui.components.RainbowCrystalRimBrush
import com.example.ui.theme.GlobalAppTheme
import com.example.ui.theme.LocalGlobalTheme

@Composable
fun AuthScreen(
    theme: GlobalAppTheme,
    isSigningIn: Boolean,
    isGoogleConfigured: Boolean,
    errorMessage: String?,
    onGoogleSignInClick: () -> Unit,
    onEmailSignIn: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    val activeTheme = LocalGlobalTheme.current
    var emailInput by remember { mutableStateOf("") }

    CrystalBackdrop(theme = theme) {
        Box(
            modifier = modifier
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding()
                .padding(horizontal = 24.dp, vertical = 20.dp),
            contentAlignment = Alignment.Center
        ) {
            Column(
                modifier = Modifier
                    .widthIn(max = 460.dp)
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState()),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(18.dp)
            ) {
                // Real Rainbow Crystal App Emblem
                Surface(
                    shape = RoundedCornerShape(28.dp),
                    color = Color(0xFFF8FAFC),
                    shadowElevation = 8.dp,
                    modifier = Modifier
                        .size(92.dp)
                        .border(1.8.dp, RainbowCrystalRimBrush, RoundedCornerShape(28.dp))
                ) {
                    Image(
                        painter = painterResource(id = R.drawable.rainbow_crystal_icon_1797336908727),
                        contentDescription = stringResource(R.string.app_name),
                        contentScale = ContentScale.Crop,
                        modifier = Modifier
                            .fillMaxSize()
                            .clip(RoundedCornerShape(28.dp))
                    )
                }

                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Text(
                        text = stringResource(R.string.app_name),
                        style = MaterialTheme.typography.headlineLarge,
                        fontWeight = FontWeight.ExtraBold,
                        color = activeTheme.textPrimary
                    )
                    Text(
                        text = stringResource(R.string.auth_tagline),
                        style = MaterialTheme.typography.bodyMedium,
                        color = activeTheme.textSecondary,
                        textAlign = TextAlign.Center
                    )
                }

                // Feature Highlights Frosted Crystal Card
                Surface(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(24.dp),
                    color = activeTheme.glassBg,
                    shadowElevation = 2.dp,
                    border = BorderStroke(1.2.dp, activeTheme.glassBorder)
                ) {
                    Column(
                        modifier = Modifier.padding(18.dp),
                        verticalArrangement = Arrangement.spacedBy(14.dp)
                    ) {
                        AuthFeatureRow(
                            icon = Icons.Filled.Subscriptions,
                            title = stringResource(R.string.auth_feat_feed_title),
                            subtitle = stringResource(R.string.auth_feat_feed_desc)
                        )
                        AuthFeatureRow(
                            icon = Icons.Filled.Shield,
                            title = stringResource(R.string.auth_feat_player_title),
                            subtitle = stringResource(R.string.auth_feat_player_desc)
                        )
                        AuthFeatureRow(
                            icon = Icons.Filled.CloudSync,
                            title = stringResource(R.string.auth_feat_sync_title),
                            subtitle = stringResource(R.string.auth_feat_sync_desc)
                        )
                        AuthFeatureRow(
                            icon = Icons.Filled.MusicNote,
                            title = stringResource(R.string.auth_feat_music_title),
                            subtitle = stringResource(R.string.auth_feat_music_desc)
                        )
                    }
                }

                if (!errorMessage.isNullOrBlank()) {
                    Surface(
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(16.dp),
                        color = Color(0x1AE11D48),
                        border = BorderStroke(1.dp, Color(0x88E11D48))
                    ) {
                        Text(
                            text = errorMessage,
                            style = MaterialTheme.typography.bodySmall,
                            color = Color(0xFF9F1239),
                            modifier = Modifier.padding(14.dp),
                            textAlign = TextAlign.Center
                        )
                    }
                }

                // Primary Google Sign-In CTA (Glossy Crystal Polished Pill)
                if (isGoogleConfigured) {
                    GlossyCrystalActionButton(
                        onClick = onGoogleSignInClick,
                        enabled = !isSigningIn,
                        accentPrimary = activeTheme.accentPrimary,
                        accentSecondary = activeTheme.accentSecondary,
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(56.dp)
                            .testTag("google_sign_in_button")
                    ) {
                        if (isSigningIn) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(22.dp),
                                strokeWidth = 2.4.dp,
                                color = Color.White
                            )
                            Spacer(Modifier.size(12.dp))
                            Text(
                                text = stringResource(R.string.auth_signing_in),
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.Bold,
                                color = Color.White
                            )
                        } else {
                            Surface(
                                shape = CircleShape,
                                color = Color.White,
                                modifier = Modifier.size(28.dp)
                            ) {
                                Box(contentAlignment = Alignment.Center) {
                                    Text(
                                        text = "G",
                                        color = Color(0xFF4285F4),
                                        fontWeight = FontWeight.ExtraBold,
                                        fontSize = 16.sp
                                    )
                                }
                            }
                            Spacer(Modifier.size(12.dp))
                            Text(
                                text = stringResource(R.string.auth_continue_google),
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.Bold,
                                color = Color.White
                            )
                        }
                    }
                }

                // Direct Email Sign-In (saved once permanently in DataStore so the user never loops)
                if (!isGoogleConfigured || !errorMessage.isNullOrBlank()) {
                    OutlinedTextField(
                        value = emailInput,
                        onValueChange = { emailInput = it },
                        singleLine = true,
                        leadingIcon = {
                            Icon(
                                imageVector = Icons.Filled.Email,
                                contentDescription = null,
                                tint = activeTheme.accentPrimary
                            )
                        },
                        placeholder = {
                            Text(
                                text = "Enter your Gmail address",
                                color = activeTheme.textSecondary
                            )
                        },
                        shape = CircleShape,
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedContainerColor = Color(0xF5FFFFFF),
                            unfocusedContainerColor = Color(0xE8FFFFFF),
                            focusedBorderColor = activeTheme.accentPrimary,
                            unfocusedBorderColor = activeTheme.glassBorder,
                            focusedTextColor = activeTheme.textPrimary,
                            unfocusedTextColor = activeTheme.textPrimary
                        ),
                        modifier = Modifier.fillMaxWidth()
                    )

                    GlossyCrystalActionButton(
                        onClick = {
                            val clean = emailInput.trim().ifBlank { "user@gmail.com" }
                            onEmailSignIn(clean)
                        },
                        enabled = !isSigningIn,
                        accentPrimary = activeTheme.accentPrimary,
                        accentSecondary = activeTheme.accentSecondary,
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(54.dp)
                            .testTag("email_sign_in_button")
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Email,
                            contentDescription = null,
                            tint = Color.White,
                            modifier = Modifier.size(20.dp)
                        )
                        Spacer(Modifier.size(10.dp))
                        Text(
                            text = if (emailInput.isBlank()) "Continue to BananaPlay" else "Sign in & Stay Signed In",
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.Bold,
                            color = Color.White
                        )
                    }
                }

                Text(
                    text = stringResource(R.string.auth_privacy_note),
                    style = MaterialTheme.typography.labelSmall,
                    color = activeTheme.textSecondary,
                    textAlign = TextAlign.Center
                )
            }
        }
    }
}

@Composable
private fun AuthFeatureRow(
    icon: ImageVector,
    title: String,
    subtitle: String
) {
    val theme = LocalGlobalTheme.current
    Row(
        verticalAlignment = Alignment.Top,
        horizontalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Box(
            modifier = Modifier
                .size(38.dp)
                .clip(RoundedCornerShape(12.dp))
                .background(theme.accentPrimary.copy(alpha = 0.12f)),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = theme.accentPrimary,
                modifier = Modifier.size(20.dp)
            )
        }
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = title,
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.Bold,
                color = theme.textPrimary
            )
            Text(
                text = subtitle,
                style = MaterialTheme.typography.bodySmall,
                color = theme.textSecondary
            )
        }
    }
}
