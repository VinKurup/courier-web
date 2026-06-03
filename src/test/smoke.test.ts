import { describe, it, expect } from 'vitest';

describe('test harness', () => {
  it('runs assertions', () => {
    expect(1 + 1).toBe(2);
  });

  it('has a jsdom DOM environment', () => {
    expect(typeof document).not.toBe('undefined');
    const el = document.createElement('div');
    el.textContent = 'ok';
    expect(el.textContent).toBe('ok');
  });
});
