import { cageCandidates } from '../engine/combinations';
import type {
  CorrectnessReport,
  Hint,
  HintApply,
  HintHighlight,
  HintResult,
} from '../engine/hints';
import type { CellIndex, Grid, Puzzle } from '../engine/types';

/** Whether digit input writes a value into the cell or toggles a pencil mark. */
export type Mode = 'value' | 'mark';

/** The non-hint outcomes of a hint request: solved, mistake, or stuck. */
export type HintMessage = Exclude<HintResult, { kind: 'hint' }>;

/**
 * What the hint panel is explaining, and what the board draws underneath it.
 * Ephemeral UI state like `selected`: it lives in `GameState` but never in a
 * `HistorySnapshot`.
 *
 * No arm means "armed". Explaining and writing are two separate choices in the
 * panel now, so `shown` says only that these words are on screen and this
 * highlight is on the board — nothing is queued behind it, which is why
 * dropping the phase can never lose the player anything.
 */
export type HintPhase =
  { kind: 'idle' } | { kind: 'shown'; hint: Hint } | { kind: 'message'; message: HintMessage };

const IDLE_HINT: HintPhase = { kind: 'idle' };

/**
 * The cells the panel's Correctness check rejected. Ephemeral like `hint` — it
 * is a photograph of one moment, not a fact about the grid — so it is stored
 * here and never in a `HistorySnapshot`.
 *
 * The wrong cells only. The check used to record the confirmed ones too and
 * ring them green, which was the app taking a bow for work the player did; the
 * only news a check has is what is wrong. What is left is the half that had to
 * be stored anyway, because its expiry is not a function of the board: a
 * rejected cell holds its mark until that cell is edited, since a player who
 * has been told they are wrong has to still be told it while they fix it.
 */
export type Verdict = readonly CellIndex[];

const NO_VERDICT: Verdict = [];
const NOTHING_PLACED: readonly CellIndex[] = [];

/**
 * The verdict on every cell except the one just edited, which has outrun
 * whatever the check said about it.
 *
 * Returns the same array when the cell was not in it, so an edit anywhere else
 * on the board leaves the identity `Board` memoizes against untouched.
 */
function afterEdit(verdict: Verdict, cell: CellIndex): Verdict {
  return verdict.includes(cell) ? verdict.filter((c) => c !== cell) : verdict;
}

/** How many applied-hint signatures `recentHints` remembers. */
export const RECENT_HINT_LIMIT = 3;

/** Coarse game status. `'solved'` once the grid matches the puzzle's solution. */
export type Status = 'playing' | 'solved';

/** Arrow-key direction for selection movement. */
export type Direction = 'up' | 'down' | 'left' | 'right';

/** Pencil marks per cell: sorted, de-duplicated candidate digits. */
export type Marks = number[][];

export interface GameState {
  puzzle: Puzzle;
  values: Grid;
  marks: Marks;
  selected: CellIndex | null;
  mode: Mode;
  status: Status;
  /** Undo stack: snapshots taken immediately before each mutating action. */
  past: HistorySnapshot[];
  /** Redo stack: snapshots popped off `past` by `UNDO`, most recent last. */
  future: HistorySnapshot[];
  /** What the hint panel is explaining. Never travels through undo/redo. */
  hint: HintPhase;
  /** The last Correctness check, or two empty lists. Never travels through undo/redo. */
  verdict: Verdict;
  /**
   * Cells the panel's Number choice wrote for the player. The values are
   * ordinary entries; only their ink is special, and only until the player's
   * next move.
   */
  placed: readonly CellIndex[];
  /** Ring buffer of the last `RECENT_HINT_LIMIT` applied hint signatures. */
  recentHints: string[];
  /**
   * Whether entering a value also strips the pencil marks it rules out: that
   * digit from the cell's row and column peers, and from its cage-mates any
   * digit no remaining combination allows. This is a preference rather than board
   * state, so like `selected` and `mode` it deliberately stays out of
   * `HistorySnapshot`: undoing a sweep brings the marks back while the setting
   * itself remains on.
   */
  autoClearMarks: boolean;
  /**
   * Whether the one-cell "freebie" cages are filled in for the player. Like
   * `autoClearMarks` this is a preference, not board state, so it stays out of
   * `HistorySnapshot`: undoing the fill leaves those cells empty while the
   * setting itself remains on. Turning it off never removes cells already
   * filled.
   */
  autoFillSingleCages: boolean;
}

/** The portion of state that undo/redo travels through. Selection and mode are excluded. */
interface HistorySnapshot {
  values: Grid;
  marks: Marks;
  status: Status;
  /**
   * Set when the edit separating this snapshot from the live state was an
   * `APPLY_HINT`. On a `past` entry that edit runs forwards, on a `future`
   * entry it runs backwards; either way it lets `UNDO`/`REDO` keep
   * `recentHints` in step with what is actually on the board.
   */
  hintSignature?: string;
}

export type GameAction =
  | { type: 'SELECT'; index: CellIndex }
  | { type: 'MOVE'; direction: Direction }
  | { type: 'DIGIT'; value: number }
  | { type: 'ERASE' }
  | { type: 'SET_MODE'; mode: Mode }
  | { type: 'TOGGLE_MODE' }
  | { type: 'SET_AUTO_CLEAR_MARKS'; enabled: boolean }
  | { type: 'SET_AUTO_FILL_SINGLE_CAGES'; enabled: boolean }
  | { type: 'UNDO' }
  | { type: 'REDO' }
  | { type: 'RESET' }
  | { type: 'NEW_PUZZLE'; puzzle: Puzzle }
  | { type: 'REQUEST_HINT'; result: HintResult }
  /**
   * `signature` is optional because the panel's Number choice has none to give:
   * `findNextNumber` may walk several eliminations past the hint the player
   * would have been shown, so there is no single technique to remember. A
   * made-up one would sit in `recentHints` matching nothing and suppressing
   * nothing, which is worse than an honest gap.
   */
  | { type: 'APPLY_HINT'; apply: HintApply; visible: number[][]; signature?: string }
  | { type: 'CHECK_CORRECTNESS'; report: CorrectnessReport }
  | { type: 'CLEAR_FEEDBACK' }
  | { type: 'DISMISS_HINT' };

/** True once every cell is filled and matches the puzzle's unique solution. */
export function isGridSolved(puzzle: Puzzle, values: Grid): boolean {
  for (let i = 0; i < values.length; i++) {
    if (values[i] == null || values[i] !== puzzle.solution[i]) return false;
  }
  return true;
}

function emptyMarks(size: number): Marks {
  return Array.from({ length: size * size }, () => []);
}

function emptyValues(size: number): Grid {
  return new Array<number | null>(size * size).fill(null);
}

/**
 * A board to start from instead of an empty grid: the values and marks a
 * resumed game restores. Length-checked here rather than trusted, so a stale or
 * mismatched save degrades to an empty board rather than a broken one.
 */
export interface BoardSeed {
  values: Grid;
  marks: Marks;
}

export function createInitialState(
  puzzle: Puzzle,
  autoClearMarks = true,
  seed?: BoardSeed,
  autoFillSingleCages = false,
): GameState {
  const cells = puzzle.size * puzzle.size;
  const seeded = seed != null && seed.values.length === cells && seed.marks.length === cells;
  const values = seeded ? seed.values.slice() : emptyValues(puzzle.size);
  const marks = seeded ? seed.marks.map((cell) => [...cell]) : emptyMarks(puzzle.size);
  // On at the start of the game means the freebies are already on the board when
  // it opens — baked into the starting position rather than pushed as an
  // undoable step, since there is no history to undo into yet.
  if (autoFillSingleCages) fillSingleCages(puzzle, values, marks, autoClearMarks);
  return {
    puzzle,
    values,
    marks,
    selected: null,
    mode: 'value',
    // A resumed board could already be complete; honour that rather than
    // reopening a solved puzzle as if it were mid-play.
    status: isGridSolved(puzzle, values) ? 'solved' : 'playing',
    past: [],
    future: [],
    hint: IDLE_HINT,
    verdict: NO_VERDICT,
    placed: NOTHING_PLACED,
    recentHints: [],
    autoClearMarks,
    autoFillSingleCages,
  };
}

function snapshot(state: GameState): HistorySnapshot {
  return { values: state.values, marks: state.marks, status: state.status };
}

/**
 * The fields a snapshot restores. Spelled out rather than spread so
 * `hintSignature` — bookkeeping that belongs to the history entry, not to the
 * game — never leaks into `GameState`.
 */
function restore(snap: HistorySnapshot): Pick<GameState, 'values' | 'marks' | 'status'> {
  return { values: snap.values, marks: snap.marks, status: snap.status };
}

/** Push the current mutable state onto the undo stack and clear the redo stack. */
function pushHistory(state: GameState, hintSignature?: string): Pick<GameState, 'past' | 'future'> {
  return { past: [...state.past, { ...snapshot(state), hintSignature }], future: [] };
}

function pushSignature(recent: readonly string[], signature: string): string[] {
  return [...recent, signature].slice(-RECENT_HINT_LIMIT);
}

/** Drop the most recent occurrence of `signature`, so undo un-remembers it. */
function popSignature(recent: readonly string[], signature: string): string[] {
  const at = recent.lastIndexOf(signature);
  if (at === -1) return [...recent];
  return [...recent.slice(0, at), ...recent.slice(at + 1)];
}

/** Row and column peers of `cell`, excluding `cell` itself. */
function peersOf(cell: CellIndex, size: number): CellIndex[] {
  const row = Math.floor(cell / size);
  const col = cell % size;
  const peers: CellIndex[] = [];
  for (let c = 0; c < size; c++) if (c !== col) peers.push(row * size + c);
  for (let r = 0; r < size; r++) if (r !== row) peers.push(r * size + col);
  return peers;
}

/**
 * Drop `value` from the pencil marks of `cell`'s row and column peers, and
 * report whether anything was actually there to drop. `marks` must already be a
 * copy; the entries themselves are replaced rather than mutated.
 */
function clearPeerMarks(marks: Marks, cell: CellIndex, value: number, size: number): boolean {
  let cleared = false;
  for (const peer of peersOf(cell, size)) {
    if (marks[peer].includes(value)) {
      marks[peer] = marks[peer].filter((d) => d !== value);
      cleared = true;
    }
  }
  return cleared;
}

/**
 * Drop from the pencil marks of `cell`'s cage-mates every digit that no
 * combination fitting the cage's entered digits allows, and report whether
 * anything was there to drop. The entered digit itself is not special: it may
 * legally repeat inside a bent cage, so it goes only where the combinations say
 * so. Other marks are never evidence, since one wrong note would then erase good
 * ones. Same copy contract as `clearPeerMarks`.
 */
function clearCageMarks(puzzle: Puzzle, values: Grid, marks: Marks, cell: CellIndex): boolean {
  const cage = puzzle.cages.find((c) => c.cells.includes(cell));
  if (!cage || cage.cells.every((mate) => marks[mate].length === 0)) return false;
  const candidates = cageCandidates(values, cage, puzzle.size);
  if (!candidates) return false;

  let cleared = false;
  cage.cells.forEach((mate, k) => {
    const kept = marks[mate].filter((d) => candidates[k].has(d));
    if (kept.length === marks[mate].length) return;
    marks[mate] = kept;
    cleared = true;
  });
  return cleared;
}

/** Everything the digit entered at `cell` rules out, along its lines and in its cage. */
function clearRuledOutMarks(
  puzzle: Puzzle,
  values: Grid,
  marks: Marks,
  cell: CellIndex,
  value: number,
): boolean {
  const clearedPeers = clearPeerMarks(marks, cell, value, puzzle.size);
  const clearedCage = clearCageMarks(puzzle, values, marks, cell);
  return clearedPeers || clearedCage;
}

/**
 * Fill every empty one-cell cage with its target, writing into the given `values`
 * and `marks` copies, and report whether anything was actually placed.
 *
 * A one-cell cage (`op === '='`) has a fixed answer — its target — so filling it
 * is exactly the player entering that digit by hand: the cell's own marks go, and
 * its peers' marks are swept when `autoClearMarks` is on, so the two settings
 * compose the same way a manual entry does. Cells already filled are left alone,
 * which is what lets an already-filled board stay put when the setting flips on.
 * `values` and `marks` must already be copies; entries are replaced, not mutated.
 */
function fillSingleCages(
  puzzle: Puzzle,
  values: Grid,
  marks: Marks,
  autoClearMarks: boolean,
): boolean {
  let filled = false;
  for (const cage of puzzle.cages) {
    if (cage.op !== '=') continue;
    const cell = cage.cells[0];
    if (values[cell] != null) continue;
    values[cell] = cage.target;
    if (marks[cell].length > 0) marks[cell] = [];
    if (autoClearMarks) clearPeerMarks(marks, cell, cage.target, puzzle.size);
    filled = true;
  }
  return filled;
}

/**
 * The board a fresh start — or a restart — opens with for these preferences:
 * the freebies already placed when auto-fill is on, an empty grid otherwise.
 * Marks are always empty, since there is nothing on an empty grid to sweep.
 */
function freshBoard(
  puzzle: Puzzle,
  autoClearMarks: boolean,
  autoFillSingleCages: boolean,
): { values: Grid; marks: Marks } {
  const values = emptyValues(puzzle.size);
  const marks = emptyMarks(puzzle.size);
  if (autoFillSingleCages) fillSingleCages(puzzle, values, marks, autoClearMarks);
  return { values, marks };
}

/**
 * Whether the board holds any of the player's own work — anything a restart
 * would discard. The auto-filled freebies are not work: a board showing only
 * them, with no marks, is still a fresh start, so this stays false until the
 * player actually enters or erases something. Drives whether Restart is offered.
 */
export function hasProgress(state: GameState): boolean {
  if (state.marks.some((cell) => cell.length > 0)) return true;
  const fresh = freshBoard(state.puzzle, state.autoClearMarks, state.autoFillSingleCages).values;
  return state.values.some((value, i) => value !== fresh[i]);
}

/**
 * The highlight a hint phase asks the board to draw, or `undefined` for none.
 *
 * A `mistake` message carries cells but no highlight of its own, so one is
 * synthesised here: focus the offending cells and dim everything else.
 */
export function hintHighlight(phase: HintPhase): HintHighlight | undefined {
  if (phase.kind === 'shown') return phase.hint.highlight;
  if (phase.kind === 'message' && phase.message.kind === 'mistake') {
    if (phase.message.cells.length === 0) return undefined;
    return {
      focus: [...phase.message.cells],
      support: [],
      rows: [],
      cols: [],
      cages: [],
      dimRest: true,
      strike: [],
    };
  }
  return undefined;
}

function toggleMark(marks: number[], value: number): number[] {
  return marks.includes(value)
    ? marks.filter((m) => m !== value)
    : [...marks, value].sort((a, b) => a - b);
}

function moveIndex(index: CellIndex, direction: Direction, size: number): CellIndex {
  const row = Math.floor(index / size);
  const col = index % size;
  switch (direction) {
    case 'up':
      return row > 0 ? index - size : index;
    case 'down':
      return row < size - 1 ? index + size : index;
    case 'left':
      return col > 0 ? index - 1 : index;
    case 'right':
      return col < size - 1 ? index + 1 : index;
  }
}

export function gameReducer(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case 'SELECT': {
      if (action.index < 0 || action.index >= state.values.length) return state;
      return { ...state, selected: action.index };
    }

    case 'MOVE': {
      const from = state.selected ?? 0;
      const next = moveIndex(from, action.direction, state.puzzle.size);
      return { ...state, selected: next };
    }

    case 'DIGIT': {
      if (state.selected == null) return state;
      const { value } = action;
      if (value < 1 || value > state.puzzle.size) return state;
      const selected = state.selected;
      const history = pushHistory(state);
      const judged = { verdict: afterEdit(state.verdict, selected), placed: NOTHING_PLACED };

      if (state.mode === 'value') {
        const values = state.values.slice();
        values[selected] = value;
        const marks = state.marks.slice();
        marks[selected] = [];
        // Same `pushHistory` step as the value itself, so one undo takes back
        // the entry and the note cleanup together.
        if (state.autoClearMarks) clearRuledOutMarks(state.puzzle, values, marks, selected, value);
        const status: Status = isGridSolved(state.puzzle, values) ? 'solved' : 'playing';
        return { ...state, ...history, ...judged, values, marks, status, hint: IDLE_HINT };
      }

      // mark mode: only pencil-mark empty cells
      if (state.values[selected] != null) return state;
      const marks = state.marks.slice();
      marks[selected] = toggleMark(marks[selected], value);
      return { ...state, ...history, ...judged, marks, hint: IDLE_HINT };
    }

    case 'ERASE': {
      if (state.selected == null) return state;
      const selected = state.selected;
      if (state.values[selected] == null && state.marks[selected].length === 0) return state;
      const history = pushHistory(state);
      const values = state.values.slice();
      values[selected] = null;
      const marks = state.marks.slice();
      marks[selected] = [];
      const status: Status = isGridSolved(state.puzzle, values) ? 'solved' : 'playing';
      return {
        ...state,
        ...history,
        values,
        marks,
        status,
        hint: IDLE_HINT,
        verdict: afterEdit(state.verdict, selected),
        placed: NOTHING_PLACED,
      };
    }

    case 'SET_MODE':
      return { ...state, mode: action.mode };

    case 'TOGGLE_MODE':
      return { ...state, mode: state.mode === 'value' ? 'mark' : 'value' };

    /*
     * Switching the preference on catches the board up with what it would have
     * looked like had it been on all along, in one undoable step. Switching it
     * off only stops future cleanups — marks already cleared stay cleared,
     * since the player can always undo or write them back by hand.
     */
    case 'SET_AUTO_CLEAR_MARKS': {
      if (action.enabled === state.autoClearMarks) return state;
      if (!action.enabled) return { ...state, autoClearMarks: false };

      const marks = state.marks.slice();
      let cleared = false;
      for (let cell = 0; cell < state.values.length; cell++) {
        const value = state.values[cell];
        if (value == null) continue;
        if (clearRuledOutMarks(state.puzzle, state.values, marks, cell, value)) cleared = true;
      }
      // A sweep with nothing to clean must not leave a dead undo entry behind.
      if (!cleared) return { ...state, autoClearMarks: true };
      return { ...state, ...pushHistory(state), marks, autoClearMarks: true, hint: IDLE_HINT };
    }

    /*
     * Mirrors the auto-clear preference above. Switching it on fills every empty
     * one-cell cage right away, in one undoable step; switching it off only stops
     * future fills — cells already placed stay, since the player can undo or erase
     * them by hand.
     */
    case 'SET_AUTO_FILL_SINGLE_CAGES': {
      if (action.enabled === state.autoFillSingleCages) return state;
      if (!action.enabled) return { ...state, autoFillSingleCages: false };

      const values = state.values.slice();
      const marks = state.marks.slice();
      const filled = fillSingleCages(state.puzzle, values, marks, state.autoClearMarks);
      // Nothing empty to fill (every freebie already placed) must not leave a
      // dead undo entry behind.
      if (!filled) return { ...state, autoFillSingleCages: true };
      const status: Status = isGridSolved(state.puzzle, values) ? 'solved' : 'playing';
      return {
        ...state,
        ...pushHistory(state),
        values,
        marks,
        status,
        autoFillSingleCages: true,
        hint: IDLE_HINT,
      };
    }

    case 'UNDO': {
      if (state.past.length === 0) return state;
      const prev = state.past[state.past.length - 1];
      const past = state.past.slice(0, -1);
      const future = [...state.future, { ...snapshot(state), hintSignature: prev.hintSignature }];
      const recentHints = prev.hintSignature
        ? popSignature(state.recentHints, prev.hintSignature)
        : state.recentHints;
      // A whole snapshot moved under it, so nothing the check said still names
      // the board it was looking at — red included.
      return {
        ...state,
        ...restore(prev),
        past,
        future,
        recentHints,
        hint: IDLE_HINT,
        verdict: NO_VERDICT,
        placed: NOTHING_PLACED,
      };
    }

    case 'REDO': {
      if (state.future.length === 0) return state;
      const next = state.future[state.future.length - 1];
      const future = state.future.slice(0, -1);
      const past = [...state.past, { ...snapshot(state), hintSignature: next.hintSignature }];
      const recentHints = next.hintSignature
        ? pushSignature(state.recentHints, next.hintSignature)
        : state.recentHints;
      return {
        ...state,
        ...restore(next),
        past,
        future,
        recentHints,
        hint: IDLE_HINT,
        verdict: NO_VERDICT,
        placed: NOTHING_PLACED,
      };
    }

    case 'RESET': {
      const history = pushHistory(state);
      // Restarting puts the board back to how a new game would open it, so the
      // freebies come back too when the preference is on — the same starting
      // position a fresh game produces.
      const { values, marks } = freshBoard(
        state.puzzle,
        state.autoClearMarks,
        state.autoFillSingleCages,
      );
      return {
        ...state,
        ...history,
        values,
        marks,
        status: 'playing',
        hint: IDLE_HINT,
        verdict: NO_VERDICT,
        placed: NOTHING_PLACED,
        recentHints: [],
      };
    }

    case 'NEW_PUZZLE':
      return createInitialState(
        action.puzzle,
        state.autoClearMarks,
        undefined,
        state.autoFillSingleCages,
      );

    case 'REQUEST_HINT': {
      const { result } = action;
      return {
        ...state,
        hint:
          result.kind === 'hint'
            ? { kind: 'shown', hint: result.hint }
            : { kind: 'message', message: result },
      };
    }

    /*
     * Everything the hint writes — values, the placed cells' own marks, and the
     * mark cleanup a player would do by hand — happens against one
     * `pushHistory`, so the whole hint is a single undo step no matter how many
     * cells it touches.
     */
    case 'APPLY_HINT': {
      const { apply, visible, signature } = action;
      if (apply.cells.length === 0) return { ...state, hint: IDLE_HINT };
      const history = pushHistory(state, signature);
      const recentHints = signature
        ? pushSignature(state.recentHints, signature)
        : state.recentHints;

      if (apply.kind === 'place') {
        const values = state.values.slice();
        const marks = state.marks.slice();
        for (const { cell, value } of apply.cells) {
          values[cell] = value;
          marks[cell] = [];
        }
        // Never gated on `autoClearMarks`: a hint teaches the bookkeeping that
        // goes with a placement whether or not the player has it automated.
        for (const { cell, value } of apply.cells) {
          clearRuledOutMarks(state.puzzle, values, marks, cell, value);
        }
        const status: Status = isGridSolved(state.puzzle, values) ? 'solved' : 'playing';
        return {
          ...state,
          ...history,
          values,
          marks,
          status,
          recentHints,
          hint: IDLE_HINT,
          placed: apply.cells.map((entry) => entry.cell),
        };
      }

      // An elimination on a bare cell would otherwise change nothing the player
      // can see, so seed the cell with what they could already work out first.
      const marks = state.marks.slice();
      for (const { cell, digits } of apply.cells) {
        const base = marks[cell].length > 0 ? marks[cell] : (visible[cell] ?? []);
        marks[cell] = base.filter((d) => !digits.includes(d)).sort((a, b) => a - b);
      }
      return {
        ...state,
        ...history,
        marks,
        recentHints,
        hint: IDLE_HINT,
        placed: NOTHING_PLACED,
      };
    }

    /*
     * The check speaks about the whole board at once, so it takes the board
     * over from whatever the panel was explaining: a hint's dim and rings would
     * only argue with the verdict now painted over the same cells.
     */
    case 'CHECK_CORRECTNESS':
      return {
        ...state,
        hint: IDLE_HINT,
        verdict: action.report.incorrect,
        placed: NOTHING_PLACED,
      };

    /*
     * The player's next move, whatever it was. Only the hint-placed mark expires
     * this way — it is a claim about the board as it stood a moment ago. The
     * verdict is a claim about particular cells and is dropped by each cell's
     * own edit instead, in `afterEdit`.
     */
    case 'CLEAR_FEEDBACK': {
      if (state.placed.length === 0) return state;
      return { ...state, placed: NOTHING_PLACED };
    }

    case 'DISMISS_HINT':
      return state.hint.kind === 'idle' ? state : { ...state, hint: IDLE_HINT };

    default:
      return state;
  }
}
