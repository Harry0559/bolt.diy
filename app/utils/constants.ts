import type { Template } from '~/types/template';
import type { ProviderInfo } from '~/lib/modules/llm/types';

export const WORK_DIR_NAME = 'project';
export const WORK_DIR = `/home/${WORK_DIR_NAME}`;
export const MODIFICATIONS_TAG_NAME = 'bolt_file_modifications';
export const MODEL_REGEX = /^\[Model: (.*?)\]\n\n/;
export const PROVIDER_REGEX = /\[Provider: (.*?)\]\n\n/;
export const DEFAULT_MODEL = 'agent-first';
export const PROMPT_COOKIE_KEY = 'cachedPrompt';
export const TOOL_EXECUTION_APPROVAL = {
  APPROVE: 'Yes, approved.',
  REJECT: 'No, rejected.',
} as const;
export const TOOL_NO_EXECUTE_FUNCTION = 'Error: No execute function found on tool';
export const TOOL_EXECUTION_DENIED = 'Error: User denied access to tool execution';
export const TOOL_EXECUTION_ERROR = 'Error: An error occured while calling tool';

export const PROVIDER_LIST: ProviderInfo[] = [];

export const DEFAULT_PROVIDER: ProviderInfo = {
  name: 'Agent-First',
  staticModels: [],
  getModelInstance: () => {
    throw new Error('LLM providers removed — use backend Agent API');
  },
};

export const providerBaseUrlEnvKeys: Record<string, { baseUrlKey?: string; apiTokenKey?: string }> = {};

export const STARTER_TEMPLATES: Template[] = [];
