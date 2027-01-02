import React from 'react';
import { motion, HTMLMotionProps } from 'motion/react';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface ShinyButtonProps
  extends Omit<HTMLMotionProps<'button'>, 'children'> {
  children?: React.ReactNode;
  variant?:
    | 'cta'
    | 'primary'
    | 'dark'
    | 'outline'
    | 'secondary'
    | 'emerald'
    | 'danger'
    | 'ghost';
  size?: 'responsive' | 'compact' | 'sm' | 'md' | 'lg' | 'icon';
  disableShimmer?: boolean;
  shimmerColor?: string;
  shimmerDuration?: number;
  icon?: React.ReactNode;
  iconPosition?: 'left' | 'right';
  isLoading?: boolean;
  isSuccess?: boolean;
  successText?: string;
  className?: string;
}

export const ShinyButton = React.forwardRef<HTMLButtonElement, ShinyButtonProps>(
  (
    {
      children,
      variant = 'primary',
      size = 'responsive',
      disableShimmer = false,
      shimmerColor,
      shimmerDuration = 3,
      icon,
      iconPosition = 'left',
      isLoading = false,
      isSuccess = false,
      successText = 'Confirmed',
      className,
      disabled,
      ...props
    },
    ref
  ) => {
    // 8-point grid responsive sizing (8 / 16 / 24 / 32 / 48)
    const sizeClasses = {
      responsive:
        'text-xs sm:text-sm md:text-sm py-3 px-4 sm:py-3 sm:px-6 md:py-4 md:px-8 min-h-[44px] sm:min-h-[48px] rounded-xl md:rounded-2xl',
      compact:
        'text-[11px] sm:text-xs py-2 px-4 min-h-[40px] rounded-xl',
      sm: 'text-xs py-2 px-4 min-h-[36px] rounded-xl',
      md: 'text-xs sm:text-sm py-3 px-6 min-h-[44px] rounded-xl',
      lg: 'text-sm sm:text-base py-4 px-8 min-h-[48px] rounded-2xl',
      icon: 'p-2 min-w-[40px] min-h-[40px] sm:min-w-[44px] sm:min-h-[44px] flex items-center justify-center rounded-xl',
    };

    // 60-30-10 Color Theme Variants (Dusk Sky, Deep Violet, Orange CTA)
    const variantClasses = {
      cta: 'bg-[#D9480F] hover:bg-[#C2410C] text-white border border-[#F97316]/70 shadow-lg shadow-orange-600/25 dark:shadow-orange-950/40',
      primary:
        'bg-[#5427B4] hover:bg-[#431C96] text-white border border-[#874FFF]/60 shadow-lg shadow-[#5427B4]/25 dark:shadow-[#5427B4]/40',
      dark: 'bg-[#181236] hover:bg-[#0B091E] text-[#F8F5FF] dark:bg-[#F8F5FF] dark:text-[#181236] dark:hover:bg-[#ECE6FF] border border-[#5427B4]/40 shadow-md shadow-[#0B091E]/20',
      outline:
        'bg-white/90 hover:bg-[#F8F5FF] dark:bg-[#130E2E]/90 dark:hover:bg-[#1F1747] text-[#35177A] dark:text-[#ECE6FF] border border-[#5427B4]/30 dark:border-[#874FFF]/40 shadow-xs hover:border-[#5427B4]/60',
      secondary:
        'bg-[#ECE6FF] hover:bg-[#DDD2FF] dark:bg-[#241054]/70 dark:hover:bg-[#311773] text-[#241054] dark:text-[#F8F5FF] border border-[#5427B4]/20 shadow-xs',
      emerald:
        'bg-emerald-600 hover:bg-emerald-700 text-white border border-emerald-500/80 shadow-md shadow-emerald-600/25',
      danger:
        'bg-rose-600 hover:bg-rose-700 text-white border border-rose-500/80 shadow-md shadow-rose-600/25',
      ghost:
        'bg-transparent hover:bg-[#ECE6FF]/70 dark:hover:bg-[#241054]/50 text-[#241054] dark:text-[#F8F5FF] border border-transparent shadow-none',
    };

    const isLightVariant = variant === 'outline' || variant === 'secondary' || variant === 'ghost';
    const defaultShimmer = shimmerColor || (isLightVariant ? 'rgba(84, 39, 180, 0.12)' : 'rgba(255, 255, 255, 0.35)');
    const isDisabled = Boolean(disabled || isLoading);

    return (
      <motion.button
        ref={ref}
        whileHover={{ scale: isDisabled ? 1 : 1.02, y: isDisabled ? 0 : -1 }}
        whileTap={{ scale: isDisabled ? 1 : 0.97, y: 0 }}
        transition={{ type: 'spring', stiffness: 420, damping: 24 }}
        disabled={isDisabled}
        data-state={isSuccess ? 'success' : isLoading ? 'loading' : 'idle'}
        className={cn(
          'group relative inline-flex items-center justify-center gap-2 overflow-hidden font-semibold transition-all duration-200 cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#874FFF] focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none',
          sizeClasses[size],
          isSuccess
            ? 'bg-emerald-600 hover:bg-emerald-700 text-white border border-emerald-400/70 shadow-lg shadow-emerald-600/25'
            : variantClasses[variant],
          className
        )}
        {...props}
      >
        {/* GPU Hover Shimmer Wave */}
        {!disableShimmer && !isSuccess && (
          <span
            className="absolute inset-0 block pointer-events-none -z-0 -skew-x-12 -translate-x-full group-hover:translate-x-[220%] transition-transform duration-700 ease-out"
            style={{
              background: `linear-gradient(90deg, transparent 0%, ${defaultShimmer} 50%, transparent 100%)`,
            }}
            aria-hidden="true"
          />
        )}

        {/* Ambient Top Highlight Sheen */}
        <span
          className="absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-white/35 to-transparent pointer-events-none"
          aria-hidden="true"
        />

        {/* Icon & Content with Micro-State */}
        <span className="relative z-10 flex items-center justify-center gap-2 whitespace-nowrap">
          {isSuccess ? (
            <>
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{successText}</span>
            </>
          ) : isLoading ? (
            <>
              <Loader2 className="w-4 h-4 shrink-0 animate-spin" aria-hidden="true" />
              <span>{children}</span>
            </>
          ) : (
            <>
              {icon && iconPosition === 'left' && (
                <span className="shrink-0 transition-transform duration-200 group-hover:scale-110">
                  {icon}
                </span>
              )}
              {children}
              {icon && iconPosition === 'right' && (
                <span className="shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5">
                  {icon}
                </span>
              )}
            </>
          )}
        </span>
      </motion.button>
    );
  }
);

ShinyButton.displayName = 'ShinyButton';

export default ShinyButton;
