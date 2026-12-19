import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { SAMPLE_PUZZLE } from './fixtures/samplePuzzle';

/*
 * Android's back button, driven through the same handler the native listener
 * would call. The platform module is replaced so the test can press "back"
 * and see whether the app asked to leave; generation is stubbed as in
 * App.test.tsx so the board arrives instantly.
 */
const native = vi.hoisted(() => ({
  back: null as null | (() => void),
  leaveApp: vi.fn(),
}));

vi.mock('./platform/native', () => ({
  isNativeApp: true,
  initNativeShell: () => {},
  syncSystemBars: () => {},
  leaveApp: native.leaveApp,
  onBackButton: (handler: () => void) => {
    native.back = handler;
    return () => {
      native.back = null;
    };
  },
}));

vi.mock('./engine', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./engine')>();
  return { ...actual, generatePuzzle: () => SAMPLE_PUZZLE };
});

const pressBack = () =>
  act(() => {
    native.back?.();
  });
const coverHeading = () => screen.queryByRole('heading', { name: 'Cagey' });

describe('Android back button', () => {
  beforeEach(() => {
    localStorage.clear();
    native.leaveApp.mockReset();
  });

  it('from the cover, sends the app to the background', () => {
    render(<App />);
    pressBack();
    expect(native.leaveApp).toHaveBeenCalledTimes(1);
    expect(coverHeading()).toBeInTheDocument();
  });

  it('closes an open panel before doing anything else', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Settings' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    pressBack();
    expect(native.leaveApp).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('steps from the board back to the cover, then out', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'New game' }));
    await user.click(screen.getByRole('button', { name: '4 by 4' }));
    await user.click(screen.getByRole('button', { name: 'Easy' }));
    await screen.findByRole('button', { name: 'Hint' });

    // The hint panel first: back closes it and leaves the board up.
    await user.click(screen.getByRole('button', { name: 'Hint' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    pressBack();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getAllByRole('gridcell')).toHaveLength(16);

    pressBack();
    expect(coverHeading()).toBeInTheDocument();
    expect(native.leaveApp).not.toHaveBeenCalled();

    pressBack();
    expect(native.leaveApp).toHaveBeenCalledTimes(1);
  });
});
