export interface PlayerLookupResult {
  exists: boolean;
  message: string;
}

export type PlayerLookupHandler = (name: string) => Promise<PlayerLookupResult>;
