import * as React from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'brand' | 'cta' | 'destructive' | 'outline' | 'secondary' | 'ghost' | 'link';
  size?: 'default' | 'sm' | 'lg' | 'icon';
  isLoading?: boolean;
  isSuccess?: boolean;
  successLabel?: string;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = 'default',
      size = 'default',
      isLoading = false,
      isSuccess = false,
      successLabel = 'Done',
      disabled,
      children,
      ...props
    },
    ref
  ) => {
    const variantStyles = {
      default: 'bg-neutral-900 text-white hover:bg-neutral-800 hover:shadow-md dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-200 shadow-sm',
      brand: 'bg-[#5427B4] text-white hover:bg-[#431C96] hover:shadow-md hover:shadow-[#5427B4]/25 shadow-sm',
      cta: 'bg-[#C93B04] text-white hover:bg-[#A83002] hover:shadow-md hover:shadow-orange-700/25 shadow-sm',
      destructive: 'bg-red-500 text-white hover:bg-red-600 hover:shadow-md shadow-sm',
      outline: 'border border-neutral-300 dark:border-neutral-700 bg-transparent hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-900 dark:text-neutral-100',
      secondary: 'bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100 hover:bg-neutral-200 dark:hover:bg-neutral-700',
      ghost: 'hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300',
      link: 'text-[#5427B4] dark:text-[#874FFF] underline-offset-4 hover:underline',
    };

    const sizeStyles = {
      default: 'h-10 px-4 py-2 text-sm',
      sm: 'h-8 rounded-md px-3 text-xs',
      lg: 'h-12 rounded-xl px-8 text-base',
      icon: 'h-9 w-9 p-0',
    };

    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        data-state={isSuccess ? 'success' : isLoading ? 'loading' : 'idle'}
        className={cn(
          'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl font-medium transition-all duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#874FFF] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 cursor-pointer hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.97]',
          isSuccess
            ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-500 shadow-md shadow-emerald-600/20'
            : variantStyles[variant],
          sizeStyles[size],
          className
        )}
        {...props}
      >
        {isSuccess ? (
          <>
            <CheckCircle2 className="w-4 h-4 shrink-0 animate-in zoom-in-75 duration-200" aria-hidden="true" />
            <span>{successLabel}</span>
          </>
        ) : isLoading ? (
          <>
            <Loader2 className="w-4 h-4 shrink-0 animate-spin" aria-hidden="true" />
            <span>{children}</span>
          </>
        ) : (
          children
        )}
      </button>
    );
  }
);
Button.displayName = 'Button';
