import { useCallback, useEffect, useRef, useState } from 'react';
import type { CombinationLine, CombinationsView } from '../game/useGame';
import { CombinationsIcon, CorrectnessIcon, HintIcon, NumberIcon, TipIcon } from './icons';
import { Popover } from './Popover';
import './HintMenu.css';

interface ChoicesProps {
  text: string | null;
  title: string | null;
  explain: string | null;
  canCheck: boolean;
  canCombine: boolean;
  onCorrectness: () => number;
  onTip: () => void;
  onNumber: () => void;
  onCombinations: () => CombinationsView | null;
  onClose: () => void;
}

/**
 * Which screen the panel is on. Choosing is one-way until the panel closes, so
 * only one of the four can ever have been pressed: `game` shows whatever the
 * ladder last worked out, `own` a sentence the panel wrote itself, and
 * `combinations` the cage's combination list.
 */
type Screen =
  | { kind: 'choices' }
  | { kind: 'game' }
  | { kind: 'own'; text: string }
  | { kind: 'combinations'; view: CombinationsView };

const CHOICES: Screen = { kind: 'choices' };

/** The check's whole answer in words. The board carries the rest of it. */
function verdictText(wrong: number): string {
  if (wrong === 0) return 'Everything is correct';
  if (wrong === 1) return 'The marked cell is incorrect';
  return `The ${wrong} marked cells are incorrect`;
}

/**
 * The panel's contents: four choices, or whatever one of them produced — a
 * sentence, or the cage's combination list.
 *
 * Its own component so which screen is showing lives and dies with the open
 * panel — the popover unmounts its children on close, so reopening always
 * starts back at the four choices with nothing to reset.
 */
function HintChoices({
  text,
  title,
  explain,
  canCheck,
  canCombine,
  onCorrectness,
  onTip,
  onNumber,
  onCombinations,
  onClose,
}: ChoicesProps) {
  const [screen, setScreen] = useState<Screen>(CHOICES);
  const contentRef = useRef<HTMLElement | null>(null);
  const setContent = useCallback((element: HTMLElement | null) => {
    contentRef.current = element;
  }, []);
  const explaining = screen.kind !== 'choices';

  /*
   * The button that was focused has just been replaced by content, so focus has
   * to be placed again or it falls back to the body and the panel loses its
   * keyboard flow. Landing on the content itself is also what reads it out:
   * a live region inside a dialog the reader has only just entered competes
   * with the dialog's own announcement. A callback ref rather than a typed one
   * because the content is a `<p>` for a sentence and a `<div>` for the
   * combination list, and only one is mounted at a time.
   */
  useEffect(() => {
    if (explaining) contentRef.current?.focus();
  }, [explaining]);

  return (
    <>
      {screen.kind === 'combinations' ? (
        <CombinationList view={screen.view} setContent={setContent} />
      ) : screen.kind === 'game' ? (
        /*
         * A tip teaches as well as tells: the strategy's name above, the
         * conclusion, then why it holds on this board. One focus target for all
         * three, so a screen reader reads the lesson through in order.
         */
        <div className="kk-tip" ref={setContent} tabIndex={-1}>
          {title ? <p className="kk-tip__title">{title}</p> : null}
          <p className="kk-hint-menu__text">{text}</p>
          {explain ? <p className="kk-tip__explain">{explain}</p> : null}
        </div>
      ) : screen.kind === 'own' ? (
        <p className="kk-hint-menu__text" ref={(element) => setContent(element)} tabIndex={-1}>
          {screen.text}
        </p>
      ) : (
        <div className="kk-hint-menu__choices">
          {/*
            Correctness has a sentence either way — a count of what is wrong, or
            the news that nothing is — so it stays open and says it, exactly as
            Tip does. It used to close on the press, back when its whole answer
            was painted on the board and a panel over the action row would have
            covered part of what it just said.

            Disabled on an empty board: there is nothing to judge, and the
            choice removes its ink rather than gaining chrome (§4.2.1). Tip and
            Number both have something to say about a blank grid, so neither
            goes with it.
          */}
          <button
            type="button"
            className="kk-control kk-control--stack kk-hint-menu__choice"
            disabled={!canCheck}
            onClick={() => setScreen({ kind: 'own', text: verdictText(onCorrectness()) })}
          >
            <CorrectnessIcon size={22} />
            <span className="kk-control__label">Correctness</span>
          </button>
          {/*
            Combinations lists the digit sets the selected cell's cage could
            hold, so it needs a cage to talk about. Disabled with no selection,
            for the same reason Correctness is disabled on an empty board: the
            choice loses its ink rather than gaining chrome (§4.2.1). It stays
            open and shows its list, the way Tip stays open and shows its
            sentence — there is nothing to write on the board, so nothing to get
            out of the way of.
          */}
          <button
            type="button"
            className="kk-control kk-control--stack kk-hint-menu__choice"
            disabled={!canCombine}
            onClick={() => {
              const view = onCombinations();
              if (view) setScreen({ kind: 'combinations', view });
            }}
          >
            <CombinationsIcon size={22} />
            <span className="kk-control__label">Combinations</span>
          </button>
          <button
            type="button"
            className="kk-control kk-control--stack kk-hint-menu__choice"
            onClick={() => {
              onTip();
              setScreen({ kind: 'game' });
            }}
          >
            <TipIcon size={22} />
            <span className="kk-control__label">Tip</span>
          </button>
          {/*
            Number always writes a digit and closes — the one the ladder reasons
            out, or a revealed one when it cannot, but a digit either way. So
            there is no explanation to stay open for: the press gets out of the
            way of the number it just placed.
          */}
          <button
            type="button"
            className="kk-control kk-control--stack kk-hint-menu__choice"
            onClick={() => {
              onNumber();
              onClose();
            }}
          >
            <NumberIcon size={22} />
            <span className="kk-control__label">Number</span>
          </button>
        </div>
      )}
    </>
  );
}

/**
 * The combination list, shown in place of the choices once Combinations is
 * pressed. A caption names the cage, then every combination in turn — the ones
 * the board still allows first, the ones it has ruled out struck through and
 * greyed below them (the engine has already sorted them that way).
 *
 * The list is a focus target of its own (`tabIndex={-1}`), like the tip
 * sentence, so pressing the choice does not orphan focus on the body. Ruled-out
 * lines carry both a strike-through and a spoken "(ruled out)" tail, so the
 * distinction never rests on colour alone (STYLE_GUIDE.md §2.4).
 *
 * The possible and ruled-out combinations are two separate grids so the struck
 * ones always begin a fresh row: no row mixes the two, and each grid restarts
 * the per-column alignment (HintMenu.css) from its own first cell.
 */
function CombinationList({
  view,
  setContent,
}: {
  view: CombinationsView;
  setContent: (element: HTMLElement | null) => void;
}) {
  return (
    <div className="kk-combos" ref={setContent} tabIndex={-1}>
      <p className="kk-combos__caption">Combinations for {view.cageLabel}</p>
      {view.lines === null ? (
        <p className="kk-combos__note">Too many combinations to list</p>
      ) : (
        <>
          <CombinationGrid lines={view.lines.filter((line) => line.possible)} />
          <CombinationGrid lines={view.lines.filter((line) => !line.possible)} />
        </>
      )}
    </div>
  );
}

/** One grid of combinations, all possible or all ruled out. Renders nothing when empty. */
function CombinationGrid({ lines }: { lines: CombinationLine[] }) {
  if (lines.length === 0) return null;
  return (
    <ul className="kk-combos__list">
      {lines.map((line) => (
        <li
          key={line.text}
          className={
            line.possible ? 'kk-combos__item' : 'kk-combos__item kk-combos__item--ruled-out'
          }
        >
          <span aria-hidden={!line.possible || undefined}>{line.text}</span>
          {!line.possible && <span className="kk-sr-only">{line.text}, ruled out</span>}
        </li>
      ))}
    </ul>
  );
}

export interface HintMenuProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The sentence the game currently has to offer, or null when it has none. */
  text: string | null;
  /** The strategy's name, shown small above the sentence. */
  title?: string | null;
  /** Why the sentence holds on this board — the lesson in the tip. */
  explain?: string | null;
  /** Whether the board has anything filled in for the check to judge. */
  canCheck: boolean;
  /** Whether a cell is selected, so a cage exists to list combinations for. */
  canCombine: boolean;
  /** Judge every filled cell against the solution. Reports how many were wrong. */
  onCorrectness: () => number;
  /** Explain the easiest step available, in words and on the board. */
  onTip: () => void;
  /** Write a digit — the ladder's next, or a revealed one when it is stuck. */
  onNumber: () => void;
  /** List the selected cell's cage combinations. Null when nothing is selected. */
  onCombinations: () => CombinationsView | null;
}

/**
 * The Hint button and the panel it opens.
 *
 * One press, four choices — the button no longer renames itself, because
 * nothing is ever armed behind it. What replaced the old second press is the
 * Number choice, which writes a digit outright; Combinations is the second,
 * listing the ways the selected cell's cage could be filled.
 *
 * The panel is a bottom sheet (`animated`, styled in HintMenu.css): it rises
 * from the bottom of the viewport, the width of the content column, over the
 * controls it belongs with — Undo, Redo, Notes and the digit row, all unusable
 * while a modal panel is open anyway.
 */
export function HintMenu({
  open,
  onOpenChange,
  text,
  title = null,
  explain = null,
  canCheck,
  canCombine,
  onCorrectness,
  onTip,
  onNumber,
  onCombinations,
}: HintMenuProps) {
  return (
    <Popover
      label="Hint"
      className="kk-hint-menu"
      animated
      trigger={
        <>
          <HintIcon size={22} />
          <span className="kk-control__label">Hint</span>
        </>
      }
      triggerClassName="kk-control--stack kk-keypad__action"
      triggerKeyShortcuts="H"
      open={open}
      onOpenChange={onOpenChange}
    >
      <HintChoices
        text={text}
        title={title}
        explain={explain}
        canCheck={canCheck}
        canCombine={canCombine}
        onCorrectness={onCorrectness}
        onTip={onTip}
        onNumber={onNumber}
        onCombinations={onCombinations}
        onClose={() => onOpenChange(false)}
      />
    </Popover>
  );
}
