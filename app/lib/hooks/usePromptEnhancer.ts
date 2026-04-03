import { useState } from 'react';

export function usePromptEnhancer() {
  const [enhancingPrompt] = useState(false);
  const [promptEnhanced] = useState(false);

  const resetEnhancer = () => {
    /* no-op stub */
  };

  const enhancePrompt = async () => {
    /* no-op stub */
  };

  return { enhancingPrompt, promptEnhanced, enhancePrompt, resetEnhancer };
}
