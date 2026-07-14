import type { PlayerInput } from './types';

const controlsBySeat: Record<number, { left: string; right: string; up: string; down: string; fire: string }> = {
  0: { left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS', fire: 'Space' },
  1: { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown', fire: 'Enter' },
  2: { left: 'KeyJ', right: 'KeyL', up: 'KeyI', down: 'KeyK', fire: 'KeyU' },
  3: { left: 'Numpad4', right: 'Numpad6', up: 'Numpad8', down: 'Numpad5', fire: 'Numpad0' },
};

export type TouchControl = 'left' | 'right' | 'up' | 'down' | 'fire';

export function buildInputSource(seat: number) {
  const controls = controlsBySeat[seat] ?? controlsBySeat[0];
  const pressed = new Set<string>();
  const touchPressed = new Set<TouchControl>();

  const onKeyDown = (event: KeyboardEvent) => {
    pressed.add(event.code);
  };

  const onKeyUp = (event: KeyboardEvent) => {
    pressed.delete(event.code);
  };

  /** For on-screen touch controls, which mirror the primary seat's steering regardless of key bindings. */
  const setTouch = (control: TouchControl, isPressed: boolean) => {
    if (isPressed) {
      touchPressed.add(control);
    } else {
      touchPressed.delete(control);
    }
  };

  const read = (): PlayerInput => {
    const left = pressed.has(controls.left) || touchPressed.has('left');
    const right = pressed.has(controls.right) || touchPressed.has('right');
    const up = pressed.has(controls.up) || touchPressed.has('up');
    const down = pressed.has(controls.down) || touchPressed.has('down');

    return {
      turnDir: left === right ? 0 : left ? -1 : 1,
      throttle: up === down ? 0 : up ? 1 : -1,
      firing: pressed.has(controls.fire) || touchPressed.has('fire'),
    };
  };

  return { onKeyDown, onKeyUp, setTouch, read };
}

/** Local mode uses seat-specific controls; online players always use the primary WASD scheme. */
export function inputSourceForSeat(localMode: boolean, seat: number, inputPrimary: ReturnType<typeof buildInputSource>, inputSecondary: ReturnType<typeof buildInputSource>) {
  if (localMode && seat === 1) {
    return inputSecondary;
  }
  if (localMode) {
    return seat === 0 ? inputPrimary : buildInputSource(seat);
  }
  return inputPrimary;
}

export function seatsToSendInput(localMode: boolean, mySeats: number[]): number[] {
  if (localMode && mySeats.length >= 2) {
    return [0, 1];
  }
  return mySeats.slice(0, 1);
}

export { controlsBySeat };
