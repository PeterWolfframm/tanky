import type { Identity } from 'spacetimedb';
import { DbConnection } from '../module_bindings';

const TOKEN_KEY = 'tank-game-spacetime-token';

function getEnv(name: string, fallback: string) {
  const value = import.meta.env[name as keyof ImportMetaEnv];
  return typeof value === 'string' && value.length > 0 ? value : fallback;
}

export function connectToSpacetime(
  onConnected?: (conn: DbConnection, identity: Identity) => void
): DbConnection {
  const uri = getEnv('VITE_SPACETIME_URI', 'ws://127.0.0.1:3000');
  const databaseName = getEnv('VITE_SPACETIME_DB_NAME', 'tank-game');
  const token = window.localStorage.getItem(TOKEN_KEY) ?? undefined;

  return DbConnection.builder()
    .withUri(uri)
    .withDatabaseName(databaseName)
    .withToken(token)
    .onConnect((conn, identity, nextToken) => {
      window.localStorage.setItem(TOKEN_KEY, nextToken);
      onConnected?.(conn, identity);
    })
    .onConnectError((_ctx, error) => {
      console.error('Spacetime connect failed', error);
    })
    .build();
}
