import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Cpu,
  SlidersHorizontal,
  Zap,
  MoreHorizontal,
} from 'lucide-react';
import { cn } from '@/utils/cn';

export interface BottomNavProps {
  onOpenMore: () => void;
  isMoreActive?: boolean;
}

export const BottomNav: React.FC<BottomNavProps> = ({ onOpenMore, isMoreActive = false }) => {
  const items = [
    { path: '/', label: 'Dashboard', icon: LayoutDashboard },
    { path: '/sensors', label: 'Sensors', icon: Cpu },
    { path: '/control', label: 'Control', icon: SlidersHorizontal },
    { path: '/energy', label: 'Energy', icon: Zap },
  ];

  return (
    <nav
      aria-label="Mobile Bottom Navigation"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 border-t border-line bg-card/95 backdrop-blur-md px-2 flex items-center justify-around transition-colors duration-subtle"
    >
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === '/'}
            className={({ isActive }) =>
              cn(
                'flex flex-col items-center justify-center flex-1 h-full py-1 gap-1 text-[11px] font-medium transition-colors duration-subtle',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg',
                isActive
                  ? 'text-primary font-semibold'
                  : 'text-muted hover:text-content'
              )
            }
          >
            <Icon className="h-4 w-4" />
            <span className="truncate">{item.label}</span>
          </NavLink>
        );
      })}

      {/* 5th item: More */}
      <button
        type="button"
        onClick={onOpenMore}
        aria-label="Open more navigation options"
        className={cn(
          'flex flex-col items-center justify-center flex-1 h-full py-1 gap-1 text-[11px] font-medium transition-colors duration-subtle',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg',
          isMoreActive ? 'text-primary font-semibold' : 'text-muted hover:text-content'
        )}
      >
        <MoreHorizontal className="h-4 w-4" />
        <span className="truncate">More</span>
      </button>
    </nav>
  );
};

