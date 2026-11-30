import React from 'react';
import { NavLink } from 'react-router-dom';
import { NAV_ITEMS } from './navItems';
import { StatusDot } from '@/components/ui/StatusDot';
import { Badge } from '@/components/ui/Badge';
import { useConnection } from '@/hooks/useConnection';
import { cn } from '@/utils/cn';
import { GraduationCap, X } from 'lucide-react';

export interface SidebarProps {
  onCloseMobile?: () => void;
  className?: string;
}

export const Sidebar: React.FC<SidebarProps> = ({ onCloseMobile, className }) => {
  const { state: connState, dataSource, isBackendUnreachable, isStale, dashboardData } = useConnection();
  return (
    <aside
      className={cn(
        'w-[232px] flex flex-col shrink-0 border-r border-line bg-card h-full transition-colors duration-subtle select-none',
        className
      )}
    >
      {/* Brand Header */}
      <div className="h-16 flex items-center justify-between px-4 border-b border-line shrink-0">
        <NavLink
          to="/"
          onClick={onCloseMobile}
          className="flex items-center gap-2.5 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg p-1"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-white shadow-sm transition-transform duration-subtle group-hover:scale-105">
            <GraduationCap className="h-5 w-5" />
          </div>
          <div className="flex flex-col">
            <span className="text-sm font-bold tracking-tight text-content leading-tight">
              Smart Classroom
            </span>
            <span className="text-[10px] font-medium text-muted tracking-wide">
              Kishkinda University
            </span>
          </div>
        </NavLink>

        {/* Mobile close button */}
        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation"
            className="lg:hidden rounded-lg p-2 min-h-[44px] min-w-[44px] flex items-center justify-center text-muted hover:bg-surface hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Navigation Links */}
      <nav aria-label="Main Navigation" className="flex-1 overflow-y-auto px-2 py-3 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === '/'}
              onClick={onCloseMobile}
              className={({ isActive }) =>
                cn(
                  'relative flex items-center gap-3 px-3 py-2.5 min-h-[44px] rounded-lg text-sm transition-colors duration-subtle',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                  isActive
                    ? 'bg-primary/10 text-primary font-semibold before:absolute before:left-0 before:top-2 before:bottom-2 before:w-1 before:bg-primary before:rounded-r'
                    : 'text-muted hover:text-content hover:bg-surface/80 font-medium'
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0 transition-colors" />
              <span className="truncate">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      {/* Bottom Area: Connection State & Project Attribution */}
      <div className="p-3 border-t border-line shrink-0 space-y-2 bg-surface/30">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <StatusDot status={isBackendUnreachable ? 'offline' : connState} pulse size="sm" />
            <span
              className={cn(
                'text-xs font-medium truncate',
                isBackendUnreachable ? 'text-error font-semibold' : 'text-muted'
              )}
            >
              {isBackendUnreachable ? 'Offline' : isStale ? 'Stale' : 'Backend'}
            </span>
          </div>
          <Badge
            variant={isBackendUnreachable ? 'error' : dataSource === 'simulation' ? 'info' : 'success'}
            size="sm"
            pulse={!isBackendUnreachable}
          >
            {isBackendUnreachable ? 'UNREACHABLE' : dataSource.toUpperCase()}
          </Badge>
        </div>

        {/* ESP32 Wi-Fi Auto-Detection Indicator */}
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <StatusDot
              status={
                isBackendUnreachable
                  ? 'offline'
                  : dashboardData?.connection?.esp32_details?.state === 'connected' ||
                    (dataSource === 'hardware' && dashboardData?.connection?.esp32 === 'connected')
                  ? 'live'
                  : dataSource === 'simulation'
                  ? dashboardData?.connection?.esp32 === 'disconnected'
                    ? 'offline'
                    : 'simulation'
                  : 'offline'
              }
              pulse={
                !isBackendUnreachable &&
                (dashboardData?.connection?.esp32_details?.state === 'connected' ||
                  (dataSource === 'hardware' && dashboardData?.connection?.esp32 === 'connected'))
              }
              size="sm"
            />
            <span className="text-xs font-medium text-muted truncate">ESP32</span>
          </div>
          <span
            className={cn(
              'text-[11px] font-semibold num truncate max-w-[100px]',
              !isBackendUnreachable &&
                (dashboardData?.connection?.esp32_details?.state === 'connected' ||
                  (dataSource === 'hardware' && dashboardData?.connection?.esp32 === 'connected'))
                ? 'text-success'
                : dataSource === 'simulation' && dashboardData?.connection?.esp32 !== 'disconnected'
                ? 'text-primary'
                : 'text-muted'
            )}
          >
            {isBackendUnreachable
              ? 'Offline'
              : dashboardData?.connection?.esp32_details?.state === 'connected' ||
                (dataSource === 'hardware' && dashboardData?.connection?.esp32 === 'connected')
              ? 'Connected'
              : dataSource === 'simulation'
              ? dashboardData?.connection?.esp32 === 'disconnected'
                ? 'Disconnected'
                : 'Simulated'
              : 'Searching'}
          </span>
        </div>

        <div className="px-1 pt-1 border-t border-line/50">
          <p className="text-[11px] font-medium text-muted/80 truncate">
            v1.0 · B.Tech CSE Project
          </p>
        </div>
      </div>
    </aside>
  );
};

