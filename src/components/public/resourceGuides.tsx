import type { ReactNode } from 'react';
import type { Resource } from './navigation';

interface Guide {
  intro: string;
  sections: {
    heading: string;
    body: ReactNode;
    source?: { label: string; href: string };
  }[];
  note: { heading: string; body: ReactNode };
  related: Resource['path'];
}

export const guides: Record<Resource['path'], Guide> = {
  '/course-enrolment': {
    intro: 'Find your class in Scholaris and check that you can reach the right coursework before your first submission.',
    sections: [
      {
        heading: 'Find the course on your timetable',
        body: <>Open <strong>My Courses</strong> in the student portal. Search by course code, title or instructor. If the list looks incomplete, select <strong>All Departments</strong> and clear the search box before trying again.</>,
      },
      {
        heading: 'Check the course and instructor',
        body: <>A course can appear because it belongs to your department. Check the code, instructor and term against your timetable. Choose <strong>Assignments</strong> on that card and look for the task your instructor announced.</>,
      },
      {
        heading: 'When to use Add New Course',
        body: <><strong>Add New Course</strong> creates a course record. Use it only if your instructor has asked you to create one. Enter the supplied code and title, check the department and instructor, then select <strong>Create Course</strong>. For official registration or withdrawal, confirm the process with your institution.</>,
      },
    ],
    note: {
      heading: 'Still missing a class?',
      body: <>Choose <strong>General Registrar Support</strong> in Contact Authority. Include the course code, term and instructor, and explain whether the course itself or just one assignment is missing.</>,
    },
    related: '/assignment-guidelines',
  },
  '/assignment-guidelines': {
    intro: 'Start with the assignment brief. Finish by checking that the version you intended to submit appears in your records.',
    sections: [
      {
        heading: 'Check what the instructor expects',
        body: <>In <strong>Assignments</strong>, select <strong>Details</strong> for the task. Read Instructions &amp; Requirements and check the deadline, allowed formats and maximum file size. Open your final file once to check that every page, image or code file is present.</>,
      },
      {
        heading: 'Choose the work to submit',
        body: <>Select <strong>Submit File</strong>. Upload a file from your device or use <strong>Choose Existing</strong> to select a past upload. If the brief allows a link, <strong>Import via URL</strong> submits a reference to the project. Check that your instructor can open it with the intended permissions.</>,
      },
      {
        heading: 'Confirm and save your receipt',
        body: <>Select <strong>Submit Assignment</strong>, review the file name or link, then choose <strong>Confirm &amp; Submit</strong>. Open <strong>My Submissions</strong> and check the assignment, version and status. Select <strong>Receipt</strong> to download a copy. If you need to replace the file, check whether Resubmit is available.</>,
      },
    ],
    note: {
      heading: 'If you see a pending sync warning',
      body: 'A copy may still be in your browser. Keep the original file and the tab open, check your connection and confirm that your instructor can see the submission. Include the receipt ID and warning text if you need help.',
    },
    related: '/server-side-timestamping',
  },
  '/late-submission-rules': {
    intro: 'Late submission settings vary by assignment. Check the task you are submitting before relying on a deadline or penalty from another class.',
    sections: [
      {
        heading: 'Read the deadline notice',
        body: <>Open <strong>Assignments</strong> and select <strong>Details</strong>. The notice shows the due date and time, whether the assignment accepts late work and any daily penalty percentage. If the portal and your course brief disagree, ask the instructor which instructions to follow.</>,
      },
      {
        heading: 'How the portal counts late days',
        body: 'The portal rounds each started 24-hour period after the deadline up to a full day. For example, a submission 15 minutes late counts as one late day, and one 25 hours late counts as two. The preview multiplies that count by the daily rate and caps the displayed percentage at 100%.',
      },
      {
        heading: 'Check the outcome',
        body: <>If late submissions are allowed, review the notice before confirming and keep your receipt. If the portal blocks submission, save your work and record the time and message you saw. Ask your instructor how any displayed deduction affects your final mark.</>,
      },
    ],
    note: {
      heading: 'Requesting an exception',
      body: <>Choose <strong>Late Submission Waiver Petition</strong> in Contact Authority. Give the assignment title, deadline, time of your attempt and the reason for your request. The message itself leaves the deadline and grade unchanged.</>,
    },
    related: '/academic-appeal-policy',
  },
  '/academic-appeal-policy': {
    intro: 'Use this guide to prepare a review request. Ask your institution for the official appeal procedure, filing deadline and any required form.',
    sections: [
      {
        heading: 'Identify the decision you want reviewed',
        body: <>Check <strong>Grades &amp; GPA</strong> and the faculty feedback in <strong>My Submissions</strong>. Compare the result with the assignment brief and rubric. Check the version and receipt ID so the reviewer can locate the exact work you mean.</>,
      },
      {
        heading: 'Choose the right inquiry category',
        body: <>In <strong>Contact Authority</strong>, choose <strong>Grade Re-evaluation Request</strong> for a marking question or <strong>Academic Dispute &amp; Appeal</strong> for a wider academic decision. Enter the course code and assignment title in the subject.</>,
      },
      {
        heading: 'Explain the issue and the outcome you seek',
        body: 'Name the criterion or decision, point to the relevant page or file and describe the discrepancy. Ask how to supply any supporting material. Keep a copy of your message and confirm whether a separate formal filing is required.',
      },
    ],
    note: {
      heading: 'Example review request',
      body: '“The feedback says the results table is missing. It appears on page 4 of the version shown on my receipt. Could you check which version was marked and review the results criterion?”',
    },
    related: '/rubric-standards',
  },

  '/rubric-standards': {
    intro: 'A useful rubric tells students what evidence to submit and helps instructors explain how they awarded marks.',
    sections: [
      {
        heading: 'Describe what students can demonstrate',
        body: <>In <strong>Create Assignment</strong>, use <strong>Detailed Instructions &amp; Grading Rubric</strong> to name each criterion. Pair it with something a reviewer can locate in the work, such as a calculation, a source citation or the output of a test.</>,
      },
      {
        heading: 'Explain how the marks add up',
        body: <>Give each criterion a maximum and describe what earns full or partial credit. Add the values and compare the total with <strong>Maximum Marks</strong>. If you attach a separate rubric, check that the file and the instructions use the same terms and values.</>,
      },
      {
        heading: 'Use the criteria in feedback',
        body: 'Try the rubric on a sample response before publishing it. If two reviewers interpret a phrase differently, replace it with a concrete description. When marking, name the criterion, identify the evidence you found and explain one change that would improve the work.',
      },
    ],
    note: {
      heading: 'Example criterion for a data analysis task',
      body: '“Interpret the results” could earn full credit when the student identifies a trend, supports it with values from the table and explains one limitation. A response that only names the trend could earn partial credit.',
    },
    related: '/grade-moderation',
  },
  '/plagiarism-detection': {
    intro: 'Scholaris provides submission files and records for manual review. The portal does not generate a plagiarism score or an automatic misconduct finding.',
    sections: [
      {
        heading: 'Locate the exact work',
        body: <>In <strong>Submissions</strong>, filter by course and assignment. Match the student, file name and submission time to the work you are reviewing. Open the file or follow the submitted project link. Keep the original version available for comparison.</>,
      },
      {
        heading: 'Compare the passages in context',
        body: 'Read the source alongside the submission. Mark the relevant page, paragraph or code lines in each. Check for quotation marks, citations, shared starter code, required wording and any collaboration the assignment allowed.',
      },
      {
        heading: 'Document what needs clarification',
        body: 'Record the source and the specific overlap. Separate your observations from questions about authorship. Follow your institution’s academic integrity procedure for review and any student response. Before sharing coursework with an external checker, confirm that your institution permits it.',
      },
    ],
    note: {
      heading: 'Example of a fair comparison',
      body: 'Two programs may share a function signature because the instructor supplied it. Compare the student-written logic separately and check whether the brief allowed a shared library or example solution.',
    },
    related: '/faculty-guidelines',
  },
  '/grade-moderation': {
    intro: 'Use the same assignment brief and rubric when comparing marks across reviewers or checking a result after publication.',
    sections: [
      {
        heading: 'Select the work to compare',
        body: <>Open <strong>Grading Hub</strong>, choose the course and assignment, then filter by <strong>Graded</strong> or <strong>Needs Grading</strong>. Check the student ID and submission time. For a resubmission, confirm which attempt the course expects you to mark.</>,
      },
      {
        heading: 'Resolve differences against the rubric',
        body: 'Compare the evidence each reviewer used for the disputed criterion. Check the arithmetic and the assignment maximum. If a late deduction appears, compare the preview with the course instructions and verify the value entered in Marks Obtained to avoid counting a deduction twice.',
      },
      {
        heading: 'Publish the reviewed result',
        body: <>Use <strong>Grade</strong> for a new result or <strong>Edit Grade</strong> for a correction. Replace any prefilled marks and comments with your assessment. Explain the outcome in Student Feedback, then select <strong>Publish Grade &amp; Feedback</strong> and verify the saved mark in the list.</>,
      },
    ],
    note: {
      heading: 'Before releasing a change',
      body: 'Confirm who can approve a revised grade under your course procedure. Publishing can notify the student, so complete any required second review before using the publish button.',
    },
    related: '/audit-logging-policy',
  },
  '/faculty-guidelines': {
    intro: 'Set up coursework in the correct class, publish a complete brief and follow submissions through to feedback.',
    sections: [
      {
        heading: 'Prepare the assignment',
        body: <>Check the class in <strong>My Courses</strong>, then open <strong>Create Assignment</strong>. Choose the course, set the title, maximum marks and due date, and describe what students should submit. Include the rubric and attach any question sheet or starter files.</>,
      },
      {
        heading: 'Check the settings before publication',
        body: <>Select the allowed file formats and size limit. Review <strong>Allow Late Submissions</strong> and <strong>Allow Resubmissions</strong> separately. Check the daily rate and version limit when enabled. Choose Draft while preparing the task, then change the status to Published when it is ready.</>,
      },
      {
        heading: 'Review the submissions',
        body: <>In <strong>Submissions</strong>, filter by course and assignment. Use <strong>Needs Grading</strong> to find work awaiting review. Open each file or project link, check the receipt details and use the published criteria to explain the mark and suggest a specific improvement.</>,
      },
    ],
    note: {
      heading: 'When a student cannot find the task',
      body: 'Open Assignments and check the course code and publication status. Ask the student which class they opened and what they see. A screenshot cropped to the relevant task can help without showing other students’ records.',
    },
    related: '/rubric-standards',
  },

  '/ferpa-gdpr-compliance': {
    intro: 'Use these official resources to ask informed questions about your records. Your institution can confirm which rules apply to your situation. This page makes no claim of compliance or certification.',
    sections: [
      {
        heading: 'FERPA and education records',
        body: 'The US Family Educational Rights and Privacy Act (FERPA) covers education records at institutions that fall within its scope. The regulations explain who may inspect records, how to request a correction and when an institution may share information from a record.',
        source: {
          label: 'US Department of Education · FERPA regulations',
          href: 'https://studentprivacy.ed.gov/ferpa',
        },
      },
      {
        heading: 'GDPR and personal data',
        body: 'Where the EU General Data Protection Regulation (GDPR) applies, individuals can ask how an organisation uses their personal data, request access and seek corrections. Some requests, including erasure, depend on the circumstances.',
        source: {
          label: 'European Commission · Data protection rights for individuals',
          href: 'https://commission.europa.eu/law/law-topic/data-protection/information-individuals_en',
        },
      },
      {
        heading: 'Ask about a specific Scholaris record',
        body: <>Choose <strong>FERPA &amp; Privacy Inquiries</strong> in Contact Authority. Identify the type of record, such as a submission receipt or account profile, and explain what you need to see or correct. Ask which office handles the request and how to verify your identity.</>,
      },
    ],
    note: {
      heading: 'Example privacy inquiry',
      body: '“My academic export lists the wrong department. Could you tell me how to correct the original record and how to check that the correction appears in future exports?”',
    },
    related: '/institutional-privacy',
  },
  '/audit-logging-policy': {
    intro: 'An audit entry can help an administrator trace a change to a course, submission or grade. This guide explains the records available in Scholaris. Ask your institution for its access and retention policy.',
    sections: [
      {
        heading: 'Read an entry',
        body: <>In the admin portal, open <strong>Audit Logs</strong>. Read the time, user, role, action and target together. The details can identify the assignment or explain what changed. Confirm the outcome in the course or submission record itself.</>,
      },
      {
        heading: 'Trace a reported change',
        body: <>Search by user, event details or action. For a revised mark, select <strong>All Actions</strong> and search for <strong>GRADE_RECORDED</strong>, then <strong>GRADE_MODIFIED</strong>. Compare the times and marks for the same student and assignment.</>,
      },
      {
        heading: 'Handle exports carefully',
        body: <><strong>Export CSV</strong> and <strong>Export JSON</strong> use the filtered list. Check the scope before downloading. Exports can include names, IP addresses and academic details. Share only the relevant entries through a channel your institution approves.</>,
      },
    ],
    note: {
      heading: 'If an entry is missing',
      body: 'Clear the filters and check the time range and spelling. A missing search result alone cannot establish what happened. For a review, provide the course, approximate time and receipt ID instead of sending a full log export.',
    },
    related: '/server-side-timestamping',
  },
  '/server-side-timestamping': {
    intro: 'A file upload and a coursework submission are separate events. Knowing which time you are looking at helps when a deadline or receipt is in question.',
    sections: [
      {
        heading: 'Find the submission time',
        body: <>In <strong>My Submissions</strong>, match the file name and version, then open <strong>Receipt</strong>. Save the receipt ID, displayed time and timeliness status. The receipt uses the submission record, which Scholaris can create in your browser before the database finishes syncing.</>,
      },
      {
        heading: 'Check the upload time',
        body: <>Select <strong>Security</strong> beside the same submission. When the server stores a file, it records an upload time in the file metadata. If that time is unavailable, the panel falls back to the submission time. Matching values alone cannot confirm that the server received the file.</>,
      },
      {
        heading: 'Compare the deadline and receipt',
        body: 'Check the date, time and time zone on the device displaying the record. Compare the same assignment and version across views. If a pending sync warning appears, keep your original file and ask your instructor to confirm which version is visible.',
      },
    ],
    note: {
      heading: 'Reporting a time discrepancy',
      body: <>Choose <strong>Portal Technical &amp; Storage Glitch</strong> in Contact Authority. Include the course, assignment, receipt ID, version, deadline and both displayed times with the time zone. Mention any sync warning you saw.</>,
    },
    related: '/late-submission-rules',
  },
  '/institutional-privacy': {
    intro: 'Review the information Scholaris handles and the controls available in your account. Ask your institution for its privacy notice, including who receives records and how long it keeps them.',
    sections: [
      {
        heading: 'Account and coursework information',
        body: 'Scholaris uses account details such as your name, email, role and department to organise courses and coursework. Submission records can include files, links, comments, receipt IDs, grades and feedback. Some records are also saved in the browser on your device.',
      },
      {
        heading: 'Visit and location information',
        body: 'Visitor logs can include the page visited, time, browser, IP address and approximate location. Scholaris can request device coordinates through your browser and use external services to look up locations. You can change location permission in your browser’s site settings. IP-based estimates can still be available.',
      },
      {
        heading: 'Download your academic records',
        body: <>In <strong>Settings</strong>, find <strong>Academic Data Export</strong> and select <strong>Download My Academic Ledger</strong>. The JSON file varies by role. Student exports include submission records, while faculty exports include courses and assignments. Store the download somewhere private.</>,
      },
      {
        heading: 'Request account deletion',
        body: <>Students and faculty can open <strong>Data Privacy &amp; Account Erasure</strong> in Settings and select <strong>Request Admin Approval to Delete</strong>. If an administrator approves the request, the portal offers a separate confirmation step. Ask which academic records may remain before proceeding.</>,
      },
    ],
    note: {
      heading: 'Before sending a privacy question',
      body: 'Describe the record and your concern without including passwords, verification codes or another person’s details. Direct Mailto opens a draft with a copied recipient. Review the address fields and the message before sending.',
    },
    related: '/ferpa-gdpr-compliance',
  },
};
