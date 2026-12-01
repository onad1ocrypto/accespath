import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const cssPath = resolve(process.cwd(), 'static/accesspath-ui/src/styles.css');
const cssText = readFileSync(cssPath, 'utf8');

function extractCssVar(name: string): string {
  const match = cssText.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`));
  assert.ok(match, `Expected CSS variable ${name} with 6-digit hex color`);
  return match[1];
}

function hexToRgb(hex: string): [number, number, number] {
  const cleaned = hex.replace('#', '');
  return [
    parseInt(cleaned.slice(0, 2), 16),
    parseInt(cleaned.slice(2, 4), 16),
    parseInt(cleaned.slice(4, 6), 16)
  ];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

describe('Automated CSS accessibility checks (distinct from manual keyboard/screen-reader testing)', () => {
  it('meets WCAG 2.1 AA (>= 4.5:1) contrast ratio for all primary text and status badge pairs', () => {
    const pairs: Array<{ label: string; fg: string; bg: string; minRatio: number }> = [
      {
        label: 'Primary text on surface',
        fg: extractCssVar('--text-primary'),
        bg: extractCssVar('--bg-surface'),
        minRatio: 4.5
      },
      {
        label: 'Secondary text on surface',
        fg: extractCssVar('--text-secondary'),
        bg: extractCssVar('--bg-surface'),
        minRatio: 4.5
      },
      {
        label: 'Secondary text on page background',
        fg: extractCssVar('--text-secondary'),
        bg: extractCssVar('--bg-page'),
        minRatio: 4.5
      },
      {
        label: 'Primary button text on accent primary',
        fg: '#ffffff',
        bg: extractCssVar('--accent-primary'),
        minRatio: 4.5
      },
      {
        label: 'Danger button text (#ffffff on #ae2e24)',
        fg: '#ffffff',
        bg: '#ae2e24',
        minRatio: 4.5
      },
      {
        label: 'Passed badge text on Passed bg',
        fg: extractCssVar('--passed-text'),
        bg: extractCssVar('--passed-bg'),
        minRatio: 4.5
      },
      {
        label: 'Issue Open badge text on Open bg',
        fg: extractCssVar('--open-text'),
        bg: extractCssVar('--open-bg'),
        minRatio: 4.5
      },
      {
        label: 'Retest Needed badge text on Retest bg',
        fg: extractCssVar('--retest-text'),
        bg: extractCssVar('--retest-bg'),
        minRatio: 4.5
      },
      {
        label: 'Failed badge text on Failed bg',
        fg: extractCssVar('--failed-text'),
        bg: extractCssVar('--failed-bg'),
        minRatio: 4.5
      },
      {
        label: 'Not Tested badge text on Not Tested bg',
        fg: extractCssVar('--not-tested-text'),
        bg: extractCssVar('--not-tested-bg'),
        minRatio: 4.5
      },
      {
        label: 'Access Unavailable badge text on Unavailable bg',
        fg: extractCssVar('--unavail-text'),
        bg: extractCssVar('--unavail-bg'),
        minRatio: 4.5
      }
    ];

    for (const pair of pairs) {
      const ratio = contrastRatio(pair.fg, pair.bg);
      assert.ok(
        ratio >= pair.minRatio,
        `${pair.label} (${pair.fg} on ${pair.bg}) contrast ratio ${ratio.toFixed(2)}:1 is below ${pair.minRatio}:1`
      );
    }
  });

  it('includes visible focus-visible styles and prefers-reduced-motion media query', () => {
    assert.match(cssText, /:focus-visible\s*\{/);
    assert.match(cssText, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
  });
});
