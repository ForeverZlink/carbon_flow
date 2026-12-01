import * as React from 'react';
import * as SwitchPrimitives from '@radix-ui/react-switch';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import {
  X,
  Loader2,
  AlertCircle,
  Inbox,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', isLoading = false, disabled, children, ...props }, ref) => {
    const variants = {
      primary:
        'bg-[#15803D] text-white hover:bg-[#166534] active:bg-[#14532D] border border-[#14532D]/30 shadow-subtle dark:bg-emerald-600 dark:border-emerald-400/30 dark:hover:bg-emerald-500',
      secondary:
        'bg-[#E6F4EA] text-[#14532D] hover:bg-[#D4ECD9] border border-[#B7DFC2] dark:bg-emerald-950/70 dark:text-emerald-200 dark:border-emerald-800/70 dark:hover:bg-emerald-900/70',
      outline:
        'bg-white text-slate-800 hover:bg-[#F3F7F0] hover:border-emerald-700/30 hover:text-[#14532D] border border-[#D5E2D0] shadow-subtle dark:bg-[#0D231B] dark:text-slate-200 dark:border-[#1D4435] dark:hover:bg-[#133227] dark:hover:text-white',
      ghost:
        'bg-transparent text-slate-600 hover:bg-emerald-950/[0.06] hover:text-[#14532D] dark:text-slate-300 dark:hover:bg-emerald-950/50 dark:hover:text-emerald-200',
      danger:
        'bg-crimson-600 text-white hover:bg-crimson-700 border border-crimson-700/20 shadow-subtle',
    };

    const sizes = {
      sm: 'min-h-[34px] h-8 px-3.5 text-xs font-semibold rounded-xl gap-1.5',
      md: 'min-h-[38px] h-9 px-4 text-xs font-semibold rounded-xl gap-2',
      lg: 'min-h-[42px] h-10 px-5 text-sm font-semibold rounded-2xl gap-2',
    };

    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        aria-busy={isLoading || undefined}
        className={cn(
          'inline-flex items-center justify-center transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-slate-950 disabled:opacity-50 disabled:pointer-events-none select-none cursor-pointer',
          variants[variant],
          sizes[size],
          className
        )}
        {...props}
      >
        {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />}
        {children}
      </button>
    );
  }
);
Button.displayName = 'Button';

export function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'animate-pulse rounded-lg bg-slate-200/75 dark:bg-slate-800/80',
        className
      )}
      {...props}
    />
  );
}

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: 'emerald' | 'sage' | 'slate' | 'amber' | 'crimson' | 'outline';
}

export function Badge({ className, variant = 'sage', ...props }: BadgeProps) {
  const variants = {
    emerald: 'bg-emerald-600 text-white border-transparent',
    sage: 'bg-emerald-50 text-emerald-800 border-emerald-200/80 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800/70',
    slate: 'bg-slate-100 text-slate-700 border-slate-200/80 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    amber: 'bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60',
    crimson: 'bg-crimson-50 text-crimson-700 border-crimson-200/70 dark:bg-crimson-950/40 dark:text-red-300 dark:border-red-900/60',
    outline: 'bg-white text-slate-600 border-slate-200/90 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-tight transition-colors',
        variants[variant],
        className
      )}
      {...props}
    />
  );
}

export function Card({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-[#D7E4D2] bg-white/95 text-slate-900 shadow-subtle dark:border-[#1B3F31] dark:bg-[#0D231B]/95 dark:text-slate-100 transition-all',
        className
      )}
      {...props}
    />
  );
}

export const Switch = React.forwardRef<
  React.ElementRef<typeof SwitchPrimitives.Root>,
  React.ComponentPropsWithoutRef<typeof SwitchPrimitives.Root>
>(({ className, ...props }, ref) => (
  <SwitchPrimitives.Root
    className={cn(
      'peer inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950 disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-emerald-600 data-[state=unchecked]:bg-slate-200 dark:data-[state=unchecked]:bg-slate-700',
      className
    )}
    {...props}
    ref={ref}
  >
    <SwitchPrimitives.Thumb
      className={cn(
        'pointer-events-none block h-4 w-4 rounded-full bg-white shadow-sm ring-0 transition-transform data-[state=checked]:translate-x-4 data-[state=unchecked]:translate-x-0'
      )}
    />
  </SwitchPrimitives.Root>
));
Switch.displayName = SwitchPrimitives.Root.displayName;

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogPortal = DialogPrimitive.Portal;
export const DialogClose = DialogPrimitive.Close;

export const DialogOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      'fixed inset-0 z-[1000] bg-slate-950/55 backdrop-blur-[3px] data-[state=open]:animate-in data-[state=closed]:animate-out',
      className
    )}
    {...props}
  />
));
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName;

export const DialogContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content>
>(({ className, children, ...props }, ref) => (
  <DialogPortal>
    <DialogOverlay />
    <DialogPrimitive.Content
      ref={ref}
      className={cn(
        'fixed left-[50%] top-[50%] z-[1001] flex flex-col w-[calc(100vw-2rem)] max-w-xl max-h-[88vh] overflow-y-auto overflow-x-hidden translate-x-[-50%] translate-y-[-50%] gap-4 rounded-3xl border border-slate-200/90 bg-white text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 p-5 sm:p-6 shadow-elevated duration-200',
        className
      )}
      {...props}
    >
      {children}
      <DialogPrimitive.Close
        aria-label="Fechar janela"
        className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 opacity-80 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40"
      >
        <X className="h-4 w-4" />
        <span className="sr-only">Fechar</span>
      </DialogPrimitive.Close>
    </DialogPrimitive.Content>
  </DialogPortal>
));
DialogContent.displayName = DialogPrimitive.Content.displayName;

export interface StatePanelProps {
  variant: 'loading' | 'empty' | 'error' | 'success';
  title: string;
  description?: string;
  action?: React.ReactNode;
  compact?: boolean;
  className?: string;
}

export const StatePanel: React.FC<StatePanelProps> = ({
  variant,
  title,
  description,
  action,
  compact = false,
  className,
}) => {
  const styles = {
    loading:
      'border-slate-200/80 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200',
    empty:
      'border-slate-200/80 bg-slate-50/60 text-slate-700 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300',
    error:
      'border-crimson-200 bg-crimson-50/50 text-crimson-900 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200',
    success:
      'border-emerald-200 bg-emerald-50/60 text-emerald-950 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-200',
  };

  const Icon =
    variant === 'loading'
      ? Loader2
      : variant === 'error'
      ? AlertCircle
      : variant === 'success'
      ? CheckCircle2
      : Inbox;

  const iconClass =
    variant === 'loading'
      ? 'text-emerald-600 animate-spin'
      : variant === 'error'
      ? 'text-crimson-600 dark:text-red-400'
      : variant === 'success'
      ? 'text-emerald-600 dark:text-emerald-400'
      : 'text-slate-400 dark:text-slate-500';

  if (compact) {
    return (
      <div
        role={variant === 'error' ? 'alert' : 'status'}
        className={cn(
          'rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs',
          styles[variant],
          className
        )}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Icon className={cn('h-4 w-4 shrink-0', iconClass)} />
          <div className="min-w-0">
            <span className="font-semibold block">{title}</span>
            {description && (
              <span className="opacity-80 block mt-0.5 break-words">
                {description}
              </span>
            )}
          </div>
        </div>
        {action && <div className="shrink-0 flex items-center gap-2">{action}</div>}
      </div>
    );
  }

  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={cn(
        'rounded-2xl border p-8 sm:p-10 text-center flex flex-col items-center justify-center gap-3',
        styles[variant],
        className
      )}
    >
      <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-700/80 bg-white dark:bg-slate-800/80 shadow-subtle">
        <Icon className={cn('h-5 w-5', iconClass)} />
      </div>
      <div className="max-w-md space-y-1">
        <p className="text-sm font-semibold tracking-tight">{title}</p>
        {description && (
          <p className="text-xs opacity-80 leading-relaxed">{description}</p>
        )}
      </div>
      {action && (
        <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
          {action}
        </div>
      )}
    </div>
  );
};

export interface CollapsibleSectionProps {
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  defaultOpen?: boolean;
  children: React.ReactNode;
  className?: string;
}

export const CollapsibleSection: React.FC<CollapsibleSectionProps> = ({
  title,
  subtitle,
  badge,
  defaultOpen = false,
  children,
  className,
}) => {
  const [open, setOpen] = React.useState(defaultOpen);

  return (
    <Card className={cn('overflow-hidden', className)}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {title}
            </span>
            {badge}
          </div>
          {subtitle && (
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {subtitle}
            </p>
          )}
        </div>
        <span className="p-1.5 rounded-lg text-slate-400 shrink-0">
          {open ? (
            <ChevronUp className="h-4 w-4" />
          ) : (
            <ChevronDown className="h-4 w-4" />
          )}
        </span>
      </button>
      {open && (
        <div className="px-5 pb-5 pt-2 border-t border-slate-100 dark:border-slate-800">
          {children}
        </div>
      )}
    </Card>
  );
};
