import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { NAV_ITEMS } from './navItems';
import { useTheme } from '@/hooks/useTheme';
import { useConnection } from '@/hooks/useConnection';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Tooltip } from '@/components/ui/Tooltip';
import {
  Menu,
  Sun,
  Moon,
  Laptop,
  Bell,
  ChevronRight,
  Wifi,
  WifiOff,
} from 'lucide-react';

export interface TopbarProps {
  onOpenMobileMenu: () => void;
}

export const Topbar: React.FC<TopbarProps> = ({ onOpenMobileMenu }) => {
  const location = useLocation();
  const { theme, setTheme } = useTheme();
  const { dataSource, isBackendUnreachable, isStale, dashboardData } = useConnection();

  // Find active navigation item metadata
  const currentNav =
    NAV_ITEMS.find((item) =>
      item.path === '/'
        ? location.pathname === '/'
        : location.pathname.startsWith(item.path)
    ) || {
      label: location.pathname === '/components-preview' ? 'UI Primitives Preview' : 'Classroom',
      subtitle:
        location.pathname === '/components-preview'
          ? 'Component library preview'
          : 'IoT Energy Automation',
    };

  // Live clock (lazy initializer avoids impure render warning)
  const [currentTime, setCurrentTime] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const formattedTime = currentTime.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const formattedDate = currentTime.toLocaleDateString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

  const toggleTheme = () => {
    if (theme === 'light') setTheme('dark');
    else if (theme === 'dark') setTheme('system');
    else setTheme('light');
  };

  const themeIcon = {
    light: <Sun className="h-4 w-4 text-warning" />,
    dark: <Moon className="h-4 w-4 text-primary" />,
    system: <Laptop className="h-4 w-4 text-muted" />,
  }[theme];

  return (
    <header className="h-16 border-b border-line bg-card/80 backdrop-blur-md px-4 md:px-6 flex items-center justify-between shrink-0 sticky top-0 z-30 transition-colors duration-subtle">
      {/* Left: Mobile hamburger + Page Title & Breadcrumb */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden rounded-lg p-2 min-h-[44px] min-w-[44px] flex items-center justify-center text-muted hover:bg-surface hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="flex flex-col min-w-0">
          {/* Breadcrumb */}
          <nav aria-label="Breadcrumb" className="hidden sm:flex items-center gap-1.5 text-[11px] font-medium text-muted">
            <span>Smart Classroom</span>
            <ChevronRight className="h-3 w-3 text-muted/60" />
            <span className="text-content font-semibold truncate">{currentNav.label}</span>
          </nav>

          {/* Title & Subtitle */}
          <div className="flex items-baseline gap-2 min-w-0">
            <h1 className="text-base sm:text-lg font-bold tracking-tight text-content truncate leading-tight">
              {currentNav.label}
            </h1>
            <span className="hidden md:inline-block text-xs text-muted truncate">
              · {currentNav.subtitle}
            </span>
          </div>
        </div>
      </div>

      {/* Right: Telemetry/Connection Badge, Clock, Notifications, Theme */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {/* Live Date / Time */}
        <div className="hidden sm:flex flex-col items-end text-right pr-1">
          <span className="num text-xs font-semibold text-content tabular-nums tracking-tight">
            {formattedTime}
          </span>
          <span className="text-[10px] font-medium text-muted">
            {formattedDate}
          </span>
        </div>

        {/* ESP32 Auto-Detected Badge */}
        {!isBackendUnreachable &&
          (dashboardData?.connection?.esp32 === 'connected' ||
            dashboardData?.connection?.esp32_details?.state === 'connected') && (
            <Tooltip
              content={`ESP32 Hardware: Connected over Wi-Fi (${dashboardData?.connection?.esp32_details?.ip || 'LAN'})`}
            >
              <div className="hidden sm:flex items-center">
                <Badge variant="success" size="sm" pulse className="cursor-help">
                  <Wifi className="h-3 w-3 mr-1" />
                  ESP32 connected
                </Badge>
              </div>
            </Tooltip>
          )}

        {/* Telemetry connection status badge (PROJECT_CONTEXT: Always show SIMULATION or LIVE badge; Show Backend unreachable when API down) */}
        {isBackendUnreachable ? (
          <Tooltip content="Cannot reach backend API. Check server connection.">
            <div className="flex items-center">
              <Badge variant="error" size="sm" pulse className="cursor-help">
                <WifiOff className="h-3 w-3 mr-1" />
                Backend unreachable
              </Badge>
            </div>
          </Tooltip>
        ) : isStale ? (
          <Tooltip content={`Connection stale: retaining last good telemetry (${dataSource})`}>
            <div className="flex items-center">
              <Badge variant="warning" size="sm" pulse className="cursor-help">
                <Wifi className="h-3 w-3 mr-1" />
                STALE ({dataSource.toUpperCase()})
              </Badge>
            </div>
          </Tooltip>
        ) : dataSource === 'simulation' ? (
          <Tooltip content="Data Source: Simulation Mode (Virtual classroom engine active)">
            <div className="flex items-center">
              <Badge variant="info" size="sm" pulse className="cursor-help">
                <Wifi className="h-3 w-3 mr-1" />
                SIMULATION
              </Badge>
            </div>
          </Tooltip>
        ) : (
          <Tooltip content="Data Source: Live Hardware (ESP32 telemetry connected)">
            <div className="flex items-center">
              <Badge variant="success" size="sm" pulse className="cursor-help">
                <Wifi className="h-3 w-3 mr-1" />
                LIVE
              </Badge>
            </div>
          </Tooltip>
        )}

        {/* Notification Bell */}
        <Tooltip content="No new alerts">
          <Button
            variant="ghost"
            size="sm"
            aria-label="Notifications"
            className="h-9 w-9 min-h-[36px] min-w-[36px] p-0 rounded-lg relative text-muted hover:text-content"
          >
            <Bell className="h-4 w-4" />
            <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-primary" />
          </Button>
        </Tooltip>

        {/* Theme switcher */}
        <Tooltip content={`Theme: ${theme} (click to cycle)`}>
          <Button
            variant="ghost"
            size="sm"
            onClick={toggleTheme}
            aria-label={`Current theme ${theme}. Click to switch.`}
            className="h-9 w-9 min-h-[36px] min-w-[36px] p-0 rounded-lg text-muted hover:text-content"
          >
            {themeIcon}
          </Button>
        </Tooltip>
      </div>
    </header>
  );
};

