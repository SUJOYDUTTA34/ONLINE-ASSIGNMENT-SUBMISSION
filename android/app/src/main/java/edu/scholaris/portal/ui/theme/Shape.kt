package edu.scholaris.portal.ui.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Shapes
import androidx.compose.ui.unit.dp

// Eight-Point Spacing Scale (8, 16, 24, 32, 48)
val ScholarisSpace8 = 8.dp
val ScholarisSpace16 = 16.dp
val ScholarisSpace24 = 24.dp
val ScholarisSpace32 = 32.dp
val ScholarisSpace48 = 48.dp

val ScholarisCardCornerRadius = ScholarisSpace24
val ScholarisButtonHeight = 56.dp
val ScholarisMinTouchTarget = ScholarisSpace48

val ScholarisShapes = Shapes(
    extraSmall = RoundedCornerShape(ScholarisSpace8),
    small = RoundedCornerShape(12.dp),
    medium = RoundedCornerShape(ScholarisSpace16),
    large = RoundedCornerShape(ScholarisCardCornerRadius),
    extraLarge = RoundedCornerShape(ScholarisSpace32)
)
