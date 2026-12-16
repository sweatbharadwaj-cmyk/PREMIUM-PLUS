package com.example.ui.theme

import androidx.compose.runtime.Immutable
import androidx.compose.ui.graphics.Color

@Immutable
data class GlobalAppTheme(
    val id: String,
    val name: String,
    val family: String,
    val isDark: Boolean = false,
    val pageBgStart: Color,
    val pageBgMid: Color,
    val pageBgEnd: Color,
    val accentPrimary: Color,
    val accentSecondary: Color,
    val glassBg: Color,
    val glassBorder: Color,
    val glassActiveBg: Color,
    val glassActiveBorder: Color,
    val textPrimary: Color,
    val textSecondary: Color
) {
    val sheetContainerColor: Color
        get() = if (isDark) Color(0xF50E1424) else Color(0xFCFFFFFF)

    val thumbPlaceholderColor: Color
        get() = if (isDark) Color(0xFF161E31) else Color(0xFFF1F5F9)

    val errorContainerColor: Color
        get() = if (isDark) Color(0x33F43F5E) else Color(0x1AE11D48)

    val errorContentColor: Color
        get() = if (isDark) Color(0xFFFDA4AF) else Color(0xFF9F1239)

    val liveBadgeColor: Color
        get() = if (isDark) Color(0xFF34D399) else Color(0xFF059669)
}

object GlobalThemeCatalog {
    val FAMILIES = listOf("All", "Night", "Prism", "Quartz", "Warm", "Botanical", "Silk")

    val RAINBOW_CRYSTAL = GlobalAppTheme(
        id = "rainbow-crystal",
        name = "Rainbow Crystal",
        family = "Prism",
        pageBgStart = Color(0xFFFDFCFE),
        pageBgMid = Color(0xFFFFFAF7),
        pageBgEnd = Color(0xFFF6FBF9),
        accentPrimary = Color(0xFFE11D48),
        accentSecondary = Color(0xFF9333EA),
        glassBg = Color(0xE6FFFFFF),
        glassBorder = Color(0xF5E9E5F2),
        glassActiveBg = Color(0x22E11D48),
        glassActiveBorder = Color(0xB8E11D48),
        textPrimary = Color(0xFF111827),
        textSecondary = Color(0xFF4B5563)
    )

    val OBSIDIAN_PRISM = GlobalAppTheme(
        id = "night-obsidian-prism",
        name = "Obsidian Prism",
        family = "Night",
        isDark = true,
        pageBgStart = Color(0xFF070912),
        pageBgMid = Color(0xFF0E1324),
        pageBgEnd = Color(0xFF090C18),
        accentPrimary = Color(0xFFF43F5E),
        accentSecondary = Color(0xFFA855F7),
        glassBg = Color(0xDE131A2D),
        glassBorder = Color(0x3DFFFFFF),
        glassActiveBg = Color(0x33F43F5E),
        glassActiveBorder = Color(0xCCF43F5E),
        textPrimary = Color(0xFFF8FAFC),
        textSecondary = Color(0xFFCBD5E1)
    )

    val THEMES: List<GlobalAppTheme> = listOf(
        RAINBOW_CRYSTAL,
        OBSIDIAN_PRISM,
        GlobalAppTheme(
            id = "night-midnight-sapphire",
            name = "Midnight Sapphire",
            family = "Night",
            isDark = true,
            pageBgStart = Color(0xFF050A17),
            pageBgMid = Color(0xFF0B162D),
            pageBgEnd = Color(0xFF060E1F),
            accentPrimary = Color(0xFF38BDF8),
            accentSecondary = Color(0xFF6366F1),
            glassBg = Color(0xDF0F1C36),
            glassBorder = Color(0x40BAE6FD),
            glassActiveBg = Color(0x3338BDF8),
            glassActiveBorder = Color(0xCC38BDF8),
            textPrimary = Color(0xFFF8FAFC),
            textSecondary = Color(0xFFBAE6FD)
        ),
        GlobalAppTheme(
            id = "night-emerald-noir",
            name = "Emerald Night",
            family = "Night",
            isDark = true,
            pageBgStart = Color(0xFF050F0B),
            pageBgMid = Color(0xFF0A1F17),
            pageBgEnd = Color(0xFF06130E),
            accentPrimary = Color(0xFF10B981),
            accentSecondary = Color(0xFF14B8A6),
            glassBg = Color(0xDF0E2119),
            glassBorder = Color(0x40A7F3D0),
            glassActiveBg = Color(0x3310B981),
            glassActiveBorder = Color(0xCC10B981),
            textPrimary = Color(0xFFF0FDF4),
            textSecondary = Color(0xFFA7F3D0)
        ),
        GlobalAppTheme(
            id = "night-crimson-noir",
            name = "Crimson Noir",
            family = "Night",
            isDark = true,
            pageBgStart = Color(0xFF0F060A),
            pageBgMid = Color(0xFF1D0B14),
            pageBgEnd = Color(0xFF11070C),
            accentPrimary = Color(0xFFFB7185),
            accentSecondary = Color(0xFFF59E0B),
            glassBg = Color(0xDF211019),
            glassBorder = Color(0x40FECDD3),
            glassActiveBg = Color(0x33FB7185),
            glassActiveBorder = Color(0xCCFB7185),
            textPrimary = Color(0xFFFFF1F2),
            textSecondary = Color(0xFFFECDD3)
        ),
        GlobalAppTheme(
            id = "night-amethyst-eclipse",
            name = "Amethyst Eclipse",
            family = "Night",
            isDark = true,
            pageBgStart = Color(0xFF090612),
            pageBgMid = Color(0xFF150E29),
            pageBgEnd = Color(0xFF0C0818),
            accentPrimary = Color(0xFFC084FC),
            accentSecondary = Color(0xFFF472B6),
            glassBg = Color(0xDF18112D),
            glassBorder = Color(0x40E9D5FF),
            glassActiveBg = Color(0x33C084FC),
            glassActiveBorder = Color(0xCCC084FC),
            textPrimary = Color(0xFFFAF5FF),
            textSecondary = Color(0xFFE9D5FF)
        ),
        GlobalAppTheme(
            id = "night-amber-void",
            name = "Amber Void",
            family = "Night",
            isDark = true,
            pageBgStart = Color(0xFF0B0805),
            pageBgMid = Color(0xFF1A130B),
            pageBgEnd = Color(0xFF0E0A06),
            accentPrimary = Color(0xFFFBBF24),
            accentSecondary = Color(0xFFF97316),
            glassBg = Color(0xDF1E160E),
            glassBorder = Color(0x40FDE68A),
            glassActiveBg = Color(0x33FBBF24),
            glassActiveBorder = Color(0xCCFBBF24),
            textPrimary = Color(0xFFFFFBEB),
            textSecondary = Color(0xFFFDE68A)
        ),
        GlobalAppTheme(
            id = "prism-diamond-dew",
            name = "Diamond Dew",
            family = "Prism",
            pageBgStart = Color(0xFFFFFFFF),
            pageBgMid = Color(0xFFFAF9FD),
            pageBgEnd = Color(0xFFF8FAF9),
            accentPrimary = Color(0xFF7C3AED),
            accentSecondary = Color(0xFFEC4899),
            glassBg = Color(0xEAFFFFFF),
            glassBorder = Color(0xFFE5E7EB),
            glassActiveBg = Color(0x1F7C3AED),
            glassActiveBorder = Color(0xB37C3AED),
            textPrimary = Color(0xFF111827),
            textSecondary = Color(0xFF4B5563)
        ),
        GlobalAppTheme(
            id = "prism-opal-quartz",
            name = "Opal Quartz",
            family = "Prism",
            pageBgStart = Color(0xFFFFFBF8),
            pageBgMid = Color(0xFFFCF9FF),
            pageBgEnd = Color(0xFFF7FBF8),
            accentPrimary = Color(0xFFD946EF),
            accentSecondary = Color(0xFFF97316),
            glassBg = Color(0xE6FFFFFF),
            glassBorder = Color(0xFFF0E4F7),
            glassActiveBg = Color(0x1FD946EF),
            glassActiveBorder = Color(0xB3D946EF),
            textPrimary = Color(0xFF18181B),
            textSecondary = Color(0xFF52525B)
        ),
        GlobalAppTheme(
            id = "prism-aurora-pearl",
            name = "Aurora Pearl",
            family = "Prism",
            pageBgStart = Color(0xFFFAFDFB),
            pageBgMid = Color(0xFFFFFBF9),
            pageBgEnd = Color(0xFFFBF8FE),
            accentPrimary = Color(0xFF059669),
            accentSecondary = Color(0xFFDB2777),
            glassBg = Color(0xE8FFFFFF),
            glassBorder = Color(0xFFE2EDE8),
            glassActiveBg = Color(0x1F059669),
            glassActiveBorder = Color(0xB3059669),
            textPrimary = Color(0xFF111827),
            textSecondary = Color(0xFF4B5563)
        ),
        GlobalAppTheme(
            id = "quartz-rose-quartz",
            name = "Rose Quartz",
            family = "Quartz",
            pageBgStart = Color(0xFFFFF9FA),
            pageBgMid = Color(0xFFFFF5F7),
            pageBgEnd = Color(0xFFFFFBFC),
            accentPrimary = Color(0xFFE11D48),
            accentSecondary = Color(0xFFFB7185),
            glassBg = Color(0xE8FFFFFF),
            glassBorder = Color(0xFFFADAE2),
            glassActiveBg = Color(0x20E11D48),
            glassActiveBorder = Color(0xB8E11D48),
            textPrimary = Color(0xFF1F1218),
            textSecondary = Color(0xFF6B4E57)
        ),
        GlobalAppTheme(
            id = "quartz-blush-pearl",
            name = "Blush Pearl",
            family = "Quartz",
            pageBgStart = Color(0xFFFFFAF9),
            pageBgMid = Color(0xFFFDF4F8),
            pageBgEnd = Color(0xFFFFFFFF),
            accentPrimary = Color(0xFFDB2777),
            accentSecondary = Color(0xFFF43F5E),
            glassBg = Color(0xEAFFFFFF),
            glassBorder = Color(0xFFF5DDE8),
            glassActiveBg = Color(0x1FDB2777),
            glassActiveBorder = Color(0xB3DB2777),
            textPrimary = Color(0xFF1F1620),
            textSecondary = Color(0xFF645063)
        ),
        GlobalAppTheme(
            id = "quartz-champagne-crystal",
            name = "Champagne Crystal",
            family = "Quartz",
            pageBgStart = Color(0xFFFFFCF7),
            pageBgMid = Color(0xFFFFF7EC),
            pageBgEnd = Color(0xFFFFFDF9),
            accentPrimary = Color(0xFFB45309),
            accentSecondary = Color(0xFFE11D48),
            glassBg = Color(0xE8FFFFFF),
            glassBorder = Color(0xFFF3E5D0),
            glassActiveBg = Color(0x1FB45309),
            glassActiveBorder = Color(0xB3B45309),
            textPrimary = Color(0xFF1C1917),
            textSecondary = Color(0xFF57534E)
        ),
        GlobalAppTheme(
            id = "quartz-orchid-glass",
            name = "Orchid Glass",
            family = "Quartz",
            pageBgStart = Color(0xFFFDFBFF),
            pageBgMid = Color(0xFFF8F2FF),
            pageBgEnd = Color(0xFFFFFAFD),
            accentPrimary = Color(0xFF9333EA),
            accentSecondary = Color(0xFFEC4899),
            glassBg = Color(0xEAFFFFFF),
            glassBorder = Color(0xFFEBDDF9),
            glassActiveBg = Color(0x1F9333EA),
            glassActiveBorder = Color(0xB39333EA),
            textPrimary = Color(0xFF1A1424),
            textSecondary = Color(0xFF5B4E70)
        ),
        GlobalAppTheme(
            id = "warm-solar-amber",
            name = "Solar Amber",
            family = "Warm",
            pageBgStart = Color(0xFFFFFDF5),
            pageBgMid = Color(0xFFFFF8E6),
            pageBgEnd = Color(0xFFFFFCF2),
            accentPrimary = Color(0xFFD97706),
            accentSecondary = Color(0xFFEA580C),
            glassBg = Color(0xE8FFFFFF),
            glassBorder = Color(0xFFF5E6C4),
            glassActiveBg = Color(0x22D97706),
            glassActiveBorder = Color(0xB8D97706),
            textPrimary = Color(0xFF1C1917),
            textSecondary = Color(0xFF57534E)
        ),
        GlobalAppTheme(
            id = "warm-coral-crystal",
            name = "Coral Crystal",
            family = "Warm",
            pageBgStart = Color(0xFFFFFAF7),
            pageBgMid = Color(0xFFFFF2EC),
            pageBgEnd = Color(0xFFFFFBF8),
            accentPrimary = Color(0xFFEA580C),
            accentSecondary = Color(0xFFE11D48),
            glassBg = Color(0xE8FFFFFF),
            glassBorder = Color(0xFFF9E0D4),
            glassActiveBg = Color(0x1FEA580C),
            glassActiveBorder = Color(0xB3EA580C),
            textPrimary = Color(0xFF1F1612),
            textSecondary = Color(0xFF665147)
        ),
        GlobalAppTheme(
            id = "warm-honey-quartz",
            name = "Honey Quartz",
            family = "Warm",
            pageBgStart = Color(0xFFFFFEF8),
            pageBgMid = Color(0xFFFEF7E4),
            pageBgEnd = Color(0xFFFFFDF6),
            accentPrimary = Color(0xFFCA8A04),
            accentSecondary = Color(0xFFD97706),
            glassBg = Color(0xEAFFFFFF),
            glassBorder = Color(0xFFF1E5BF),
            glassActiveBg = Color(0x20CA8A04),
            glassActiveBorder = Color(0xB3CA8A04),
            textPrimary = Color(0xFF1C1917),
            textSecondary = Color(0xFF57534E)
        ),
        GlobalAppTheme(
            id = "botanical-mint-crystal",
            name = "Mint Crystal",
            family = "Botanical",
            pageBgStart = Color(0xFFF8FDFA),
            pageBgMid = Color(0xFFF0FAF5),
            pageBgEnd = Color(0xFFFAFEFC),
            accentPrimary = Color(0xFF059669),
            accentSecondary = Color(0xFF0D9488),
            glassBg = Color(0xEAFFFFFF),
            glassBorder = Color(0xFFD5EFE3),
            glassActiveBg = Color(0x1F059669),
            glassActiveBorder = Color(0xB3059669),
            textPrimary = Color(0xFF0F1F18),
            textSecondary = Color(0xFF476256)
        ),
        GlobalAppTheme(
            id = "botanical-jade-dew",
            name = "Jade Dew",
            family = "Botanical",
            pageBgStart = Color(0xFFF7FCFA),
            pageBgMid = Color(0xFFEDF9F4),
            pageBgEnd = Color(0xFFFFFFFF),
            accentPrimary = Color(0xFF0D9488),
            accentSecondary = Color(0xFF10B981),
            glassBg = Color(0xEAFFFFFF),
            glassBorder = Color(0xFFD1ECE5),
            glassActiveBg = Color(0x1F0D9488),
            glassActiveBorder = Color(0xB30D9488),
            textPrimary = Color(0xFF10201E),
            textSecondary = Color(0xFF4A6360)
        ),
        GlobalAppTheme(
            id = "botanical-sage-quartz",
            name = "Sage Quartz",
            family = "Botanical",
            pageBgStart = Color(0xFFFAFDF9),
            pageBgMid = Color(0xFFF3F8F1),
            pageBgEnd = Color(0xFFFCFEFB),
            accentPrimary = Color(0xFF16A34A),
            accentSecondary = Color(0xFF65A30D),
            glassBg = Color(0xEAFFFFFF),
            glassBorder = Color(0xFFDBE9D7),
            glassActiveBg = Color(0x1F16A34A),
            glassActiveBorder = Color(0xB316A34A),
            textPrimary = Color(0xFF141E14),
            textSecondary = Color(0xFF4D5E4C)
        ),
        GlobalAppTheme(
            id = "silk-alabaster-crystal",
            name = "Alabaster Crystal",
            family = "Silk",
            pageBgStart = Color(0xFFFFFFFF),
            pageBgMid = Color(0xFFFAFAFA),
            pageBgEnd = Color(0xFFF8F9FA),
            accentPrimary = Color(0xFFDC2626),
            accentSecondary = Color(0xFFEA580C),
            glassBg = Color(0xF0FFFFFF),
            glassBorder = Color(0xFFE5E7EB),
            glassActiveBg = Color(0x1BDC2626),
            glassActiveBorder = Color(0xB3DC2626),
            textPrimary = Color(0xFF111827),
            textSecondary = Color(0xFF4B5563)
        ),
        GlobalAppTheme(
            id = "silk-warm-linen",
            name = "Warm Linen",
            family = "Silk",
            pageBgStart = Color(0xFFFEFDFB),
            pageBgMid = Color(0xFFFAF7F2),
            pageBgEnd = Color(0xFFFFFEFC),
            accentPrimary = Color(0xFF9F1239),
            accentSecondary = Color(0xFFD97706),
            glassBg = Color(0xEAFFFFFF),
            glassBorder = Color(0xFFEAE3D8),
            glassActiveBg = Color(0x1B9F1239),
            glassActiveBorder = Color(0xB39F1239),
            textPrimary = Color(0xFF1C1917),
            textSecondary = Color(0xFF57534E)
        )
    )

    fun defaultTheme(): GlobalAppTheme = RAINBOW_CRYSTAL

    fun byId(id: String?): GlobalAppTheme =
        if (id.isNullOrBlank()) defaultTheme() else THEMES.firstOrNull { it.id == id } ?: defaultTheme()
}
