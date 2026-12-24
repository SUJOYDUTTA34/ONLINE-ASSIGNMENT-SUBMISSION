package edu.scholaris.portal

import com.google.gson.Gson
import edu.scholaris.portal.data.api.NotificationDto
import edu.scholaris.portal.data.api.PortalFeedbackDto
import edu.scholaris.portal.data.api.RegisterUserRequest
import edu.scholaris.portal.data.api.SubmissionDto
import edu.scholaris.portal.data.api.UserDto
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PortalModelsTest {
    private val gson = Gson()

    @Test
    fun submissionDto_parsesStructuredGradeObjectAndLegacyScalarGrade() {
        val objectJson = """
            {
              "id": "sub-1",
              "assignmentId": "asg-1",
              "courseCode": "CS-301",
              "status": "graded",
              "receiptId": "REC-991",
              "submittedAt": "2026-12-24T10:00:00.000Z",
              "files": [{"id": "f1", "name": "solution.pdf", "size": "1.2 MB", "fileKey": "sec_1"}],
              "grade": {
                "id": "grd-1",
                "marksObtained": 92.5,
                "maxMarks": 100.0,
                "percentage": 92.5,
                "feedback": "Excellent normalization!"
              }
            }
        """.trimIndent()

        val parsedObj = gson.fromJson(objectJson, SubmissionDto::class.java)
        assertNotNull(parsedObj.grade)
        assertEquals(92.5, parsedObj.marksValue ?: 0.0, 0.01)
        assertEquals("Excellent normalization!", parsedObj.effectiveFeedback)
        assertEquals("solution.pdf", parsedObj.effectiveFileName)
        assertEquals("sec_1", parsedObj.effectiveFileKey)

        val scalarJson = """
            {
              "id": "sub-2",
              "assignmentId": "asg-2",
              "grade": 85.0
            }
        """.trimIndent()
        val parsedScalar = gson.fromJson(scalarJson, SubmissionDto::class.java)
        assertNotNull(parsedScalar.grade)
        assertEquals(85.0, parsedScalar.marksValue ?: 0.0, 0.01)
    }

    @Test
    fun notificationAndUserDtos_deserializeBackendFieldAliases() {
        val notifJson = """
            {
              "id": "n-1",
              "title": "Feedback Reply",
              "message": "Your instructor replied.",
              "isRead": true
            }
        """.trimIndent()
        val notif = gson.fromJson(notifJson, NotificationDto::class.java)
        assertTrue(notif.read)

        val userJson = """
            {
              "id": "u-1",
              "name": "Aarav Sen",
              "email": "aarav@campus.edu",
              "role": "student",
              "avatar": "data:image/jpeg;base64,/9j/4AAQ",
              "dob": "2004-05-12",
              "semester": 4,
              "telegramConnected": true
            }
        """.trimIndent()
        val user = gson.fromJson(userJson, UserDto::class.java)
        assertEquals("data:image/jpeg;base64,/9j/4AAQ", user.avatarUrl)
        assertEquals("2004-05-12", user.dob)
        assertEquals(4, user.semester)
        assertTrue(user.telegramConnected)
    }

    @Test
    fun registerRequestAndFeedback_serializeAllParityFields() {
        val req = RegisterUserRequest(
            id = "u-new",
            name = "Test Student",
            email = "test@campus.edu",
            password = "Password123",
            role = "student",
            departmentId = "dept-1",
            studentIdNumber = "STU-2026-1001",
            dob = "2005-03-10",
            phone = "+91 9876543210",
            semester = 2
        )
        val json = gson.toJson(req)
        assertTrue(json.contains("\"dob\":\"2005-03-10\""))
        assertTrue(json.contains("\"semester\":2"))
        assertTrue(json.contains("+91 9876543210"))

        val fb = PortalFeedbackDto(
            id = "fb-1",
            authorName = "Verified Student",
            category = "faculty_review",
            rating = 5,
            message = "Great lab guidance!"
        )
        assertEquals(5, fb.rating)
    }
}
