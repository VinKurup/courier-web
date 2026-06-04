import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ConfirmStrip } from './ConfirmStrip';

describe('ConfirmStrip', () => {
  it('renders nothing when count is 0', () => {
    const { container } = render(<ConfirmStrip count={0} onConfirm={() => {}} onDiscard={() => {}} />);
    expect(container.firstChild).toBeNull();
  });

  it('shows a singular label for one change', () => {
    render(<ConfirmStrip count={1} onConfirm={() => {}} onDiscard={() => {}} />);
    expect(screen.getByText('1 change ready')).toBeTruthy();
  });

  it('shows a plural label and fires handlers', () => {
    const onConfirm = vi.fn();
    const onDiscard = vi.fn();
    render(<ConfirmStrip count={3} onConfirm={onConfirm} onDiscard={onDiscard} />);
    expect(screen.getByText('3 changes ready')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(onConfirm).toHaveBeenCalledOnce();
    expect(onDiscard).toHaveBeenCalledOnce();
  });

  it('disables buttons and shows progress while busy', () => {
    render(<ConfirmStrip count={2} busy onConfirm={() => {}} onDiscard={() => {}} />);
    expect(screen.getByRole('button', { name: 'Confirming…' })).toHaveProperty('disabled', true);
  });

  it('uses a custom label and busy verb', () => {
    render(<ConfirmStrip count={1} label="Send" busy onConfirm={() => {}} onDiscard={() => {}} />);
    expect(screen.getByRole('button', { name: 'Sending…' })).toHaveProperty('disabled', true);
  });

  it('renders a detail subtitle when provided', () => {
    render(<ConfirmStrip count={1} detail="to 1,240 subscribers" onConfirm={() => {}} onDiscard={() => {}} />);
    expect(screen.getByText('to 1,240 subscribers')).toBeTruthy();
  });

  it('shows the change count by default', () => {
    render(<ConfirmStrip count={2} onConfirm={vi.fn()} onDiscard={vi.fn()} />)
    expect(screen.getByText('2 changes ready')).toBeTruthy()
  })

  it('shows a custom summary instead of the count when provided', () => {
    render(
      <ConfirmStrip
        count={1}
        summary="Unpublished changes"
        label="Publish"
        onConfirm={vi.fn()}
        onDiscard={vi.fn()}
      />,
    )
    expect(screen.getByText('Unpublished changes')).toBeTruthy()
    expect(screen.queryByText(/change(s)? ready/)).toBeNull()
    expect(screen.getByRole('button', { name: 'Publish' })).toBeTruthy()
  })
});
