import { create } from 'zustand';

type MCPSettings = {
  mcpConfig: { mcpServers: Record<string, unknown> };
  maxLLMSteps: number;
};

type Store = {
  isInitialized: boolean;
  settings: MCPSettings;
  serverTools: Record<string, unknown>;
  error: string | null;
  isUpdatingConfig: boolean;
  initialize: () => Promise<void>;
  updateSettings: (settings: MCPSettings) => Promise<void>;
  checkServersAvailabilities: () => Promise<void>;
};

export const useMCPStore = create<Store>()((_set) => ({
  isInitialized: true,
  settings: { maxLLMSteps: 5, mcpConfig: { mcpServers: {} } },
  serverTools: {},
  error: null,
  isUpdatingConfig: false,
  async initialize() {
    /* no-op stub */
  },
  async updateSettings() {
    /* no-op stub */
  },
  async checkServersAvailabilities() {
    /* no-op stub */
  },
}));
