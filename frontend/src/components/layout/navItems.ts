import React from 'react';
import {
  LayoutDashboard,
  LayoutGrid,
  Cpu,
  Zap,
  SlidersHorizontal,
  History,
  Settings,
  Server,
} from 'lucide-react';

export interface NavItem {
  path: string;
  label: string;
  shortLabel?: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  isPrimaryBottomNav?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  {
    path: '/',
    label: 'Dashboard',
    shortLabel: 'Dashboard',
    subtitle: 'Real-time occupancy & energy monitoring',
    icon: LayoutDashboard,
    isPrimaryBottomNav: true,
  },
  {
    path: '/classroom',
    label: 'Classroom Visual',
    shortLabel: 'Classroom',
    subtitle: 'Interactive 3-row physical spatial layout',
    icon: LayoutGrid,
  },
  {
    path: '/sensors',
    label: 'Sensors',
    shortLabel: 'Sensors',
    subtitle: 'PIR motion, DHT22 temp/humidity & LDR',
    icon: Cpu,
    isPrimaryBottomNav: true,
  },
  {
    path: '/energy',
    label: 'Energy Analytics',
    shortLabel: 'Energy',
    subtitle: 'Estimated consumption, cost & savings',
    icon: Zap,
    isPrimaryBottomNav: true,
  },
  {
    path: '/control',
    label: 'Device Control',
    shortLabel: 'Control',
    subtitle: 'Automatic control & manual overrides',
    icon: SlidersHorizontal,
    isPrimaryBottomNav: true,
  },
  {
    path: '/history',
    label: 'History & Logs',
    shortLabel: 'History',
    subtitle: 'Telemetry timeline and automation log',
    icon: History,
  },
  {
    path: '/settings',
    label: 'Settings',
    shortLabel: 'Settings',
    subtitle: 'Thresholds, tariffs & hardware GPIOs',
    icon: Settings,
  },
  {
    path: '/status',
    label: 'System Status',
    shortLabel: 'Status',
    subtitle: 'FastAPI health, ESP32 status & diagnostic',
    icon: Server,
  },
];

