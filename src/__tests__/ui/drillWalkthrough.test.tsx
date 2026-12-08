import React from 'react';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { CAMERA_CONSENT, renderApp, renderNavigator } from './helpers';
import { DrillWalkthrough, DrillCountdown, DRILL_GUIDES } from '../../components/DrillWalkthrough';
import { GlassesPovStage } from '../../components/GlassesPovStage';

async function advance(totalMs: number, chunkMs = 500) {
  for (let t = 0; t < totalMs; t += chunkMs) {
    await act(async () => {
      jest.advanceTimersByTime(chunkMs);
    });
  }
}

describe('DrillWalkthrough + countdown on the drill screen', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('opens the walkthrough on first visit with a demo, 3 steps and Ready/Skip', async () => {
    await renderNavigator({ initialRoute: 'Combine', initial: { consents: [CAMERA_CONSENT] } });
    expect(screen.getByTestId('drill-walkthrough')).toBeTruthy();
    expect(screen.getByTestId('drill-demo')).toBeTruthy();
    expect(screen.getByTestId('demo-skeleton')).toBeTruthy();
    expect(screen.getByText('Set up')).toBeTruthy();
    expect(screen.getByText('The move')).toBeTruthy();
    expect(screen.getByText('What is scored')).toBeTruthy();
    expect(screen.getByTestId('walkthrough-ready')).toBeTruthy();
    expect(screen.getByTestId('walkthrough-skip')).toBeTruthy();
  });

  it('Ready runs a 3-2-1 countdown and then starts the drill', async () => {
    await renderNavigator({ initialRoute: 'Combine', initial: { consents: [CAMERA_CONSENT] } });
    await fireEvent.press(screen.getByTestId('simulate-toggle'));
    await fireEvent.press(screen.getByTestId('walkthrough-ready'));
    expect(screen.queryByTestId('drill-walkthrough')).toBeNull();
    expect(screen.getByTestId('countdown-value')).toHaveTextContent('3');
    expect(screen.getByTestId('telemetry-phase')).toHaveTextContent('IDLE');
    await advance(1000);
    expect(screen.getByTestId('countdown-value')).toHaveTextContent('2');
    await advance(1000);
    expect(screen.getByTestId('countdown-value')).toHaveTextContent('1');
    await advance(1000);
    expect(screen.queryByTestId('drill-countdown')).toBeNull();
    await advance(3000);
    expect(screen.getByTestId('telemetry-phase')).not.toHaveTextContent('IDLE');
  });

  it('Skip dismisses it; How to reopens it; a seen drill stays closed on re-select', async () => {
    await renderNavigator({ initialRoute: 'Combine', initial: { consents: [CAMERA_CONSENT] } });
    await fireEvent.press(screen.getByTestId('walkthrough-skip'));
    expect(screen.queryByTestId('drill-walkthrough')).toBeNull();
    await fireEvent.press(screen.getByTestId('drill-howto'));
    expect(screen.getByTestId('drill-walkthrough')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('walkthrough-skip'));
    // the other drill has not been seen yet, so it opens its own walkthrough
    await fireEvent.press(screen.getByTestId('drill-option-agility_shuttle'));
    expect(screen.getByTestId('drill-walkthrough')).toBeTruthy();
    expect(screen.getByText('5-10-5 CUTS BETWEEN THE CONES')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('walkthrough-skip'));
    await fireEvent.press(screen.getByTestId('drill-option-ball_mastery'));
    expect(screen.queryByTestId('drill-walkthrough')).toBeNull();
  });

  it('Ready is blocked without camera consent', async () => {
    await renderNavigator({ initialRoute: 'Combine' });
    await fireEvent.press(screen.getByTestId('walkthrough-ready'));
    expect(screen.queryByTestId('drill-countdown')).toBeNull();
    expect(screen.getByTestId('drill-walkthrough')).toBeTruthy();
  });

  it('the start button closes the walkthrough and starts immediately', async () => {
    await renderNavigator({ initialRoute: 'Combine', initial: { consents: [CAMERA_CONSENT] } });
    await fireEvent.press(screen.getByTestId('simulate-toggle'));
    await fireEvent.press(screen.getByTestId('drill-start'));
    expect(screen.queryByTestId('drill-walkthrough')).toBeNull();
    await advance(3000);
    expect(screen.getByTestId('telemetry-phase')).not.toHaveTextContent('IDLE');
  });

  it('shows the hero title and a big live counter', async () => {
    await renderNavigator({ initialRoute: 'Combine' });
    expect(screen.getByTestId('drill-hero-title')).toHaveTextContent('Ball Mastery');
    expect(screen.getByTestId('live-counter')).toHaveTextContent('0');
  });

  it('exports guides for both drills and renders both demos', async () => {
    expect(Object.keys(DRILL_GUIDES).sort()).toEqual(['agility_shuttle', 'ball_mastery']);
    const onReady = jest.fn();
    const onSkip = jest.fn();
    await renderApp(
      <DrillWalkthrough drill="agility_shuttle" onReady={onReady} onSkip={onSkip} />,
    );
    await fireEvent.press(screen.getByTestId('walkthrough-ready'));
    await fireEvent.press(screen.getByTestId('walkthrough-skip'));
    expect(onReady).toHaveBeenCalledTimes(1);
    expect(onSkip).toHaveBeenCalledTimes(1);
    await advance(500);
  });

  it('DrillCountdown renders the number', async () => {
    await renderApp(<DrillCountdown value={2} />);
    expect(screen.getByTestId('countdown-value')).toHaveTextContent('2');
  });
});

describe('Glasses POV mode (concept preview)', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('has its own source chip, a concept tag, and runs the simulated drill', async () => {
    await renderNavigator({ initialRoute: 'Combine', initial: { consents: [CAMERA_CONSENT] } });
    await fireEvent.press(screen.getByTestId('walkthrough-skip'));
    expect(screen.getByTestId('source-glasses')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('source-glasses'));
    expect(screen.getByTestId('source-glasses').props.accessibilityState).toMatchObject({
      selected: true,
    });
    expect(screen.getByTestId('glasses-pov-stage')).toBeTruthy();
    expect(screen.getByTestId('glasses-concept-tag')).toHaveTextContent(
      'Concept preview — simulated HUD',
    );
    await fireEvent.press(screen.getByTestId('drill-start'));
    await advance(15000, 1000);
    expect(screen.getByTestId('pose-source')).toHaveTextContent('MOCK');
    expect(Number(screen.getByTestId('glasses-counter').props.children)).toBeGreaterThan(0);
    expect(screen.getByTestId('glasses-timer')).not.toHaveTextContent('00:00.0');
  });

  it('GlassesPovStage renders the shuttle HUD and marks the active target', async () => {
    await renderApp(
      <GlassesPovStage
        drill="agility_shuttle"
        running
        count={3}
        elapsedMs={4200}
        rate={2.5}
        cueText="Turn sharp"
        targetSide={1}
        cameraAllowed={false}
      />,
    );
    expect(screen.getByTestId('glasses-counter')).toHaveTextContent('3');
    expect(screen.getByTestId('glasses-pace')).toHaveTextContent(/2.5/);
    expect(screen.getByTestId('glasses-caption')).toHaveTextContent('Turn sharp');
    expect(screen.getByTestId('glasses-target-right')).toBeTruthy();
    expect(screen.getByTestId('glasses-target-left')).toBeTruthy();
  });
});
