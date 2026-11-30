import React from 'react';
import { cn } from '@/utils/cn';

export interface CardProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  title?: React.ReactNode;
  description?: React.ReactNode;
  headerAction?: React.ReactNode;
  footer?: React.ReactNode;
}

export const Card = React.forwardRef<HTMLDivElement, CardProps>(
  ({ className, title, description, headerAction, footer, children, ...props }, ref) => {
    const hasHeader = title || description || headerAction;
    return (
      <div
        ref={ref}
        className={cn(
          'rounded-card border border-line bg-card text-content shadow-sm transition-colors duration-subtle',
          className
        )}
        {...props}
      >
        {hasHeader && (
          <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
            <div>
              {title && <h3 className="text-base font-semibold text-content">{title}</h3>}
              {description && <p className="mt-1 text-sm text-muted">{description}</p>}
            </div>
            {headerAction && <div className="shrink-0">{headerAction}</div>}
          </div>
        )}
        <div className="p-5">{children}</div>
        {footer && (
          <div className="border-t border-line bg-surface/50 px-5 py-3 rounded-b-card">
            {footer}
          </div>
        )}
      </div>
    );
  }
);
Card.displayName = 'Card';
