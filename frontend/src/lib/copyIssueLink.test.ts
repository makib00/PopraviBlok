import { describe, expect, it, vi } from 'vitest';
import { buildIssueLink, copyText } from './copyIssueLink';

describe('buildIssueLink', () => {
  it('AC3: keeps origin and base path, drops query string and existing hash', () => {
    const location = { origin: 'http://localhost:5173', pathname: '/PopraviBlok/' };
    // Full href would be http://localhost:5173/PopraviBlok/?x=1#/issues/abc?foo
    expect(buildIssueLink(location, 'abc')).toBe('http://localhost:5173/PopraviBlok/#/issues/abc');
  });

  it('AC3: builds the GitHub Pages link', () => {
    const location = { origin: 'https://makib00.github.io', pathname: '/PopraviBlok/' };
    expect(buildIssueLink(location, '3f2b9c1e-0000-4000-8000-000000000001'))
      .toBe('https://makib00.github.io/PopraviBlok/#/issues/3f2b9c1e-0000-4000-8000-000000000001');
  });

  it('encodes characters that are unsafe in a URL', () => {
    const location = { origin: 'http://localhost:5173', pathname: '/PopraviBlok/' };
    expect(buildIssueLink(location, 'a b/c')).toBe('http://localhost:5173/PopraviBlok/#/issues/a%20b%2Fc');
  });
});

describe('copyText', () => {
  it('AC4: writes the text once and reports success', async () => {
    const clipboard = { writeText: vi.fn().mockResolvedValue(undefined) };
    await expect(copyText('https://x/#/issues/1', clipboard)).resolves.toBe('success');
    expect(clipboard.writeText).toHaveBeenCalledTimes(1);
    expect(clipboard.writeText).toHaveBeenCalledWith('https://x/#/issues/1');
  });

  it('AC6: reports an error when writeText rejects', async () => {
    const clipboard = { writeText: vi.fn().mockRejectedValue(new DOMException('denied', 'NotAllowedError')) };
    await expect(copyText('https://x', clipboard)).resolves.toBe('error');
  });

  it('AC6: reports an error when writeText throws synchronously', async () => {
    const clipboard = { writeText: vi.fn(() => { throw new Error('boom'); }) };
    await expect(copyText('https://x', clipboard)).resolves.toBe('error');
  });

  it.each([
    ['undefined', undefined],
    ['null', null],
  ] as const)('AC6: reports an error when the clipboard is %s', async (_label, clipboard) => {
    await expect(copyText('https://x', clipboard)).resolves.toBe('error');
  });

  it('AC6: reports an error when the clipboard has no writeText', async () => {
    await expect(copyText('https://x', {} as Pick<Clipboard, 'writeText'>)).resolves.toBe('error');
  });
});
