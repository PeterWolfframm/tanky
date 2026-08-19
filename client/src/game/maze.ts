/** Must match server/src/game_logic.ts maze generation exactly. */
export const MAZE_WIDTH = 19;
export const MAZE_HEIGHT = 13;
export const CELL_SIZE = 32;
export type Cell = 0 | 1;

const LCG_A = 1_664_525;
const LCG_C = 1_013_904_223;
const LCG_M = 0xffff_ffff;

function lcg(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (LCG_A * state + LCG_C) & LCG_M;
    return state / LCG_M;
  };
}

export function buildMaze(seed: number): Cell[][] {
  const rnd = lcg(seed);
  const maze: Cell[][] = Array.from({ length: MAZE_HEIGHT }, (_unused, y) =>
    Array.from({ length: MAZE_WIDTH }, (_unused2, x) => {
      if (x === 0 || y === 0 || x === MAZE_WIDTH - 1 || y === MAZE_HEIGHT - 1) {
        return 1;
      }
      if (x % 2 === 0 && y % 2 === 0 && rnd() > 0.42) {
        return 1;
      }
      return 0;
    })
  );

  // Keep spawn lanes open for all four corners (up to 4 players).
  maze[1][1] = 0;
  maze[1][2] = 0;
  maze[MAZE_HEIGHT - 2][MAZE_WIDTH - 2] = 0;
  maze[MAZE_HEIGHT - 2][MAZE_WIDTH - 3] = 0;
  maze[1][MAZE_WIDTH - 2] = 0;
  maze[1][MAZE_WIDTH - 3] = 0;
  maze[MAZE_HEIGHT - 2][1] = 0;
  maze[MAZE_HEIGHT - 2][2] = 0;
  return maze;
}
