package edu.scholaris.portal.ui.components

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import edu.scholaris.portal.ui.theme.ScholarisWarning
import edu.scholaris.portal.ui.theme.scholarisSuccessBadgeColors

data class PasswordRule(
    val label: String,
    val isMet: Boolean
)

@Composable
fun PasswordStrengthMeter(
    password: String,
    modifier: Modifier = Modifier
) {
    if (password.isEmpty()) return

    val lengthRule = PasswordRule("At least 8 characters", password.length >= 8)
    val letterRule = PasswordRule("At least 1 letter (A-Z or a-z)", password.any { it.isLetter() })
    val numberRule = PasswordRule("At least 1 number (0-9)", password.any { it.isDigit() })

    val rules = listOf(lengthRule, letterRule, numberRule)
    val metCount = rules.count { it.isMet }

    val (_, successTextColor) = scholarisSuccessBadgeColors()
    val errorColor = MaterialTheme.colorScheme.error
    val strengthFraction = metCount / 3f
    val strengthColor = when (metCount) {
        1 -> errorColor
        2 -> ScholarisWarning
        3 -> successTextColor
        else -> Color.Gray
    }

    val strengthLabel = when (metCount) {
        1 -> "Weak"
        2 -> "Medium"
        3 -> "Strong Password"
        else -> "Very Weak"
    }

    val animatedFraction by animateFloatAsState(
        targetValue = strengthFraction,
        animationSpec = tween(300),
        label = "PasswordStrengthFraction"
    )

    val animatedColor by animateColorAsState(
        targetValue = strengthColor,
        animationSpec = tween(300),
        label = "PasswordStrengthColor"
    )

    Column(modifier = modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = "Password Strength",
                fontSize = 12.sp,
                fontWeight = FontWeight.SemiBold,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            Text(
                text = strengthLabel,
                fontSize = 12.sp,
                fontWeight = FontWeight.Bold,
                color = animatedColor
            )
        }

        Spacer(modifier = Modifier.height(6.dp))

        // Progress Bar
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(6.dp)
                .background(MaterialTheme.colorScheme.outlineVariant, shape = RoundedCornerShape(3.dp))
        ) {
            Box(
                modifier = Modifier
                    .fillMaxWidth(animatedFraction)
                    .height(6.dp)
                    .background(animatedColor, shape = RoundedCornerShape(3.dp))
            )
        }

        Spacer(modifier = Modifier.height(10.dp))

        // Password Rules List
        rules.forEach { rule ->
            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.padding(vertical = 2.dp)
            ) {
                Icon(
                    imageVector = if (rule.isMet) Icons.Default.Check else Icons.Default.Close,
                    contentDescription = null,
                    tint = if (rule.isMet) successTextColor else errorColor,
                    modifier = Modifier.size(14.dp)
                )
                Spacer(modifier = Modifier.width(6.dp))
                Text(
                    text = rule.label,
                    fontSize = 12.sp,
                    color = if (rule.isMet) successTextColor else MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
    }
}
