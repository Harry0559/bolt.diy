import { atom } from 'nanostores';

export interface SupabaseConnectionState {
  isConnected: boolean;
  selectedProjectId?: string;
  credentials?: { supabaseUrl?: string; anonKey?: string };
  stats?: { projects?: any[] };
}

export const supabaseConnection = atom<SupabaseConnectionState>({
  isConnected: false,
});
