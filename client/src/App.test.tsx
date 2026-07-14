import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import App from './App';

vi.mock('./spacetime/connection', () => ({
  connectToSpacetime: () => ({
    disconnect: vi.fn(),
    reducers: {
      createRoom: vi.fn(() => Promise.resolve()),
      joinRoom: vi.fn(() => Promise.resolve()),
      setReady: vi.fn(() => Promise.resolve()),
      leaveRoom: vi.fn(() => Promise.resolve()),
      submitInput: vi.fn(() => Promise.resolve()),
      restartMatch: vi.fn(() => Promise.resolve()),
      addBot: vi.fn(() => Promise.resolve()),
      removeBot: vi.fn(() => Promise.resolve()),
      startMatch: vi.fn(() => Promise.resolve()),
    },
    db: {
      rooms: { roomId: { find: () => undefined }, iter: () => [] },
      roomPlayers: {
        identity: { filter: () => [] },
        iter: () => [],
        onInsert: vi.fn(),
        onDelete: vi.fn(),
        removeOnInsert: vi.fn(),
        removeOnDelete: vi.fn(),
      },
      tanks: { iter: () => [] },
      bullets: { iter: () => [] },
      pickups: { iter: () => [] },
      roundEvents: { iter: () => [] },
      playerStats: { identity: { find: () => undefined } },
    },
    subscriptionBuilder: () => ({
      subscribe: () => ({ unsubscribe: vi.fn() }),
      subscribeToAllTables: vi.fn(),
    }),
  }),
}));

describe('App smoke', () => {
  it('renders the main menu with mode cards and controls', () => {
    render(<App />);
    expect(screen.getByText('Tank Trouble')).toBeInTheDocument();
    expect(screen.getByText('Local Play')).toBeInTheDocument();
    expect(screen.getByText('Host Online')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Join' })).toBeInTheDocument();
    expect(screen.getAllByText(/WASD \+ Space/).length).toBeGreaterThan(0);
  });
});
