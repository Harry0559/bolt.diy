// eslint-disable-next-line @typescript-eslint/naming-convention
export const PromptLibrary = {
  getList: () => [{ id: 'default', label: 'Default (Agent-First)', get: () => '' }],
  getPrompById: (id: string) => {
    return { id, label: 'Default', get: () => '' };
  },
};
