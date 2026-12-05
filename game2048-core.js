/* Small, DOM-free 2048 state transitions. Randomness is injected for replay/tests. */
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Yunagi2048Core = api;
})(globalThis, function () {
  'use strict';
  const MAX_TILE = 2 ** 30;
  const score = value => typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, Math.floor(value))) : 0;
  const tile = value => Number.isInteger(value) && value >= 2 && value <= MAX_TILE && (value & (value - 1)) === 0 ? value : 0;
  const board = value => Array.from({ length: 16 }, (_, index) => tile(Array.isArray(value) ? value[index] : 0));
  const EMPTY = Object.freeze({ version: 1, board: Object.freeze(Array(16).fill(0)), score: 0, best: 0, continued: false, undo: null });
  function defaultState() {
    return { version: 1, board: Array(16).fill(0), score: 0, best: 0, continued: false, undo: null };
  }
  function normalize(value) {
    const input = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    const state = { version: 1, board: board(input.board), score: score(input.score), best: score(input.best), continued: input.continued === true, undo: null };
    const previous = input.undo;
    if (previous && typeof previous === 'object' && !Array.isArray(previous) && Array.isArray(previous.board) && previous.board.length === 16) {
      state.undo = { board: board(previous.board), score: score(previous.score), continued: previous.continued === true };
    }
    state.best = Math.max(state.best, state.score, state.undo?.score || 0);
    return state;
  }
  function unit(random) {
    const value = random();
    return Number.isFinite(value) ? Math.max(0, Math.min(1 - Number.EPSILON, value)) : 0;
  }
  function spawn(state, random) {
    const empty = [];
    for (let index = 0; index < 16; index++) if (!state.board[index]) empty.push(index);
    if (!empty.length) return null;
    const index = empty[Math.floor(unit(random) * empty.length)];
    const value = unit(random) < .9 ? 2 : 4;
    state.board[index] = value;
    return { index, value };
  }
  function newGame(best = 0, random = Math.random) {
    const state = defaultState();
    state.best = score(best);
    spawn(state, random); spawn(state, random);
    return state;
  }
  function canMove(input) {
    const cells = Array.isArray(input) ? board(input) : normalize(input).board;
    for (let index = 0; index < 16; index++) {
      const value = cells[index];
      if (!value) return true;
      if (value < MAX_TILE && ((index % 4 < 3 && cells[index + 1] === value) || (index < 12 && cells[index + 4] === value))) return true;
    }
    return false;
  }
  function result(state, moved, motions, spawned, merged) {
    return { state, moved, won: !state.continued && state.board.some(value => value >= 2048), over: !canMove(state.board), motions, spawned, merged };
  }
  function move(input, direction, random = Math.random) {
    const state = normalize(input);
    if (!['left', 'right', 'up', 'down'].includes(direction)) {
      return result(state, false, state.board.flatMap((value, index) => value ? [{ from: index, to: index, value }] : []), null, []);
    }
    const next = Array(16).fill(0), motions = [], merged = [];
    let gained = 0;
    for (let line = 0; line < 4; line++) {
      const indices = Array.from({ length: 4 }, (_, offset) => direction === 'left' ? line * 4 + offset
        : direction === 'right' ? line * 4 + 3 - offset : direction === 'up' ? offset * 4 + line : (3 - offset) * 4 + line);
      const tiles = indices.filter(index => state.board[index]).map(index => ({ from: index, value: state.board[index] }));
      let target = 0;
      for (let index = 0; index < tiles.length; index++) {
        const current = tiles[index], to = indices[target++];
        motions.push({ from: current.from, to, value: current.value });
        if (current.value < MAX_TILE && tiles[index + 1]?.value === current.value) {
          motions.push({ from: tiles[++index].from, to, value: current.value });
          next[to] = current.value * 2;
          gained += next[to]; merged.push(to);
        } else next[to] = current.value;
      }
    }
    const moved = next.some((value, index) => value !== state.board[index]);
    if (!moved) return result(state, false, motions, null, []);
    state.undo = { board: state.board, score: state.score, continued: state.continued };
    state.board = next;
    state.score = Math.min(Number.MAX_SAFE_INTEGER, state.score + gained);
    state.best = Math.max(state.best, state.score);
    const spawned = spawn(state, random);
    return result(state, true, motions, spawned, merged);
  }
  function undo(input) {
    const state = normalize(input);
    if (!state.undo) return state;
    return { version: 1, board: state.undo.board, score: state.undo.score, best: state.best, continued: state.undo.continued, undo: null };
  }
  function continueGame(input) {
    const state = normalize(input); state.continued = true; return state;
  }
  return { EMPTY, defaultState, normalize, newGame, move, canMove, undo, continueGame };
});
