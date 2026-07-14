import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import App from './App';

vi.mock('./spacetime/connection', () => ({
  connectToSpacetime: () => ({
    disconnect: vi.fn(),
    reducers: {
      createRoom: vi.fn(),
      joinRoom: vi.fn(),
      setReady: vi.fn(),
      leaveRoom: vi.fn(),
      submitInput: vi.fn(),
      restartMatch: vi.fn(),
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
    },
    subscriptionBuilder: () => ({
      subscribe: () => ({ unsubscribe: vi.fn() }),
      subscribeToAllTables: vi.fn(),
    }),
  }),
}));

describe('App smoke', () => {
  it('renders lobby controls and control hints', () => {
    render(<App />);
    expect(screen.getByText('Tank Trouble Clone')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create Local Room' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create Online Room' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Join' })).toBeInTheDocument();
    expect(screen.getByText(/P1: WASD\+Space/)).toBeInTheDocument();
  });
});
