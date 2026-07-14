import type { RoundEventView, TankView } from './types';

export type AnnouncerMessage = {
  id: number;
  text: string;
  tone: 'info' | 'hit' | 'streak' | 'win' | 'pickup';
};

function nameForSeat(tanks: TankView[], seat: number): string {
  return tanks.find((tank) => tank.seat === seat)?.name ?? `P${seat + 1}`;
}

const PICKUP_LABELS: Record<string, string> = {
  rapid_fire: 'Rapid Fire',
  shield: 'Shield',
  spread: 'Spread Shot',
  speed_boost: 'Speed Boost',
  mega_bounce: 'Mega Bounce',
};

export function pickupLabel(pickupType: string): string {
  return PICKUP_LABELS[pickupType] ?? pickupType;
}

export function messageForEvent(event: RoundEventView, tanks: TankView[]): AnnouncerMessage | null {
  try {
    const data = JSON.parse(event.payload) as Record<string, unknown>;
    switch (event.kind) {
      case 'tank_hit': {
        const hit = nameForSeat(tanks, Number(data.hitSeat));
        const owner = nameForSeat(tanks, Number(data.ownerSeat));
        const text = data.hitSeat === data.ownerSeat ? `${owner} blew themselves up!` : `${owner} tagged ${hit}!`;
        return { id: event.id, text, tone: 'hit' };
      }
      case 'kill_streak': {
        const name = nameForSeat(tanks, Number(data.seat));
        return { id: event.id, text: `${name}: ${String(data.label)}`, tone: 'streak' };
      }
      case 'round_reset':
        return { id: event.id, text: 'Round reset — back to spawns.', tone: 'info' };
      case 'match_over': {
        const winner = nameForSeat(tanks, Number(data.winnerSeat));
        return { id: event.id, text: `${winner} wins the match!`, tone: 'win' };
      }
      case 'match_start':
        return { id: event.id, text: 'Fight!', tone: 'info' };
      case 'pickup_claimed': {
        const name = nameForSeat(tanks, Number(data.seat));
        return { id: event.id, text: `${name} grabbed ${pickupLabel(String(data.type))}`, tone: 'pickup' };
      }
      default:
        return { id: event.id, text: event.kind, tone: 'info' };
    }
  } catch {
    return { id: event.id, text: event.kind, tone: 'info' };
  }
}
