package edu.scholaris.portal

import com.google.gson.Gson
import edu.scholaris.portal.data.api.SessionStatusResponse
import edu.scholaris.portal.data.api.UserDto
import edu.scholaris.portal.data.api.VerifyCredentialsResponse
import edu.scholaris.portal.data.api.VerifyLocationStatusResponse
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

    @Test
    fun verifyCredentialsResponse_newLocationWithout2fa_usesInlineEmailVerification() {
        val json = """
            {
              "valid": true,
              "requiresTwoFactor": false,
              "requiresEmailVerification": true,
              "newLoginLocation": true,
              "challengeId": "loc-abc123",
              "error": "New login location detected, please check your e-mail."
            }
        """.trimIndent()
        val parsed = Gson().fromJson(json, VerifyCredentialsResponse::class.java)
        assertTrue(parsed.valid)
        assertFalse(parsed.requiresTwoFactor)
        assertTrue(parsed.requiresEmailVerification)
        assertTrue(parsed.newLoginLocation)
        assertEquals("New login location detected, please check your e-mail.", parsed.error)

        val statusJson = """{"approved":true,"valid":true,"sessionToken":"tok-999"}"""
        val status = Gson().fromJson(statusJson, VerifyLocationStatusResponse::class.java)
        assertTrue(status.approved)
        assertEquals("tok-999", status.sessionToken)
    }
}
