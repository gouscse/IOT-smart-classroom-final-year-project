/**
 * frontend/src/pages/History.tsx
 * Event Log & System Audit History Dashboard.
 *
 * Adheres strictly to docs/PROJECT_CONTEXT.md & Prompt 20 requirements:
 * - Filter bar: Date range (from/to), event type, row, debounced search
 * - Desktop table with time, type badge, row, message, source badge (SIMULATION/HARDWARE), pagination
 * - Mobile view with responsive stacked cards
 * - Types: sensor reading, row activity, device state change, energy record, manual command, connection change, error
 * - Empty state: "No records for these filters"
 * - Never fabricates data; displays authentic timestamps (.num class)
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  Search,
  RefreshCw,
  X,
  ChevronLeft,
  ChevronRight,
  Activity,
  Zap,
  Sliders,
  AlertTriangle,
  Radio,
  Wifi,
  Cpu,
  FileText,
} from 'lucide-react';
import { useHistory } from '@/hooks/useHistory';
import { Card } from '@/components/ui/Card';
import { Badge, BadgeVariant } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { cn } from '@/utils/cn';

// Event Type configuration mapping to label, badge variant, and icon
const TYPE_CONFIG: Record<
  string,
  {
    label: string;
    variant: BadgeVariant;
    icon: React.ReactNode;
  }
> = {
  device_state_change: {
    label: 'Device State',
    variant: 'info',
    icon: <Zap className="h-3 w-3" />,
  },
  row_activity: {
    label: 'Row Activity',
    variant: 'success',
    icon: <Activity className="h-3 w-3" />,
  },
  device_command: {
    label: 'Manual Command',
    variant: 'warning',
    icon: <Sliders className="h-3 w-3" />,
  },
  manual_command: {
    label: 'Manual Command',
    variant: 'warning',
    icon: <Sliders className="h-3 w-3" />,
  },
  sensor_reading: {
    label: 'Sensor Telemetry',
    variant: 'info',
    icon: <Radio className="h-3 w-3" />,
  },
  energy_record: {
    label: 'Energy Record',
    variant: 'success',
    icon: <Zap className="h-3 w-3" />,
  },
  connection_change: {
    label: 'Connection Event',
    variant: 'warning',
    icon: <Wifi className="h-3 w-3" />,
  },
  error: {
    label: 'System Error',
    variant: 'error',
    icon: <AlertTriangle className="h-3 w-3" />,
  },
  settings_change: {
    label: 'Settings Change',
    variant: 'neutral',
    icon: <FileText className="h-3 w-3" />,
  },
  device_override: {
    label: 'Device Override',
    variant: 'warning',
    icon: <Sliders className="h-3 w-3" />,
  },
  device_override_cancel: {
    label: 'Override Cancelled',
    variant: 'info',
    icon: <Sliders className="h-3 w-3" />,
  },
  device_override_expired: {
    label: 'Override Expired',
    variant: 'neutral',
    icon: <Sliders className="h-3 w-3" />,
  },
  all_off: {
    label: 'All OFF',
    variant: 'error',
    icon: <AlertTriangle className="h-3 w-3" />,
  },
  system: {
    label: 'System Event',
    variant: 'neutral',
    icon: <Cpu className="h-3 w-3" />,
  },
  esp32_discovered: {
    label: 'ESP32 Discovered',
    variant: 'success',
    icon: <Wifi className="h-3 w-3" />,
  },
  esp32_ip_change: {
    label: 'ESP32 IP Change',
    variant: 'info',
    icon: <Wifi className="h-3 w-3" />,
  },
};

export const History: React.FC = () => {
  // Local filter states
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedType, setSelectedType] = useState<string>('');
  const [selectedRow, setSelectedRow] = useState<string>('');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(20);

  // Hook for querying history from backend
  const { history, isLoading, refetch, setFilters } = useHistory({
    page: 1,
    page_size: 20,
  });

  // Debounced search query handler (300ms delay)
  useEffect(() => {
    const handler = setTimeout(() => {
      setFilters((prev) => ({
        ...prev,
        q: searchTerm.trim() || undefined,
        type: selectedType || undefined,
        row: selectedRow ? parseInt(selectedRow, 10) : undefined,
        from: fromDate ? new Date(`${fromDate}T00:00:00Z`).toISOString() : undefined,
        to: toDate ? new Date(`${toDate}T23:59:59Z`).toISOString() : undefined,
        page,
        page_size: pageSize,
      }));
    }, 300);

    return () => clearTimeout(handler);
  }, [searchTerm, selectedType, selectedRow, fromDate, toDate, page, pageSize, setFilters]);

  // Reset all filters to default
  const handleClearFilters = useCallback(() => {
    setSearchTerm('');
    setSelectedType('');
    setSelectedRow('');
    setFromDate('');
    setToDate('');
    setPage(1);
  }, []);

  // Preset Date Range Shortcuts
  const applyDatePreset = (preset: 'today' | '7d' | '30d') => {
    const now = new Date();
    const toIso = now.toISOString().split('T')[0];
    let from = new Date();

    if (preset === 'today') {
      from = now;
    } else if (preset === '7d') {
      from.setDate(now.getDate() - 7);
    } else if (preset === '30d') {
      from.setDate(now.getDate() - 30);
    }

    const fromIso = from.toISOString().split('T')[0];
    setFromDate(fromIso);
    setToDate(toIso);
    setPage(1);
  };

  // Format ISO timestamp into clean tabular string
  const formatTimestamp = (iso: string) => {
    try {
      const d = new Date(iso);
      return d.toLocaleString([], {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      });
    } catch {
      return iso;
    }
  };

  const items = history?.items ?? [];
  const totalItems = history?.total ?? 0;
  const totalPages = history?.total_pages ?? 1;

  const startRecord = totalItems === 0 ? 0 : (page - 1) * pageSize + 1;
  const endRecord = Math.min(page * pageSize, totalItems);

  const hasActiveFilters = Boolean(
    searchTerm || selectedType || selectedRow || fromDate || toDate
  );

  return (
    <div className="space-y-6 animate-in fade-in-0 duration-subtle">
      {/* ─── PAGE HEADER ─────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-line">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-content">
              Event Log & Audit History
            </h1>
            <Badge variant="neutral" size="sm">
              {totalItems} Recorded Events
            </Badge>
          </div>
          <p className="text-xs sm:text-sm text-muted mt-1">
            Chronological audit trail of sensor telemetry, relay state transitions, manual commands, and system diagnostics
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          {hasActiveFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleClearFilters}
              className="text-xs text-muted hover:text-content"
            >
              <X className="h-3.5 w-3.5 mr-1" />
              Clear Filters
            </Button>
          )}

          <Button
            variant="secondary"
            size="sm"
            onClick={() => void refetch()}
          >
            <RefreshCw className={cn('h-3.5 w-3.5 mr-1.5', isLoading && 'animate-spin')} />
            Refresh
          </Button>
        </div>
      </div>

      {/* ─── FILTER BAR ─────────────────────────────────────────────────── */}
      <Card className="border-line bg-card shadow-sm p-4 space-y-4">
        {/* Search Input */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1">
            <Input
              type="text"
              placeholder="Search message text (e.g. 'fan1 turned ON', 'motion detected', 'settings')..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
              }}
              startIcon={<Search className="h-4 w-4" />}
              endIcon={
                searchTerm ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchTerm('');
                      setPage(1);
                    }}
                    className="p-1 text-muted hover:text-content"
                    aria-label="Clear search"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                ) : undefined
              }
              fullWidth
            />
          </div>
        </div>

        {/* Structured Filters: Event Type, Row, From Date, To Date, Page Size */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3 pt-1 border-t border-line/60">
          {/* Event Type Filter */}
          <Select
            label="Event Type"
            value={selectedType}
            onChange={(val) => {
              setSelectedType(val);
              setPage(1);
            }}
            options={[
              { value: '', label: 'All Event Types' },
              { value: 'device_state_change', label: 'Device State Change' },
              { value: 'device_command', label: 'Manual Command' },
              { value: 'device_override', label: 'Device Override' },
              { value: 'device_override_cancel', label: 'Override Cancelled' },
              { value: 'device_override_expired', label: 'Override Expired' },
              { value: 'all_off', label: 'All OFF Override' },
              { value: 'settings_change', label: 'Settings Change' },
              { value: 'esp32_discovered', label: 'ESP32 Discovered' },
              { value: 'esp32_ip_change', label: 'ESP32 IP Change' },
              { value: 'system', label: 'System Event' },
            ]}
          />

          {/* Target Row Filter */}
          <Select
            label="Target Zone"
            value={selectedRow}
            onChange={(val) => {
              setSelectedRow(val);
              setPage(1);
            }}
            options={[
              { value: '', label: 'All Zones / Global' },
              { value: '1', label: 'Row 1' },
              { value: '2', label: 'Row 2' },
              { value: '3', label: 'Row 3' },
            ]}
          />

          {/* From Date */}
          <div>
            <label className="text-xs font-semibold uppercase tracking-wider text-muted block mb-1.5">
              From Date
            </label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setPage(1);
              }}
              className="h-9 w-full rounded-lg border border-line bg-card px-3 text-xs text-content focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          {/* To Date */}
          <div>
            <label className="text-xs font-semibold uppercase tracking-wider text-muted block mb-1.5">
              To Date
            </label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setPage(1);
              }}
              className="h-9 w-full rounded-lg border border-line bg-card px-3 text-xs text-content focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          {/* Page Size */}
          <Select
            label="Records Per Page"
            value={pageSize.toString()}
            onChange={(val) => {
              setPageSize(parseInt(val, 10));
              setPage(1);
            }}
            options={[
              { value: '20', label: '20 per page' },
              { value: '50', label: '50 per page' },
              { value: '100', label: '100 per page' },
            ]}
          />
        </div>

        {/* Quick Date Shortcuts Bar */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-line/60 text-xs text-muted">
          <span className="font-semibold text-content">Quick Range:</span>
          <button
            type="button"
            onClick={() => applyDatePreset('today')}
            className="px-2.5 py-1 rounded-md bg-surface hover:bg-line border border-line text-content transition-colors"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => applyDatePreset('7d')}
            className="px-2.5 py-1 rounded-md bg-surface hover:bg-line border border-line text-content transition-colors"
          >
            Past 7 Days
          </button>
          <button
            type="button"
            onClick={() => applyDatePreset('30d')}
            className="px-2.5 py-1 rounded-md bg-surface hover:bg-line border border-line text-content transition-colors"
          >
            Past 30 Days
          </button>
          {(fromDate || toDate) && (
            <button
              type="button"
              onClick={() => {
                setFromDate('');
                setToDate('');
                setPage(1);
              }}
              className="px-2.5 py-1 rounded-md text-muted hover:text-error transition-colors"
            >
              Reset Dates
            </button>
          )}
        </div>
      </Card>

      {/* ─── DATA TABLE (DESKTOP) & STACKED CARDS (MOBILE) ───────────────── */}
      <Card className="border-line bg-card shadow-sm overflow-hidden p-0">
        {isLoading && items.length === 0 ? (
          <div className="p-6 space-y-4">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : items.length === 0 ? (
          <div className="py-12 px-4">
            <EmptyState
              title="No records for these filters"
              description="No event logs match the current search criteria or date window. Adjust your filters or reset to view all system events."
              action={
                hasActiveFilters ? (
                  <Button variant="secondary" size="sm" onClick={handleClearFilters}>
                    Clear All Filters
                  </Button>
                ) : undefined
              }
            />
          </div>
        ) : (
          <>
            {/* DESKTOP TABLE VIEW */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-line bg-surface/60 text-muted font-semibold uppercase tracking-wider">
                    <th scope="col" className="py-3 px-4 w-44">
                      Timestamp
                    </th>
                    <th scope="col" className="py-3 px-4 w-44">
                      Event Type
                    </th>
                    <th scope="col" className="py-3 px-4 w-28">
                      Zone
                    </th>
                    <th scope="col" className="py-3 px-4 w-32">
                      Source IP
                    </th>
                    <th scope="col" className="py-3 px-4">
                      Log Message
                    </th>
                    <th scope="col" className="py-3 px-4 w-32 text-right">
                      Source
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60">
                  {items.map((item) => {
                    const typeMeta = TYPE_CONFIG[item.type] || {
                      label: item.type,
                      variant: 'neutral' as BadgeVariant,
                      icon: <Activity className="h-3 w-3" />,
                    };
                    const isSim = item.data_source === 'simulation';

                    return (
                      <tr
                        key={`history-row-${item.id}`}
                        className="hover:bg-surface/50 transition-colors"
                      >
                        {/* Timestamp */}
                        <td className="py-3 px-4 font-mono num text-muted whitespace-nowrap">
                          {formatTimestamp(item.ts)}
                        </td>

                        {/* Event Type Badge */}
                        <td className="py-3 px-4 whitespace-nowrap">
                          <Badge variant={typeMeta.variant} size="sm">
                            {typeMeta.icon}
                            <span className="ml-1">{typeMeta.label}</span>
                          </Badge>
                        </td>

                        {/* Target Row */}
                        <td className="py-3 px-4 whitespace-nowrap font-medium text-content">
                          {item.row ? (
                            <span className="px-2 py-0.5 rounded bg-surface border border-line text-[11px]">
                              Row {item.row}
                            </span>
                          ) : (
                            <span className="text-muted/60 text-[11px]">—</span>
                          )}
                        </td>

                        {/* Source IP */}
                        <td className="py-3 px-4 whitespace-nowrap font-mono text-[11px] text-muted">
                          {item.source_ip ? (
                            <span className="px-1.5 py-0.5 rounded bg-surface border border-line">
                              {item.source_ip}
                            </span>
                          ) : (
                            <span className="text-muted/50">—</span>
                          )}
                        </td>

                        {/* Log Message */}
                        <td className="py-3 px-4 text-content font-medium leading-relaxed">
                          {item.message}
                        </td>

                        {/* Data Source Badge */}
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <Badge
                            variant={isSim ? 'info' : 'success'}
                            size="sm"
                          >
                            {isSim ? 'SIMULATION' : 'HARDWARE'}
                          </Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* MOBILE STACKED CARDS VIEW */}
            <div className="md:hidden divide-y divide-line/60">
              {items.map((item) => {
                const typeMeta = TYPE_CONFIG[item.type] || {
                  label: item.type,
                  variant: 'neutral' as BadgeVariant,
                  icon: <Activity className="h-3 w-3" />,
                };
                const isSim = item.data_source === 'simulation';

                return (
                  <div key={`history-card-${item.id}`} className="p-4 space-y-2">
                    {/* Top Row: Time & Source */}
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono num text-muted">
                        {formatTimestamp(item.ts)}
                      </span>
                      <Badge variant={isSim ? 'info' : 'success'} size="sm">
                        {isSim ? 'SIMULATION' : 'HARDWARE'}
                      </Badge>
                    </div>

                    {/* Middle Row: Type & Zone & IP */}
                    <div className="flex items-center flex-wrap gap-2">
                      <Badge variant={typeMeta.variant} size="sm">
                        {typeMeta.icon}
                        <span className="ml-1">{typeMeta.label}</span>
                      </Badge>
                      {item.row && (
                        <span className="px-2 py-0.5 rounded bg-surface border border-line text-[11px] text-content font-medium">
                          Row {item.row}
                        </span>
                      )}
                      {item.source_ip && (
                        <span className="px-1.5 py-0.5 rounded bg-surface border border-line text-[10px] font-mono text-muted">
                          IP: {item.source_ip}
                        </span>
                      )}
                    </div>

                    {/* Message */}
                    <p className="text-xs font-medium text-content leading-relaxed pt-1">
                      {item.message}
                    </p>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {/* ─── PAGINATION CONTROLS ─────────────────────────────────────────── */}
        {totalItems > 0 && (
          <div className="py-3.5 px-4 border-t border-line bg-surface/30 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
            <span className="text-muted num">
              Showing <strong className="text-content">{startRecord}</strong> to{' '}
              <strong className="text-content">{endRecord}</strong> of{' '}
              <strong className="text-content">{totalItems}</strong> recorded events
            </span>

            <div className="flex items-center gap-2">
              <span className="text-muted mr-1">
                Page <strong className="text-content">{page}</strong> of{' '}
                <strong className="text-content">{totalPages}</strong>
              </span>

              <Button
                variant="secondary"
                size="sm"
                disabled={page <= 1 || isLoading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                aria-label="Previous page"
              >
                <ChevronLeft className="h-4 w-4 mr-0.5" />
                Previous
              </Button>

              <Button
                variant="secondary"
                size="sm"
                disabled={page >= totalPages || isLoading}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                aria-label="Next page"
              >
                Next
                <ChevronRight className="h-4 w-4 ml-0.5" />
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
};

export default History;
