export const INQUIRY_RECIPIENT = 'sujoydutta830@gmail.com';
export const URGENCY_LEVELS = ['Standard', 'Urgent', 'Critical'] as const;
export const INQUIRY_CATEGORIES = [
  'Academic Dispute & Appeal',
  'Grade Re-evaluation Request',
  'Late Submission Waiver Petition',
  'Portal Technical & Storage Glitch',
  'FERPA & Privacy Inquiries',
  'General Registrar Support',
];

export interface Inquiry {
  fullName: string;
  email: string;
  studentId: string;
  category: string;
  urgency: typeof URGENCY_LEVELS[number];
  subject: string;
  message: string;
}

export function formatInquiry({ fullName, email, studentId, category, urgency, subject, message }: Inquiry) {
  const text = [
    'Full Name: ' + fullName,
    'Email: ' + email,
    'Student ID / Affiliation Code: ' + studentId,
    'Category: ' + category,
    'Urgency: ' + urgency,
    'Subject / Course Code: ' + subject,
    '',
    message,
  ].join('\n').replace(/\r?\n/g, '\r\n');
  const emailSubject = `[${urgency}] ${category}: ${subject}`;
  return { subject: emailSubject, text };
}
