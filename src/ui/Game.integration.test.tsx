import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useMemo, useState } from 'react';
import { describe, expect, it } from 'vitest';
import { createErrorChecker } from '../engine';
import { SAMPLE_PUZZLE } from '../fixtures/samplePuzzle';
import type { Theme } from '../game/preferences';
import { useGame } from '../game/useGame';
import { Board } from './Board';
import { Controls } from './Controls';
import { Keypad } from './Keypad';
import type { OpenMenu } from './Popover';
import { WinOverlay } from './WinOverlay';

/** A minimal wiring of useGame + Board + Keypad, standing in for App.tsx's game view. */
function TestGame() {
  // Same arrangement as App: the open popover is owned above the game, because
  // an open panel suspends the board's keyboard shortcuts — and all three
  // panels, the keypad's included, share the one slot.
  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);
  const [theme, setTheme] = useState<Theme>('system');
  // The success screen is modal too, so it suspends the board's keyboard the
  // same way an open popover does. Same two-flag arrangement as App, minus App's
  // reveal delay — this harness exercises the board and hand-off, not the timing.
  const [solvedSeen, setSolvedSeen] = useState(false);
  const [winDismissed, setWinDismissed] = useState(false);
  const winOpen = solvedSeen && !winDismissed;
  const game = useGame(SAMPLE_PUZZLE, {
    suspended: openMenu !== null || winOpen,
    onRequestHint: () => setOpenMenu('hint'),
  });
  const solved = game.state.status === 'solved';
  if (solved !== solvedSeen) {
    setSolvedSeen(solved);
    setWinDismissed(false);
  }
  const checkErrors = useMemo(() => createErrorChecker(game.state.puzzle), [game.state.puzzle]);
  const errors = useMemo(() => checkErrors(game.state.values), [checkErrors, game.state.values]);
  const hintText =
    game.state.hint.kind === 'shown'
      ? game.state.hint.hint.text
      : game.state.hint.kind === 'message'
        ? game.state.hint.message.text
        : null;
  // The strategy's name, and the reason the step holds — what makes a tip
  // teach rather than only tell.
  const hintTitle =
    game.state.hint.kind === 'shown'
      ? game.state.hint.hint.secondary
      : game.state.hint.kind === 'message' && game.state.hint.message.kind !== 'solved'
        ? game.state.hint.message.secondary
        : null;
  const hintExplain =
    game.state.hint.kind === 'shown'
      ? game.state.hint.hint.explain
      : game.state.hint.kind === 'message'
        ? game.state.hint.message.explain
        : null;
  return (
    <div>
      <Controls
        size={game.state.puzzle.size}
        difficulty={game.state.puzzle.difficulty}
        onStartGame={() => {}}
        onRestart={game.reset}
        canRestart={game.state.values.some((value) => value != null)}
        autoClearMarks={game.state.autoClearMarks}
        onAutoClearMarksChange={game.setAutoClearMarks}
        autoFillSingleCages={game.state.autoFillSingleCages}
        onAutoFillSingleCagesChange={game.setAutoFillSingleCages}
        highlightWrongNotes={false}
        onHighlightWrongNotesChange={() => {}}
        theme={theme}
        onThemeChange={setTheme}
        openMenu={openMenu}
        onOpenMenuChange={setOpenMenu}
      />
      <Board
        puzzle={game.state.puzzle}
        values={game.state.values}
        marks={game.state.marks}
        selected={game.state.selected}
        errors={errors}
        highlight={game.highlight}
        verdict={game.state.verdict}
        placed={game.state.placed}
        onSelect={game.select}
      />
      <WinOverlay
        visible={winOpen}
        onMenu={() => {}}
        onNewGame={() => {}}
        onDismiss={() => setWinDismissed(true)}
      />
      <Keypad
        size={game.state.puzzle.size}
        mode={game.state.mode}
        onDigit={game.enterDigit}
        onErase={game.erase}
        onToggleMode={game.toggleMode}
        onUndo={game.undo}
        onRedo={game.redo}
        canUndo={game.canUndo}
        canRedo={game.canRedo}
        hint={{
          open: openMenu === 'hint',
          onOpenChange: (open) => {
            setOpenMenu(open ? 'hint' : null);
            if (!open) game.dismissHint();
          },
          text: hintText,
          title: hintTitle,
          explain: hintExplain,
          canCheck: game.state.values.some((value) => value != null),
          canCombine: game.state.selected != null,
          onCorrectness: game.checkBoard,
          onTip: game.showHint,
          onNumber: game.placeNumber,
          onCombinations: game.combinationsFor,
        }}
      />
    </div>
  );
}

/** The hint button. One label, always: nothing is ever armed behind it. */
function hintButton(): HTMLElement {
  return screen.getByRole('button', { name: 'Hint' });
}

/** The panel's sentence, whichever choice produced it. */
function hintText(container: HTMLElement): Element | null {
  return container.querySelector('.kk-hint-menu__text');
}

/** The notes toggle: one button, `aria-pressed` tells you which way it is. */
function marksButton(): HTMLElement {
  return screen.getByRole('button', { name: 'Notes' });
}

/** Cell 0 always shows its cage label ("1-"), so assert on the value span, not raw text. */
function valueOf(cell: HTMLElement): string | null {
  return cell.querySelector('.kk-cell__value')?.textContent ?? null;
}

/** The pencil-mark digits currently displayed in a cell, in ascending order. */
function marksOf(cell: HTMLElement): string[] {
  return Array.from(cell.querySelectorAll('.kk-cell__mark'))
    .map((mark) => mark.textContent ?? '')
    .filter((text) => text !== '');
}

describe('Board + Keypad + useGame integration', () => {
  it('select a cell, type a digit via keyboard, see it, undo, see it gone', async () => {
    const user = userEvent.setup();
    render(<TestGame />);

    const cells = screen.getAllByRole('gridcell');
    await user.click(cells[0]);
    await user.keyboard('7');
    // digit 7 is out of range for a 4x4 puzzle -> ignored
    expect(valueOf(cells[0])).toBeNull();

    await user.keyboard('2');
    expect(valueOf(cells[0])).toBe('2');

    await user.keyboard('{Control>}z{/Control}');
    expect(valueOf(cells[0])).toBeNull();
  });

  it('select a cell, click a keypad digit, see it rendered, undo via button, see it gone', async () => {
    const user = userEvent.setup();
    render(<TestGame />);

    const cells = screen.getAllByRole('gridcell');
    await user.click(cells[0]);
    await user.click(screen.getByRole('button', { name: 'Enter 1' }));
    expect(valueOf(cells[0])).toBe('1');

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(valueOf(cells[0])).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Redo' }));
    expect(valueOf(cells[0])).toBe('1');
  });

  it('highlights both cells when a digit is duplicated in a row', async () => {
    const user = userEvent.setup();
    const { container } = render(<TestGame />);
    const cells = screen.getAllByRole('gridcell');

    // Cells 4 and 6 share row 1, and 2 is legal in either of their cages on its
    // own — so the only thing wrong here is the repeat.
    await user.click(cells[4]);
    await user.keyboard('2');
    expect(cells[4].className).not.toContain('kk-cell--error');

    await user.click(cells[6]);
    await user.keyboard('2');
    expect(cells[4].className).toContain('kk-cell--error');
    expect(cells[6].className).toContain('kk-cell--error');
    expect(cells[4].getAttribute('aria-label')).toMatch(/, conflict$/);
    expect(container.querySelector('.kk-board__errors')).toHaveTextContent('2 cells conflict');

    // Undoing the second entry clears both highlights.
    await user.keyboard('{Backspace}');
    expect(cells[4].className).not.toContain('kk-cell--error');
    expect(cells[6].className).not.toContain('kk-cell--error');
    expect(container.querySelector('.kk-board__errors')).toBeEmptyDOMElement();
  });

  it('highlights a cell whose cage can no longer be completed', async () => {
    const user = userEvent.setup();
    render(<TestGame />);
    const cells = screen.getAllByRole('gridcell');

    // Cage "11+" over cells 9, 12 and 13 can only ever be 4 + 4 + 3, so a 1 in
    // cell 9 is already lost even though the cage is still mostly empty.
    await user.click(cells[9]);
    await user.keyboard('1');
    expect(cells[9].className).toContain('kk-cell--error');
    expect(cells[12].className).not.toContain('kk-cell--error');
    expect(cells[13].className).not.toContain('kk-cell--error');
  });

  /*
   * On this fixture's empty grid the easiest step is the one-cell "2" cage at
   * index 14, so every hint below starts from that.
   */
  it('Tip explains a step and writes nothing', async () => {
    const user = userEvent.setup();
    const { container } = render(<TestGame />);
    const cells = screen.getAllByRole('gridcell');

    await user.click(hintButton());
    await user.click(screen.getByRole('button', { name: 'Tip' }));

    expect(hintText(container)).toHaveTextContent('This cell has to be 2');
    // The tip teaches: the strategy's name, and why the step holds.
    expect(container.querySelector('.kk-tip__title')).toHaveTextContent('Given cell');
    expect(container.querySelector('.kk-tip__explain')).toHaveTextContent(
      /only one cell gives its answer away/,
    );
    expect(cells.every((cell) => valueOf(cell) === null)).toBe(true);
  });

  it('Number writes one digit as an ordinary undoable entry', async () => {
    const user = userEvent.setup();
    render(<TestGame />);
    const cells = screen.getAllByRole('gridcell');

    await user.click(hintButton());
    await user.click(screen.getByRole('button', { name: 'Number' }));

    // It gets out of the way once it has written, so the board is visible.
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(valueOf(cells[14])).toBe('2');
    expect(cells[14].className).toContain('kk-cell--placed');
    expect(cells[14].getAttribute('aria-label')).toMatch(/, filled in for you$/);

    await user.keyboard('{Control>}z{/Control}');
    expect(valueOf(cells[14])).toBeNull();
    expect(cells.every((cell) => valueOf(cell) === null)).toBe(true);
  });

  /*
   * The press that chose Number is a click, and a click is the end of an
   * interaction that began with a mousedown — so the press that asked for the
   * green can never be the press that takes it away.
   */
  it('the placed digit keeps its ink until the very next press', async () => {
    const user = userEvent.setup();
    render(<TestGame />);
    const cells = screen.getAllByRole('gridcell');

    await user.click(hintButton());
    await user.click(screen.getByRole('button', { name: 'Number' }));
    expect(cells[14].className).toContain('kk-cell--placed');

    await user.click(cells[0]);
    expect(cells[14].className).not.toContain('kk-cell--placed');
    expect(valueOf(cells[14])).toBe('2');
  });

  it('highlights the hint’s cells and dims the rest, and clears them when the panel closes', async () => {
    const user = userEvent.setup();
    render(<TestGame />);
    const cells = screen.getAllByRole('gridcell');

    await user.click(hintButton());
    await user.click(screen.getByRole('button', { name: 'Tip' }));
    expect(cells[14].className).toContain('kk-cell--hint-focus');
    expect(cells[14].className).toContain('kk-cell--hint-cage');
    expect(cells[14].getAttribute('aria-label')).toMatch(/, hint focus$/);
    // Cage 6 is the single cell 14, so it is outlined on all four sides.
    for (const side of ['t', 'r', 'b', 'l']) {
      expect(cells[14].className).toContain(`kk-cell--hint-cage-${side}`);
    }
    expect(cells[0].className).toContain('kk-cell--hint-dim');
    expect(cells[0].className).not.toContain('kk-cell--hint-focus');

    // The highlight lives and dies with the open panel: closing it takes the
    // board's half of the hint away too, so nothing lingers that the player
    // then has to clear by hand. No close button any more — Escape is the way out.
    await user.keyboard('{Escape}');
    expect(cells[14].className).not.toContain('kk-cell--hint-focus');
    expect(cells[0].className).not.toContain('kk-cell--hint-dim');
  });

  it('leaves the board fully live once the panel has closed', async () => {
    const user = userEvent.setup();
    render(<TestGame />);
    const cells = screen.getAllByRole('gridcell');

    await user.click(hintButton());
    await user.click(screen.getByRole('button', { name: 'Tip' }));
    await user.keyboard('{Escape}');

    // No highlight is left over the grid, and an ordinary edit lands as usual.
    await user.click(cells[0]);
    await user.keyboard('1');

    expect(cells[0].className).not.toContain('kk-cell--hint-dim');
    expect(valueOf(cells[0])).toBe('1');
    expect(valueOf(cells[14])).toBeNull();
  });

  it('H opens the panel, and Escape closes it, taking any highlight with it', async () => {
    const user = userEvent.setup();
    render(<TestGame />);
    const cells = screen.getAllByRole('gridcell');

    await user.keyboard('h');
    expect(screen.getByRole('dialog')).toHaveAccessibleName('Hint');

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(hintButton()).toHaveFocus();

    // Reopening starts back at the three choices, whatever the last one was.
    await user.keyboard('h');
    await user.click(screen.getByRole('button', { name: 'Tip' }));
    expect(cells[14].className).toContain('kk-cell--hint-focus');

    // One Escape now does both jobs: the panel closes and its highlight goes
    // with it, so there is no leftover for a second press to clear.
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(cells[14].className).not.toContain('kk-cell--hint-focus');
    expect(valueOf(cells[14])).toBeNull();
  });

  it('reports a wrong entry instead of a step, and points at the cell', async () => {
    const user = userEvent.setup();
    const { container } = render(<TestGame />);
    const cells = screen.getAllByRole('gridcell');

    // Cell 0 is 1 in the solution; 2 is legal in its cage, so nothing else flags it.
    await user.click(cells[0]);
    await user.keyboard('2');
    await user.click(hintButton());
    await user.click(screen.getByRole('button', { name: 'Tip' }));

    expect(hintText(container)).toHaveTextContent(/doesn’t fit|doesn't fit/);
    expect(cells[0].className).toContain('kk-cell--hint-focus');
    expect(valueOf(cells[0])).toBe('2');
  });

  /*
   * The mistake stalls the ladder, but Number owes the player a number, so it
   * reveals a correct one from the solution and closes over it rather than
   * explaining the mistake the way Tip does. The wrong entry is left untouched.
   */
  it('Number reveals a solution digit when the ladder is stuck, and closes', async () => {
    const user = userEvent.setup();
    render(<TestGame />);
    const cells = screen.getAllByRole('gridcell');

    await user.click(cells[0]);
    await user.keyboard('2');
    await user.click(hintButton());
    await user.click(screen.getByRole('button', { name: 'Number' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(valueOf(cells[0])).toBe('2');
    const placed = cells.filter((cell) => cell.className.includes('kk-cell--placed'));
    expect(placed).toHaveLength(1);
    expect(valueOf(placed[0])).not.toBeNull();
  });

  describe('the correctness check', () => {
    /*
     * Cell 0 right, cell 6 wrong, and neither breaks a rule: cage "5+" over
     * cells 6 and 10 accepts 2 + 3 as readily as the solution's 4 + 1, so
     * nothing without the answer key can tell the difference.
     */
    async function twoEntries(user: ReturnType<typeof userEvent.setup>) {
      const cells = screen.getAllByRole('gridcell');
      await user.click(cells[0]);
      await user.keyboard('1');
      await user.click(cells[6]);
      await user.keyboard('2');
      return cells;
    }

    it('marks the wrong cells and says nothing at all about the right ones', async () => {
      const user = userEvent.setup();
      const { container } = render(<TestGame />);
      const cells = await twoEntries(user);

      await user.click(hintButton());
      await user.click(screen.getByRole('button', { name: 'Correctness' }));

      expect(cells[6].className).toContain('kk-cell--incorrect');
      expect(cells[6].getAttribute('aria-label')).toMatch(/, incorrect$/);

      // The confirmed cell is left exactly as the player left it.
      expect(cells[0].className).toContain('kk-cell');
      expect(cells[0].className).not.toContain('kk-cell--incorrect');
      expect(cells[0].getAttribute('aria-label')).not.toMatch(/correct/);
      // Nothing anywhere on the board is congratulated.
      expect(container.querySelectorAll('.kk-cell--correct')).toHaveLength(0);
      // An empty cell is neither.
      expect(cells[5].className).not.toContain('kk-cell--incorrect');
    });

    it('reports the count in the panel, and stays open to do it', async () => {
      const user = userEvent.setup();
      render(<TestGame />);
      await twoEntries(user);

      await user.click(hintButton());
      await user.click(screen.getByRole('button', { name: 'Correctness' }));

      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(screen.getByText('The marked cell is incorrect')).toBeInTheDocument();
    });

    it('says everything is correct when it is', async () => {
      const user = userEvent.setup();
      render(<TestGame />);
      const cells = screen.getAllByRole('gridcell');

      await user.click(cells[0]);
      await user.keyboard(String(SAMPLE_PUZZLE.solution[0]));
      await user.click(hintButton());
      await user.click(screen.getByRole('button', { name: 'Correctness' }));

      expect(screen.getByText('Everything is correct')).toBeInTheDocument();
    });

    it('is offered only once there is something to judge', async () => {
      const user = userEvent.setup();
      render(<TestGame />);

      await user.click(hintButton());
      expect(screen.getByRole('button', { name: 'Correctness' })).toBeDisabled();
      await user.keyboard('{Escape}');

      const cells = screen.getAllByRole('gridcell');
      await user.click(cells[0]);
      await user.keyboard('1');

      await user.click(hintButton());
      expect(screen.getByRole('button', { name: 'Correctness' })).toBeEnabled();
    });

    it('a mark stays until its own cell is edited', async () => {
      const user = userEvent.setup();
      render(<TestGame />);
      const cells = await twoEntries(user);

      await user.click(hintButton());
      await user.click(screen.getByRole('button', { name: 'Correctness' }));
      await user.keyboard('{Escape}');

      // Editing an unrelated cell still leaves the mark where it was earned.
      await user.click(cells[5]);
      await user.keyboard('1');
      expect(cells[6].className).toContain('kk-cell--incorrect');

      await user.click(cells[6]);
      await user.keyboard('{Backspace}');
      expect(cells[6].className).not.toContain('kk-cell--incorrect');
    });

    /*
     * Live conflict detection never opens the answer key, so it says nothing
     * about a wrong-but-legal entry. The check is the only thing that can — and
     * the two wear different marks, because they are claims of different sizes.
     */
    it('is a different claim from a conflict, and wears a different mark', async () => {
      const user = userEvent.setup();
      const { container } = render(<TestGame />);
      const cells = screen.getAllByRole('gridcell');

      await user.click(cells[6]);
      await user.keyboard('2');
      expect(cells[6].className).not.toContain('kk-cell--error');
      expect(cells[6].className).not.toContain('kk-cell--incorrect');

      await user.click(hintButton());
      await user.click(screen.getByRole('button', { name: 'Correctness' }));

      expect(cells[6].className).toContain('kk-cell--incorrect');
      expect(cells[6].className).not.toContain('kk-cell--error');
      // Still nothing for the board's conflict region to announce.
      expect(container.querySelector('.kk-board__errors')).toBeEmptyDOMElement();
    });
  });

  it('shows the success screen once the whole solution is entered, and lets it be dismissed', async () => {
    const user = userEvent.setup();
    render(<TestGame />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    const cells = screen.getAllByRole('gridcell');
    for (let i = 0; i < SAMPLE_PUZZLE.solution.length; i++) {
      await user.click(cells[i]);
      await user.keyboard(String(SAMPLE_PUZZLE.solution[i]));
    }

    const overlay = screen.getByRole('dialog', { name: 'Nice solve!' });
    // The success screen offers the header's own two moves — Menu and New game.
    expect(within(overlay).getByRole('button', { name: 'Menu' })).toBeInTheDocument();
    expect(within(overlay).getByRole('button', { name: 'New game' })).toBeInTheDocument();

    // Dismissing leaves the finished board on screen and hands the keyboard back.
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(valueOf(cells[0])).toBe(String(SAMPLE_PUZZLE.solution[0]));
  });

  it('restart empties the board, and undo brings it back', async () => {
    const user = userEvent.setup();
    render(<TestGame />);
    const cells = screen.getAllByRole('gridcell');

    await user.click(cells[0]);
    await user.keyboard('2');
    expect(valueOf(cells[0])).toBe('2');

    await user.click(screen.getByRole('button', { name: 'Restart' }));
    expect(valueOf(cells[0])).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(valueOf(cells[0])).toBe('2');
  });

  it('entering a value clears the matching pencil mark from row/column peers, leaving unrelated marks', async () => {
    const user = userEvent.setup();
    render(<TestGame />);
    const cells = screen.getAllByRole('gridcell');

    // Cells 1 and 2 both share row 0 with cell 0.
    await user.click(marksButton());
    await user.click(cells[1]);
    await user.keyboard('3');
    await user.click(cells[2]);
    await user.keyboard('4');
    expect(marksOf(cells[1])).toEqual(['3']);
    expect(marksOf(cells[2])).toEqual(['4']);

    await user.click(marksButton());
    await user.click(cells[0]);
    await user.keyboard('3');

    // The 3 pencilled into cell 1 is now impossible in this row and disappears...
    expect(marksOf(cells[1])).toEqual([]);
    // ...but cell 2's unrelated 4 is untouched.
    expect(marksOf(cells[2])).toEqual(['4']);
  });

  it('switching auto-clear marks off leaves peer pencil marks in place after entering a value', async () => {
    const user = userEvent.setup();
    render(<TestGame />);
    const cells = screen.getAllByRole('gridcell');

    await user.click(screen.getByRole('button', { name: 'Settings' }));
    await user.click(screen.getByRole('switch', { name: 'Auto-clear notes' }));
    expect(screen.getByRole('switch', { name: 'Auto-clear notes' })).not.toBeChecked();

    // No need to dismiss the popover first: the next press outside it closes
    // it, which hands the keyboard back to the board.
    await user.click(marksButton());
    await user.click(cells[1]);
    await user.keyboard('3');
    expect(marksOf(cells[1])).toEqual(['3']);

    await user.click(marksButton());
    await user.click(cells[0]);
    await user.keyboard('3');

    expect(marksOf(cells[1])).toEqual(['3']);
  });

  // Space is the pencil-mark shortcut, so it must reach the focused switch and
  // not the board. This one is covered twice over — by the `<input>` guard and
  // by the popover suspending the shortcuts — and has to hold either way.
  it('Space toggles the focused auto-clear switch without toggling pencil-mark mode', async () => {
    const user = userEvent.setup();
    render(<TestGame />);

    await user.click(screen.getByRole('button', { name: 'Settings' }));
    // The panel opens focused on the theme picker's current choice (the first
    // control in it); the switch is the next tab stop.
    expect(screen.getByRole('radio', { name: 'System' })).toHaveFocus();
    await user.tab();

    const toggle = screen.getByRole('switch', { name: 'Auto-clear notes' });
    expect(toggle).toHaveFocus();
    expect(toggle).toBeChecked();
    expect(marksButton()).toHaveAttribute('aria-pressed', 'false');

    await user.keyboard(' ');

    expect(toggle).not.toBeChecked();
    expect(marksButton()).toHaveAttribute('aria-pressed', 'false');
  });

  /*
   * The wizard panel is nothing but `<button>`s, so nothing about the focused
   * element says "leave the keyboard alone" — the app has to say so explicitly.
   */
  describe('an open popover owns the keyboard', () => {
    it('digits, H and Backspace never reach the hidden board', async () => {
      const user = userEvent.setup();
      render(<TestGame />);
      const cells = screen.getAllByRole('gridcell');

      await user.click(cells[0]);
      await user.keyboard('1');
      expect(valueOf(cells[0])).toBe('1');

      await user.click(screen.getByRole('button', { name: 'New game' }));
      expect(screen.getByRole('dialog')).toBeInTheDocument();

      await user.keyboard('4');
      expect(valueOf(cells[0])).toBe('1');

      await user.keyboard('h');
      expect(screen.getByRole('dialog')).toHaveAccessibleName('New game');
      expect(hintButton()).toHaveAttribute('aria-expanded', 'false');

      await user.keyboard('{Backspace}');
      expect(valueOf(cells[0])).toBe('1');

      // Arrows belong to the panel too, so the selection stays where it was.
      await user.keyboard('{ArrowRight}');
      expect(cells[0].className).toContain('kk-cell--selected');
      expect(cells[1].className).not.toContain('kk-cell--selected');

      // Escape closes the panel, and only then does the board answer again.
      await user.keyboard('{Escape}');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      await user.click(cells[0]);
      await user.keyboard('{Backspace}');
      expect(valueOf(cells[0])).toBeNull();
    });

    it('Space activates the focused wizard option instead of flipping pencil-mark mode', async () => {
      const user = userEvent.setup();
      render(<TestGame />);

      await user.click(screen.getByRole('button', { name: 'New game' }));
      // The panel opens on the size being played, which is the 4x4 fixture.
      const current = screen.getByRole('button', { name: '4 by 4' });
      expect(current).toHaveFocus();
      expect(marksButton()).toHaveAttribute('aria-pressed', 'false');

      await user.keyboard(' ');

      // Space pressed the button, so the wizard advanced to step two...
      expect(screen.getByRole('button', { name: 'Easy' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: '4 by 4' })).not.toBeInTheDocument();
      // ...and the game's own Space shortcut never fired.
      expect(marksButton()).toHaveAttribute('aria-pressed', 'false');
    });

    it('the hint panel takes the keyboard like any other', async () => {
      const user = userEvent.setup();
      render(<TestGame />);
      const cells = screen.getAllByRole('gridcell');

      await user.click(cells[0]);
      await user.click(hintButton());

      await user.keyboard('3');
      expect(valueOf(cells[0])).toBeNull();
      await user.keyboard('{ArrowRight}');
      expect(cells[0].className).toContain('kk-cell--selected');
      expect(marksButton()).toHaveAttribute('aria-pressed', 'false');
    });

    /* One slot, so there is never a moment with two panels on screen. */
    it('opening the hint panel closes a header one, and the other way round', async () => {
      const user = userEvent.setup();
      render(<TestGame />);

      await user.click(screen.getByRole('button', { name: 'Settings' }));
      expect(screen.getByRole('dialog')).toHaveAccessibleName('Settings');

      await user.click(hintButton());
      expect(screen.getAllByRole('dialog')).toHaveLength(1);
      expect(screen.getByRole('dialog')).toHaveAccessibleName('Hint');

      await user.click(screen.getByRole('button', { name: 'New game' }));
      expect(screen.getAllByRole('dialog')).toHaveLength(1);
      expect(hintButton()).toHaveAttribute('aria-expanded', 'false');
    });
  });
});
