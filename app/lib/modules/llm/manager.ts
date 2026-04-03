import type { IProviderSetting } from '~/types/model';
import type { ModelInfo, ProviderInfo } from './types';

export class LLMManager {
  private static _instance: LLMManager;
  private _env: Record<string, string> = {};

  private constructor(_env: Record<string, string>) {
    this._env = _env;
  }

  static getInstance(env: Record<string, string> = {}): LLMManager {
    if (!LLMManager._instance) {
      LLMManager._instance = new LLMManager(env);
    }

    return LLMManager._instance;
  }

  get env() {
    return this._env;
  }

  getAllProviders(): ProviderInfo[] {
    return [];
  }

  getDefaultProvider(): ProviderInfo {
    return {
      name: 'Agent-First',
      staticModels: [],
      getModelInstance: () => {
        throw new Error('LLM providers removed — use backend Agent API');
      },
    };
  }

  getStaticModelListFromProvider(_provider: ProviderInfo): ModelInfo[] {
    return [];
  }

  async getModelListFromProvider(
    _provider: ProviderInfo,
    _options?: {
      apiKeys?: Record<string, string>;
      providerSettings?: Record<string, IProviderSetting>;
      serverEnv?: Record<string, string>;
    },
  ): Promise<ModelInfo[]> {
    return [];
  }

  async updateModelList(_options: {
    apiKeys?: Record<string, string>;
    providerSettings?: Record<string, IProviderSetting>;
    serverEnv?: Record<string, string>;
  }): Promise<ModelInfo[]> {
    return [];
  }
}
