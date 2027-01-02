import React from 'react';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface InteractiveHoverButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  text?: string;
  isSuccess?: boolean;
  successText?: string;
}

export const InteractiveHoverButton = React.forwardRef<
  HTMLButtonElement,
  InteractiveHoverButtonProps
>(({ text = 'Button', isSuccess = false, successText = 'Done', className, children, ...props }, ref) => {
  const content = children || text;

  return (
    <button
      ref={ref}
      data-state={isSuccess ? 'success' : 'idle'}
      className={cn(
        'group relative w-auto cursor-pointer overflow-hidden rounded-full border border-[#5427B4]/25 dark:border-[#874FFF]/35 bg-white dark:bg-[#140E2E] py-3 px-6 text-center font-semibold text-[#1B133A] dark:text-[#F8F5FF] shadow-xs transition-all duration-200 hover:shadow-md active:scale-[0.97]',
        isSuccess && 'bg-emerald-600 border-emerald-500 text-white dark:bg-emerald-600',
        className
      )}
      {...props}
    >
      {isSuccess ? (
        <div className="flex items-center justify-center gap-2 text-sm">
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{successText}</span>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-center gap-2">
            <div className="h-2 w-2 rounded-full bg-[#D9480F] transition-all duration-300 group-hover:scale-[100.8]" />
            <span className="inline-block transition-all duration-300 group-hover:translate-x-12 group-hover:opacity-0 text-sm">
              {content}
            </span>
          </div>
          <div className="absolute inset-0 z-10 flex h-full w-full translate-x-12 items-center justify-center gap-2 text-white opacity-0 transition-all duration-300 group-hover:translate-x-0 group-hover:opacity-100 text-sm font-semibold">
            <span>{content}</span>
            <ArrowRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-0.5 rtl:rotate-180" />
          </div>
        </>
      )}
    </button>
  );
});

InteractiveHoverButton.displayName = 'InteractiveHoverButton';

export default InteractiveHoverButton;
