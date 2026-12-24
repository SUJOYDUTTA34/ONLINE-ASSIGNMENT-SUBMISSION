package edu.scholaris.portal

import com.google.gson.Gson
import edu.scholaris.portal.data.api.SessionStatusResponse
import edu.scholaris.portal.data.api.UserDto
import edu.scholaris.portal.data.api.VerifyCredentialsResponse
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test

class AuthRepositoryTest {

    @Test
    fun sessionStatusAcceptsCurrentAndLegacyServerResponses() {
        val gson = Gson()
        for (field in listOf("authenticated", "success")) {
            val response = gson.fromJson(
                """{"$field":true,"user":{"id":"user-123"}}""",
                SessionStatusResponse::class.java
            )
            assertTrue(response.authenticated)
            assertEquals("user-123", response.user?.id)
        }
        val rejected = gson.fromJson("""{"authenticated":false}""", SessionStatusResponse::class.java)
        assertFalse(rejected.authenticated)
    }

    @Test
    fun verifyCredentialsResponse_createsValidPayload() {
        val user = UserDto(
            id = "user-123",
            name = "Test Student",
            email = "student@scholaris.edu",
            role = "student",
            departmentName = "Computer Science"
        )
        val response = VerifyCredentialsResponse(
            valid = true,
            user = user,
            sessionToken = "test-token-xyz"
        )

        assertTrue(response.valid)
        assertNotNull(response.user)
        assertEquals("user-123", response.user?.id)
        assertEquals("test-token-xyz", response.sessionToken)
    }

    @Test
    fun verifyCredentialsResponse_requiresTwoFactor_returnsCorrectFlag() {
        val response = VerifyCredentialsResponse(
            valid = false,
            requiresTwoFactor = true,
            challengeId = "chal-99",
            twoFactorMethod = "email"
        )

        assertTrue(response.requiresTwoFactor)
        assertEquals("chal-99", response.challengeId)
    }
}
