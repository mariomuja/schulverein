// @vitest-environment happy-dom
import { createElement as h } from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useClientMounted } from '../components/useClientMounted.js';

function Probe() {
  const mounted = useClientMounted();
  return h('span', null, mounted ? 'client' : 'server');
}

describe('useClientMounted', () => {
  it('is true after client effects run', () => {
    render(h(Probe));
    expect(screen.getByText('client')).toBeTruthy();
  });
});
