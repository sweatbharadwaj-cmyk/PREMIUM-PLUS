package com.example.model

import android.media.audiofx.PresetReverb
import androidx.compose.runtime.Immutable

@Immutable
data class AcousticPreset(
    val id: String,
    val shortLabel: String,
    val label: String,
    val tagline: String,
    val barWeights: List<Float>,
    val orbitSpeed: Float,
    val bassPulseStrength: Float,
    val bassBoostStrength: Short, // 0..1000 for Android BassBoost
    val virtualizerStrength: Short, // 0..1000 for Android Virtualizer
    val reverbPreset: Short, // PresetReverb.PRESET_*
    val enable8DPanning: Boolean,
    val eqBandsMb: List<Short> // 5-band millibel offsets (-1500..1500)
)

object AcousticPresets {
    val ALL: List<AcousticPreset> = listOf(
        AcousticPreset(
            id = "8D Audio",
            shortLabel = "8D",
            label = "8D Audio",
            tagline = "Real 360° Stereo Panning",
            barWeights = listOf(0.85f, 0.90f, 0.96f, 1.0f, 0.98f, 0.92f, 0.88f, 0.94f, 1.0f, 0.98f, 0.98f, 1.0f, 0.94f, 0.88f, 0.92f, 0.98f, 1.0f, 0.96f, 0.90f, 0.85f),
            orbitSpeed = 0.22f,
            bassPulseStrength = 0.85f,
            bassBoostStrength = 450,
            virtualizerStrength = 750,
            reverbPreset = PresetReverb.PRESET_MEDIUMHALL,
            enable8DPanning = true,
            eqBandsMb = listOf(300, 150, 200, 350, 400)
        ),
        AcousticPreset(
            id = "Bass Boost",
            shortLabel = "BASS",
            label = "Deep Bass",
            tagline = "Sub-Bass Punch +12dB",
            barWeights = listOf(1.35f, 1.32f, 1.28f, 1.18f, 1.08f, 0.92f, 0.78f, 0.72f, 0.68f, 0.64f, 0.64f, 0.68f, 0.72f, 0.78f, 0.92f, 1.08f, 1.18f, 1.28f, 1.32f, 1.35f),
            orbitSpeed = 0.0f,
            bassPulseStrength = 1.45f,
            bassBoostStrength = 850,
            virtualizerStrength = 250,
            reverbPreset = PresetReverb.PRESET_NONE,
            enable8DPanning = false,
            eqBandsMb = listOf(900, 600, 100, 50, 150)
        ),
        AcousticPreset(
            id = "3D Spatial",
            shortLabel = "3D",
            label = "3D Spatial",
            tagline = "Virtualizer Stage Widening",
            barWeights = listOf(0.9f, 0.96f, 1.05f, 1.1f, 1.04f, 0.98f, 1.02f, 1.08f, 1.12f, 1.06f, 1.06f, 1.12f, 1.08f, 1.02f, 0.98f, 1.04f, 1.1f, 1.05f, 0.96f, 0.9f),
            orbitSpeed = 0.0f,
            bassPulseStrength = 1.0f,
            bassBoostStrength = 550,
            virtualizerStrength = 950,
            reverbPreset = PresetReverb.PRESET_SMALLROOM,
            enable8DPanning = false,
            eqBandsMb = listOf(400, 200, 300, 450, 500)
        ),
        AcousticPreset(
            id = "Studio",
            shortLabel = "HD",
            label = "Studio HD",
            tagline = "Mastering Reference Flat",
            barWeights = listOf(0.85f, 0.88f, 0.92f, 0.95f, 0.96f, 0.98f, 1.0f, 1.02f, 1.04f, 1.05f, 1.05f, 1.04f, 1.02f, 1.0f, 0.98f, 0.96f, 0.95f, 0.92f, 0.88f, 0.85f),
            orbitSpeed = 0.0f,
            bassPulseStrength = 0.55f,
            bassBoostStrength = 0,
            virtualizerStrength = 0,
            reverbPreset = PresetReverb.PRESET_NONE,
            enable8DPanning = false,
            eqBandsMb = listOf(0, 0, 0, 0, 0)
        ),
        AcousticPreset(
            id = "Concert",
            shortLabel = "HALL",
            label = "Concert",
            tagline = "Grand Arena Reverb",
            barWeights = listOf(1.12f, 1.08f, 1.0f, 0.94f, 0.98f, 1.06f, 1.14f, 1.18f, 1.12f, 1.05f, 1.05f, 1.12f, 1.18f, 1.14f, 1.06f, 0.98f, 0.94f, 1.0f, 1.08f, 1.12f),
            orbitSpeed = 0.0f,
            bassPulseStrength = 1.15f,
            bassBoostStrength = 500,
            virtualizerStrength = 650,
            reverbPreset = PresetReverb.PRESET_LARGEHALL,
            enable8DPanning = false,
            eqBandsMb = listOf(500, 250, 100, 400, 550)
        ),
        AcousticPreset(
            id = "Vocal",
            shortLabel = "VOX",
            label = "Vocal",
            tagline = "Crystal Voice · News & Bhakti",
            barWeights = listOf(0.55f, 0.62f, 0.72f, 0.85f, 1.02f, 1.16f, 1.24f, 1.28f, 1.22f, 1.15f, 1.15f, 1.22f, 1.28f, 1.24f, 1.16f, 1.02f, 0.85f, 0.72f, 0.62f, 0.55f),
            orbitSpeed = 0.0f,
            bassPulseStrength = 0.45f,
            bassBoostStrength = 100,
            virtualizerStrength = 200,
            reverbPreset = PresetReverb.PRESET_NONE,
            enable8DPanning = false,
            eqBandsMb = listOf(-200, 100, 650, 500, 200)
        ),
        AcousticPreset(
            id = "Cinema",
            shortLabel = "CIN",
            label = "Cinema Wide",
            tagline = "Surround Stage & Deep Lows",
            barWeights = listOf(1.18f, 1.12f, 1.04f, 0.98f, 1.02f, 1.1f, 1.14f, 1.12f, 1.08f, 1.05f, 1.05f, 1.08f, 1.12f, 1.14f, 1.1f, 1.02f, 0.98f, 1.04f, 1.12f, 1.18f),
            orbitSpeed = 0.0f,
            bassPulseStrength = 1.18f,
            bassBoostStrength = 600,
            virtualizerStrength = 850,
            reverbPreset = PresetReverb.PRESET_MEDIUMHALL,
            enable8DPanning = false,
            eqBandsMb = listOf(600, 300, 200, 450, 600)
        ),
        AcousticPreset(
            id = "Club",
            shortLabel = "CLUB",
            label = "Club DJ",
            tagline = "Punchy Kick & Party Energy",
            barWeights = listOf(1.3f, 1.26f, 1.15f, 0.96f, 0.86f, 0.9f, 1.04f, 1.16f, 1.22f, 1.18f, 1.18f, 1.22f, 1.16f, 1.04f, 0.9f, 0.86f, 0.96f, 1.15f, 1.26f, 1.3f),
            orbitSpeed = 0.0f,
            bassPulseStrength = 1.35f,
            bassBoostStrength = 800,
            virtualizerStrength = 550,
            reverbPreset = PresetReverb.PRESET_LARGEROOM,
            enable8DPanning = false,
            eqBandsMb = listOf(800, 500, 0, 350, 500)
        ),
        AcousticPreset(
            id = "Lo-Fi",
            shortLabel = "LOFI",
            label = "Lo-Fi",
            tagline = "Warm Vintage Vinyl Room",
            barWeights = listOf(1.06f, 1.08f, 1.04f, 0.98f, 0.94f, 0.88f, 0.8f, 0.72f, 0.64f, 0.58f, 0.58f, 0.64f, 0.72f, 0.8f, 0.88f, 0.94f, 0.98f, 1.04f, 1.08f, 1.06f),
            orbitSpeed = 0.0f,
            bassPulseStrength = 0.85f,
            bassBoostStrength = 350,
            virtualizerStrength = 350,
            reverbPreset = PresetReverb.PRESET_SMALLROOM,
            enable8DPanning = false,
            eqBandsMb = listOf(350, 300, 100, -250, -450)
        ),
        AcousticPreset(
            id = "Night",
            shortLabel = "SOFT",
            label = "Night",
            tagline = "Gentle Late-Night Listening",
            barWeights = listOf(0.78f, 0.82f, 0.86f, 0.9f, 0.92f, 0.94f, 0.9f, 0.84f, 0.78f, 0.72f, 0.72f, 0.78f, 0.84f, 0.9f, 0.94f, 0.92f, 0.9f, 0.86f, 0.82f, 0.78f),
            orbitSpeed = 0.0f,
            bassPulseStrength = 0.5f,
            bassBoostStrength = 100,
            virtualizerStrength = 150,
            reverbPreset = PresetReverb.PRESET_NONE,
            enable8DPanning = false,
            eqBandsMb = listOf(-150, 0, 200, -100, -300)
        ),
        AcousticPreset(
            id = "Treble",
            shortLabel = "HI+",
            label = "Treble",
            tagline = "Sparkling Ghazal & Acoustic Detail",
            barWeights = listOf(0.68f, 0.72f, 0.78f, 0.86f, 0.96f, 1.08f, 1.18f, 1.26f, 1.3f, 1.32f, 1.32f, 1.3f, 1.26f, 1.18f, 1.08f, 0.96f, 0.86f, 0.78f, 0.72f, 0.68f),
            orbitSpeed = 0.0f,
            bassPulseStrength = 0.6f,
            bassBoostStrength = 150,
            virtualizerStrength = 400,
            reverbPreset = PresetReverb.PRESET_NONE,
            enable8DPanning = false,
            eqBandsMb = listOf(-100, 50, 200, 650, 850)
        ),
        AcousticPreset(
            id = "Car",
            shortLabel = "CAR",
            label = "Car FX",
            tagline = "Road-Noise Cutting Bass & Clarity",
            barWeights = listOf(1.24f, 1.2f, 1.1f, 1.02f, 1.05f, 1.12f, 1.14f, 1.08f, 1.04f, 1.0f, 1.0f, 1.04f, 1.08f, 1.14f, 1.12f, 1.05f, 1.02f, 1.1f, 1.2f, 1.24f),
            orbitSpeed = 0.0f,
            bassPulseStrength = 1.25f,
            bassBoostStrength = 700,
            virtualizerStrength = 350,
            reverbPreset = PresetReverb.PRESET_NONE,
            enable8DPanning = false,
            eqBandsMb = listOf(700, 400, 250, 400, 550)
        )
    )

    fun byId(id: String): AcousticPreset = ALL.firstOrNull { it.id == id } ?: ALL.first()
}
