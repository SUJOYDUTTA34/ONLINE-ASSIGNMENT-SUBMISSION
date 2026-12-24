package edu.scholaris.portal.ui.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Shapes
import androidx.compose.ui.unit.dp

val ScholarisCardCornerRadius = 20.dp
val ScholarisButtonHeight = 54.dp
val ScholarisMinTouchTarget = 48.dp

val ScholarisShapes = Shapes(
    extraSmall = RoundedCornerShape(8.dp),
    small = RoundedCornerShape(12.dp),
    medium = RoundedCornerShape(16.dp),
    large = RoundedCornerShape(ScholarisCardCornerRadius),
    extraLarge = RoundedCornerShape(28.dp)
)
