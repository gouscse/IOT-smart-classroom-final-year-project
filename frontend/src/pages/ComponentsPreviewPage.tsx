import React, { useState } from 'react';
import {
  Card,
  Badge,
  StatusDot,
  Button,
  Switch,
  Input,
  NumberField,
  Select,
  Tabs,
  Modal,
  ConfirmDialog,
  Toast,
  Skeleton,
  EmptyState,
  ErrorState,
  Tooltip,
  SegmentedControl,
} from '@/components/ui';
import { useTheme } from '@/hooks/useTheme';
import {
  Activity,
  Zap,
  Sliders,
  Moon,
  Sun,
  Laptop,
  Search,
  Bell,
  Trash2,
} from 'lucide-react';

export const ComponentsPreviewPage: React.FC = () => {
  const { theme, setTheme, resolvedTheme } = useTheme();

  // Component states for interactivity in preview
  const [switchState, setSwitchState] = useState(true);
  const [inputVal, setInputVal] = useState('Smart Classroom 101');
  const [numberVal, setNumberVal] = useState<number>(75);
  const [selectVal, setSelectVal] = useState('option-1');
  const [activeTab, setActiveTab] = useState('overview');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [mode, setMode] = useState<'automatic' | 'manual'>('automatic');
  const [buttonLoading, setButtonLoading] = useState(false);

  return (
    <div className="min-h-screen bg-surface text-content p-6 md:p-8 transition-colors duration-subtle">
      {/* Header bar */}
      <div className="mx-auto max-w-6xl mb-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-line pb-6">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-content">
              UI Primitives Preview
            </h1>
            <Badge variant="info">Prompt 4</Badge>
          </div>
          <p className="mt-1 text-sm text-muted">
            Strict design tokens preview in current resolved theme:{' '}
            <span className="font-semibold text-content uppercase">{resolvedTheme}</span>
          </p>
        </div>

        {/* Theme switcher */}
        <div className="flex items-center gap-2">
          <SegmentedControl
            size="sm"
            value={theme}
            onChange={(val) => setTheme(val as 'light' | 'dark' | 'system')}
            options={[
              { value: 'light', label: 'Light', icon: <Sun className="h-3.5 w-3.5" /> },
              { value: 'dark', label: 'Dark', icon: <Moon className="h-3.5 w-3.5" /> },
              { value: 'system', label: 'System', icon: <Laptop className="h-3.5 w-3.5" /> },
            ]}
          />
        </div>
      </div>

      <div className="mx-auto max-w-6xl space-y-8">
        {/* 1. Buttons & Segmented Control */}
        <Card
          title="Buttons & Controls"
          description="Interactive buttons with variants, sizes, loading state, and segmented selection."
        >
          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="primary" icon={<Zap className="h-4 w-4" />}>
                Primary Action
              </Button>
              <Button variant="secondary" icon={<Sliders className="h-4 w-4" />}>
                Secondary
              </Button>
              <Button variant="ghost">Ghost Button</Button>
              <Button variant="danger" icon={<Trash2 className="h-4 w-4" />}>
                Danger
              </Button>
              <Button
                variant="primary"
                loading={buttonLoading}
                onClick={() => {
                  setButtonLoading(true);
                  setTimeout(() => setButtonLoading(false), 1500);
                }}
              >
                {buttonLoading ? 'Loading...' : 'Click for Loading State'}
              </Button>
              <Button variant="secondary" disabled>
                Disabled
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-muted uppercase">Sizes:</span>
                <Button size="sm">Small (sm)</Button>
                <Button size="md">Medium (md)</Button>
                <Button size="lg">Large (lg)</Button>
              </div>

              <div className="flex items-center gap-2 ml-auto">
                <span className="text-xs font-semibold text-muted uppercase">Control Mode:</span>
                <SegmentedControl
                  value={mode}
                  onChange={(val) => setMode(val as 'automatic' | 'manual')}
                  options={[
                    { value: 'automatic', label: 'Automatic' },
                    { value: 'manual', label: 'Manual' },
                  ]}
                />
              </div>
            </div>
          </div>
        </Card>

        {/* 2. Badges & Status Dots */}
        <Card
          title="Badges & Status Indicators"
          description="Hardware/system states and connection indicators per PROJECT_CONTEXT."
        >
          <div className="space-y-6">
            <div>
              <h4 className="text-xs font-semibold uppercase text-muted tracking-wider mb-3">
                Badge Variants
              </h4>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="success">success</Badge>
                <Badge variant="warning">warning</Badge>
                <Badge variant="error">error</Badge>
                <Badge variant="neutral">neutral</Badge>
                <Badge variant="info">info</Badge>
                <Badge variant="success" pulse>
                  LIVE (pulsing)
                </Badge>
                <Badge variant="info" pulse>
                  SIMULATION
                </Badge>
              </div>
            </div>

            <div className="border-t border-line pt-4">
              <h4 className="text-xs font-semibold uppercase text-muted tracking-wider mb-3">
                Connection & Row Status Dots
              </h4>
              <div className="flex flex-wrap items-center gap-6">
                <StatusDot status="live" label="live" />
                <StatusDot status="simulation" label="simulation" />
                <StatusDot status="connecting" label="connecting" />
                <StatusDot status="offline" label="offline" />
                <StatusDot status="stale" label="stale" />
                <StatusDot status="sensor_error" label="sensor_error" />
              </div>
            </div>
          </div>
        </Card>

        {/* 3. Form Inputs */}
        <Card
          title="Form Controls"
          description="Accessible text input, number field with units, custom select, and switch toggle."
        >
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <Input
              label="Classroom Name"
              value={inputVal}
              onChange={(e) => setInputVal(e.target.value)}
              startIcon={<Search className="h-4 w-4" />}
              helperText="Identifies the physical classroom"
            />

            <Input
              label="Invalid Field"
              defaultValue="Invalid value"
              error="Value exceeds threshold"
            />

            <NumberField
              label="Fan Power"
              value={numberVal}
              unit="W"
              onChange={(val) => setNumberVal(val)}
              helperText="Default 75W per fan"
            />

            <Select
              label="LDR Dark Trigger"
              value={selectVal}
              onChange={(val) => setSelectVal(val)}
              options={[
                { value: 'option-1', label: 'Dark when below threshold' },
                { value: 'option-2', label: 'Dark when above threshold' },
              ]}
              helperText="Configurable direction"
            />
          </div>

          <div className="mt-6 border-t border-line pt-6 flex flex-wrap items-center gap-8">
            <Switch
              checked={switchState}
              onCheckedChange={setSwitchState}
              label="Automatic Power Optimization"
              description="Automatically turn off fans/lights after motion timeout"
            />

            <Switch
              checked={false}
              disabled
              onCheckedChange={() => {}}
              label="Disabled Control (Hardware Offline)"
            />
          </div>
        </Card>

        {/* 4. Tabs & Tooltips */}
        <Card
          title="Tabs & Tooltips"
          description="ARIA compliant tab navigation and keyboard/hover tooltips."
        >
          <div className="space-y-6">
            <Tabs
              activeTab={activeTab}
              onChange={setActiveTab}
              tabs={[
                { id: 'overview', label: 'Overview', icon: <Activity className="h-4 w-4" /> },
                {
                  id: 'telemetry',
                  label: 'Telemetry',
                  badge: <Badge size="sm" variant="info">3 rows</Badge>,
                },
                { id: 'settings', label: 'Settings', icon: <Sliders className="h-4 w-4" /> },
              ]}
            />

            <div className="p-4 rounded-lg bg-surface/60 border border-line flex items-center justify-between">
              <span className="text-sm text-content">
                Currently showing tab: <strong className="text-primary uppercase">{activeTab}</strong>
              </span>

              <div className="flex items-center gap-4">
                <Tooltip content="Tooltip positioned on top" position="top">
                  <Button variant="secondary" size="sm">
                    Hover (Top)
                  </Button>
                </Tooltip>

                <Tooltip content="Tooltip positioned on bottom" position="bottom">
                  <Button variant="secondary" size="sm">
                    Hover (Bottom)
                  </Button>
                </Tooltip>
              </div>
            </div>
          </div>
        </Card>

        {/* 5. Modals & Dialogs */}
        <Card
          title="Modals & Dialogs"
          description="Modal windows with focus trap, backdrop blur, and Escape key dismissal."
        >
          <div className="flex flex-wrap items-center gap-4">
            <Button variant="secondary" onClick={() => setIsModalOpen(true)}>
              Open Standard Modal
            </Button>
            <Button variant="danger" onClick={() => setIsConfirmOpen(true)}>
              Open Confirm Dialog
            </Button>
          </div>

          <Modal
            isOpen={isModalOpen}
            onClose={() => setIsModalOpen(false)}
            title="Classroom Configuration"
            description="Adjust device threshold parameters."
            footer={
              <Button variant="primary" onClick={() => setIsModalOpen(false)}>
                Save Changes
              </Button>
            }
          >
            <p className="text-sm text-muted leading-relaxed">
              This modal adheres to WCAG specifications with <code className="text-xs bg-surface px-1 py-0.5 rounded">aria-modal="true"</code>,
              backdrop click dismissal, and visible keyboard focus rings.
            </p>
          </Modal>

          <ConfirmDialog
            isOpen={isConfirmOpen}
            onClose={() => setIsConfirmOpen(false)}
            onConfirm={() => {
              alert('Reset action confirmed!');
              setIsConfirmOpen(false);
            }}
            variant="danger"
            title="Reset Energy Data?"
            description="Are you sure you want to reset all energy counters? This action cannot be undone."
            confirmText="Yes, Reset"
          />
        </Card>

        {/* 6. Notifications / Toasts */}
        <Card
          title="Notifications & Toasts"
          description="Toast alerts for success, warning, error, and informational messages."
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Toast
              type="success"
              title="Telemetry received"
              message="ESP32 reported 27.4°C, 62.5% RH, LDR 2450."
            />
            <Toast
              type="info"
              title="Simulation Mode Active"
              message="Running autonomous virtual classroom routine."
            />
            <Toast
              type="warning"
              title="Stale Sensor Data"
              message="No telemetry received in the last 15 seconds."
            />
            <Toast
              type="error"
              title="Sensor Malfunction"
              message="PIR row 2 sensor reading out of valid bounds."
            />
          </div>
        </Card>

        {/* 7. Skeleton, Empty & Error States */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Card title="Skeleton Loaders" description="Content loading placeholders.">
            <div className="space-y-3">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-8 w-full" />
              <div className="flex gap-3">
                <Skeleton variant="circular" className="h-10 w-10 shrink-0" />
                <div className="space-y-2 flex-1">
                  <Skeleton className="h-3.5 w-1/2" />
                  <Skeleton className="h-3.5 w-full" />
                </div>
              </div>
            </div>
          </Card>

          <Card title="Empty State" description="When records are not present.">
            <EmptyState
              title="No events logged yet"
              description="Motion logs will appear here once sensors detect activity."
              action={
                <Button size="sm" variant="secondary" icon={<Bell className="h-3.5 w-3.5" />}>
                  Enable Alerts
                </Button>
              }
            />
          </Card>

          <Card title="Error State" description="For API or component load failures.">
            <ErrorState
              title="Connection Lost"
              message="Unable to communicate with the FastAPI backend at http://localhost:8000."
              onRetry={() => alert('Retrying backend connection...')}
            />
          </Card>
        </div>
      </div>
    </div>
  );
};

export default ComponentsPreviewPage;

