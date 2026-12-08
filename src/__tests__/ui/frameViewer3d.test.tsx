import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { renderNavigator, simulateResult } from './helpers';

const mockEngine = {
  setColorway: jest.fn(),
  setExploded: jest.fn(),
  setHotspotsVisible: jest.fn(),
  setHotspotElement: jest.fn(),
  resetView: jest.fn(),
  dispose: jest.fn(),
};
let mockWebGL = true;
let mockOpts: { onReady: () => void; onError: (r: string) => void } | null = null;

jest.mock('../../components/frameViewer/engine', () => ({
  supportsWebGL: () => mockWebGL,
  createFrameEngine: (opts: { onReady: () => void; onError: (r: string) => void }) => {
    mockOpts = opts;
    return mockEngine;
  },
}));

import { FrameViewer3D as WebViewer } from '../../components/FrameViewer3D.web';
import { FrameViewer3D as NativeViewer } from '../../components/FrameViewer3D';
import { COLORWAYS, HOTSPOTS, getColorway } from '../../components/frameViewer/config';
import { DISPLAY_DISCLAIMER } from '../../screens/FramesScreen';
import { colors } from '../../theme/tokens';

const IMG = 1;

describe('FrameViewer3D web', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockWebGL = true;
    mockOpts = null;
  });

  it('shows the loading state, then the controls once the model is ready', async () => {
    await render(<WebViewer fallbackImage={IMG} label="FieldVZN Shield" />);
    expect(screen.getByTestId('frame-viewer-loading')).toBeTruthy();
    await act(async () => mockOpts?.onReady());
    expect(screen.queryByTestId('frame-viewer-loading')).toBeNull();
    expect(screen.getByTestId('frame-viewer-hint')).toBeTruthy();
    for (const cw of COLORWAYS) expect(screen.getByTestId(`frame-colorway-${cw.id}`)).toBeTruthy();
    for (const h of HOTSPOTS) expect(screen.getByTestId(`frame-hotspot-${h.id}`)).toBeTruthy();
    expect(screen.getByText('Sensor pod — Concept preview')).toBeTruthy();
  });

  it('selecting a colourway updates the engine and the selected state', async () => {
    await render(<WebViewer fallbackImage={IMG} label="x" />);
    await fireEvent.press(screen.getByTestId('frame-colorway-lime'));
    expect(mockEngine.setColorway).toHaveBeenCalledWith('lime');
    expect(screen.getByTestId('frame-colorway-lime').props.accessibilityState.selected).toBe(true);
    expect(screen.getByTestId('frame-colorway-obsidian').props.accessibilityState.selected).toBe(false);
  });

  it('toggles exploded view, callouts and resets the view', async () => {
    await render(<WebViewer fallbackImage={IMG} label="x" />);
    await fireEvent.press(screen.getByTestId('frame-explode-toggle'));
    expect(mockEngine.setExploded).toHaveBeenLastCalledWith(true);
    await fireEvent.press(screen.getByTestId('frame-explode-toggle'));
    expect(mockEngine.setExploded).toHaveBeenLastCalledWith(false);
    await fireEvent.press(screen.getByTestId('frame-labels-toggle'));
    expect(mockEngine.setHotspotsVisible).toHaveBeenLastCalledWith(false);
    await fireEvent.press(screen.getByTestId('frame-reset-view'));
    expect(mockEngine.resetView).toHaveBeenCalled();
  });

  it('falls back to the static image without WebGL', async () => {
    mockWebGL = false;
    await render(<WebViewer fallbackImage={IMG} label="x" />);
    expect(screen.getByTestId('frame-viewer-fallback')).toBeTruthy();
    expect(screen.queryByTestId('frame-colorway-obsidian')).toBeNull();
    expect(mockOpts).toBeNull();
  });

  it('falls back and disposes the engine when the model fails to load', async () => {
    await render(<WebViewer fallbackImage={IMG} label="x" />);
    await act(async () => mockOpts?.onError('model-load-failed'));
    expect(screen.getByTestId('frame-viewer-fallback')).toBeTruthy();
    expect(mockEngine.dispose).toHaveBeenCalled();
  });

  it('disposes the engine on unmount', async () => {
    const view = await render(<WebViewer fallbackImage={IMG} label="x" />);
    await view.unmount();
    expect(mockEngine.dispose).toHaveBeenCalled();
  });
});

describe('FrameViewer3D native', () => {
  it('renders the static image', async () => {
    await render(<NativeViewer fallbackImage={IMG} label="FieldVZN Shield" />);
    expect(screen.getByTestId('frame-viewer-fallback')).toBeTruthy();
  });
});

describe('colourway config', () => {
  it('uses token colours and falls back to the first colourway', () => {
    expect(getColorway('lime').parts.arm_left).toBe(colors.accent);
    expect(getColorway('cyan').parts.band_left).toBe(colors.telemetry);
    expect(getColorway('nope' as never).id).toBe('obsidian');
  });
});

describe('FramesScreen hero', () => {
  it('shows the product name, disclaimer and viewer above the existing gallery', async () => {
    await renderNavigator({ initialRoute: 'OVRCard', seed: [simulateResult('ball_mastery')] });
    await act(async () => {});
    await fireEvent.press(screen.getByTestId('ovr-frames'));
    expect(screen.getByTestId('frames-product-name')).toBeTruthy();
    expect(screen.getByTestId('frame-viewer')).toBeTruthy();
    expect(screen.getAllByText(DISPLAY_DISCLAIMER).length).toBeGreaterThan(0);
    expect(DISPLAY_DISCLAIMER).toBe('Unvalidated display prototype — not eye protection');
    expect(screen.getByTestId('frames-gallery')).toBeTruthy();
  });
});
