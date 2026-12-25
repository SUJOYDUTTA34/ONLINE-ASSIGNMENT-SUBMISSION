export const sections = [
  { id: 'features', title: 'Features' },
  { id: 'how-it-works', title: 'How It Works' },
  { id: 'contact-authority', title: 'Contact Support' },
  { id: 'about', title: 'About' },
];

export const resourceGroups = [
  {
    title: 'Student Services',
    pages: [
      { path: '/course-enrolment', title: 'Course Enrolment' },
      { path: '/assignment-guidelines', title: 'Assignment Guidelines' },
      { path: '/late-submission-rules', title: 'Late Submission Rules' },
      { path: '/academic-appeal-policy', title: 'Academic Appeal Policy' },
    ],
  },
  {
    title: 'Faculty Resources',
    pages: [
      { path: '/rubric-standards', title: 'Rubric Standards' },
      { path: '/plagiarism-detection', title: 'Plagiarism Detection' },
      { path: '/grade-moderation', title: 'Grade Moderation' },
      { path: '/faculty-guidelines', title: 'Faculty Guidelines' },
    ],
  },
  {
    title: 'Security & Compliance',
    pages: [
      { path: '/ferpa-gdpr-compliance', title: 'FERPA / GDPR Compliance' },
      { path: '/audit-logging-policy', title: 'Audit Logging Policy' },
      { path: '/server-side-timestamping', title: 'Server-Side Timestamping' },
      { path: '/institutional-privacy', title: 'Institutional Privacy' },
    ],
  },
] as const;

const resources = resourceGroups.flatMap(group =>
  group.pages.map(page => ({ ...page, group: group.title }))
);

export type Resource = (typeof resources)[number];

export function findResource(pathname: string) {
  const path = pathname.replace(/\/$/, '');
  return resources.find(page => page.path === path);
}

export function isSectionHash(hash: string): boolean {
  const normalized = hash.startsWith('#') ? hash.slice(1) : hash;
  return sections.some(section => section.id === normalized);
}

export function shouldResetHomeScroll(pathname: string, hash: string): boolean {
  if (findResource(pathname)) return true;
  return !isSectionHash(hash);
}

export function isPublicDestination() {
  return !!findResource(window.location.pathname) ||
    isSectionHash(window.location.hash);
}
