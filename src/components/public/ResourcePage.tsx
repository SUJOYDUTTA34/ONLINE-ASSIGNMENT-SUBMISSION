import { ArrowLeft, ArrowRight, BookOpen, GraduationCap, Mail, ShieldCheck } from 'lucide-react';
import { findResource, type Resource } from './navigation';
import { guides } from './resourceGuides';

const groupIcons = {
  'Student Services': GraduationCap,
  'Faculty Resources': BookOpen,
  'Security & Compliance': ShieldCheck,
};

export default function ResourcePage({ resource }: { resource: Resource }) {
  const guide = guides[resource.path];
  const related = findResource(guide.related);
  const Icon = groupIcons[resource.group];

  return (
    <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
      <a href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-blue-600 dark:text-blue-400 hover:underline">
        <ArrowLeft aria-hidden="true" className="w-4 h-4 rtl:rotate-180" /> Back to Home
      </a>
      <article className="mt-5 p-5 sm:p-10 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
        <header className="border-b border-slate-200 dark:border-slate-800 pb-6">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
            <Icon aria-hidden="true" className="w-4 h-4" /> {resource.group}
          </p>
          <h1 className="mt-3 text-2xl sm:text-3xl font-extrabold tracking-tight text-balance">{resource.title}</h1>
          <p className="mt-3 text-base leading-relaxed text-slate-600 dark:text-slate-300">{guide.intro}</p>
        </header>

        {guide.sections.map(({ heading, body, source }) => (
          <section key={heading} className="mt-6">
            <h2 className="text-base sm:text-lg font-bold tracking-tight">{heading}</h2>
            <p className="mt-1.5 text-sm sm:text-[15px] leading-6 sm:leading-7 text-slate-600 dark:text-slate-300 [&_strong]:text-slate-800 dark:[&_strong]:text-slate-100">
              {body}
            </p>
            {source && (
              <a href={source.href} className="inline-block mt-2 text-sm font-medium text-blue-600 dark:text-blue-400 underline underline-offset-4">
                {source.label}
              </a>
            )}
          </section>
        ))}

        <aside className="mt-7 rounded-xl bg-blue-50 dark:bg-blue-950/40 p-4 sm:p-5">
          <h2 className="text-sm font-bold text-blue-900 dark:text-blue-200">{guide.note.heading}</h2>
          <p className="mt-1.5 text-sm leading-6 text-slate-700 dark:text-slate-300">{guide.note.body}</p>
        </aside>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 text-sm font-semibold text-blue-600 dark:text-blue-400">
          <a href="/#contact-authority" className="inline-flex items-center gap-2 hover:underline">
            <Mail aria-hidden="true" className="w-4 h-4" /> Contact Authority
          </a>
          {related && (
            <a href={related.path} className="inline-flex items-center gap-2 hover:underline">
              {related.title} <ArrowRight aria-hidden="true" className="w-4 h-4 shrink-0 rtl:rotate-180" />
            </a>
          )}
        </div>
      </article>
    </main>
  );
}
