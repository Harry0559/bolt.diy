interface WebContainerContext {
  loaded: boolean;
}

export const webcontainerContext: WebContainerContext = import.meta.hot?.data.webcontainerContext ?? {
  loaded: false,
};

if (import.meta.hot) {
  import.meta.hot.data.webcontainerContext = webcontainerContext;
}

/**
 * Stub: WebContainer removed for Agent-First-App-DevKit.
 * Exports a never-resolving promise (same behavior as SSR mode).
 * All stores that depend on this will import it without crashing,
 * but WebContainer-dependent operations will simply never execute.
 */
export const webcontainer: Promise<any> = new Promise(() => {
  /* never resolves */
});

if (import.meta.hot) {
  import.meta.hot.data.webcontainer = webcontainer;
}
