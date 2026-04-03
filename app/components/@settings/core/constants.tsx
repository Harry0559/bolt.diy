import type { TabType } from './types';
import { User, Settings, Bell, Star, Database, List } from 'lucide-react';

export const TAB_ICONS: Record<TabType, React.ComponentType<{ className?: string }>> = {
  profile: User,
  settings: Settings,
  notifications: Bell,
  features: Star,
  data: Database,
  'cloud-providers': Settings,
  'local-providers': Settings,
  github: Settings,
  gitlab: Settings,
  netlify: Settings,
  vercel: Settings,
  supabase: Settings,
  'event-logs': List,
  mcp: Settings,
};

export const TAB_LABELS: Record<TabType, string> = {
  profile: 'Profile',
  settings: 'Settings',
  notifications: 'Notifications',
  features: 'Features',
  data: 'Data Management',
  'cloud-providers': 'Cloud Providers',
  'local-providers': 'Local Providers',
  github: 'GitHub',
  gitlab: 'GitLab',
  netlify: 'Netlify',
  vercel: 'Vercel',
  supabase: 'Supabase',
  'event-logs': 'Event Logs',
  mcp: 'MCP Servers',
};

export const TAB_DESCRIPTIONS: Record<TabType, string> = {
  profile: 'Manage your profile and account settings',
  settings: 'Configure application preferences',
  notifications: 'View and manage your notifications',
  features: 'Explore new and upcoming features',
  data: 'Manage your data and storage',
  'cloud-providers': 'Cloud AI providers (disabled)',
  'local-providers': 'Local AI providers (disabled)',
  github: 'GitHub integration (disabled)',
  gitlab: 'GitLab integration (disabled)',
  netlify: 'Netlify deployment (disabled)',
  vercel: 'Vercel deployment (disabled)',
  supabase: 'Supabase database (disabled)',
  'event-logs': 'View system events and logs',
  mcp: 'MCP servers (disabled)',
};

export const DEFAULT_TAB_CONFIG = [
  { id: 'features', visible: true, window: 'user' as const, order: 0 },
  { id: 'data', visible: true, window: 'user' as const, order: 1 },
  { id: 'notifications', visible: true, window: 'user' as const, order: 2 },
  { id: 'event-logs', visible: true, window: 'user' as const, order: 3 },
];
