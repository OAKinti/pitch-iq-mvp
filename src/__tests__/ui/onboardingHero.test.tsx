import React from 'react';
import { TextInput } from 'react-native';
import { fireEvent, screen } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { renderNavigator } from './helpers';

async function completeOnboardingUntilCoach() {
  await fireEvent.changeText(screen.getByTestId('age-year-input'), '2000');
  await fireEvent.changeText(screen.getByTestId('age-month-input'), '6');
  await fireEvent.press(screen.getByTestId('age-continue'));
  await fireEvent.press(screen.getByTestId('consent-checkbox'));
  await fireEvent.press(screen.getByTestId('consent-accept'));
}

describe('Onboarding hero + auto-advance (DD-POLISH ux)', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('opens with the promise, three benefit tiles and the age form (neutral, empty)', async () => {
    await renderNavigator();
    expect(screen.getByText(/Your AI football coach\./)).toBeTruthy();
    expect(screen.getByText(/Train anywhere\./)).toBeTruthy();
    expect(screen.getByText(/Get rated like a pro\./)).toBeTruthy();
    for (const i of [0, 1, 2]) expect(screen.getByTestId(`benefit-${i}`)).toBeTruthy();
    expect(screen.getByTestId('age-year-input').props.value).toBe('');
    expect(screen.getByTestId('age-month-input').props.value).toBe('');
  });

  it('moves focus to the month once four year digits are typed (and not before)', async () => {
    const focus = jest.spyOn(TextInput.prototype as unknown as { focus: () => void }, 'focus').mockImplementation(() => undefined);
    await renderNavigator();
    await fireEvent.changeText(screen.getByTestId('age-year-input'), '200');
    expect(focus).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByTestId('age-year-input'), '2004');
    expect(focus).toHaveBeenCalledTimes(1);
    focus.mockRestore();
  });

  it('keeps only digits, accepts a 1 or 2 digit month, and Enter on the month continues', async () => {
    await renderNavigator();
    await fireEvent.changeText(screen.getByTestId('age-year-input'), '20x04');
    expect(screen.getByTestId('age-year-input').props.value).toBe('2004');
    await fireEvent.changeText(screen.getByTestId('age-month-input'), '6');
    expect(screen.getByTestId('age-continue').props.accessibilityState.disabled).toBe(false);
    await fireEvent.changeText(screen.getByTestId('age-month-input'), '06');
    expect(screen.getByTestId('age-month-input').props.value).toBe('06');
    await fireEvent(screen.getByTestId('age-month-input'), 'submitEditing');
    expect(screen.getByTestId('consent-accept')).toBeTruthy();
  });

  it('Enter on the month does nothing while the date is incomplete', async () => {
    await renderNavigator();
    await fireEvent.changeText(screen.getByTestId('age-year-input'), '2004');
    await fireEvent(screen.getByTestId('age-month-input'), 'submitEditing');
    expect(screen.queryByTestId('consent-accept')).toBeNull();
  });

  it('persona cards show a sample coach line and stay selectable', async () => {
    await renderNavigator();
    await completeOnboardingUntilCoach();
    expect(screen.getByText(/Settle it, then go again/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('persona-option-drill_sergeant'));
    expect(screen.getByTestId('persona-option-drill_sergeant').props.accessibilityState).toEqual({ selected: true });
  });
});

describe('App shell tabs', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('shows Train / My card / Squad / Gear after onboarding and switches routes', async () => {
    await renderNavigator();
    await completeOnboardingUntilCoach();
    await fireEvent.press(screen.getByTestId('onboarding-finish'));
    for (const id of ['train', 'card', 'squad', 'gear']) expect(screen.getByTestId(`tab-${id}`)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('tab-gear'));
    expect(screen.getByTestId('screen-frames')).toBeTruthy();
    expect(screen.queryByTestId('nav-back')).toBeNull();
    await fireEvent.press(screen.getByTestId('tab-train'));
    expect(screen.getByTestId('screen-combine')).toBeTruthy();
  });

  it('hides the tabs during onboarding', async () => {
    await renderNavigator();
    expect(screen.queryByTestId('tab-train')).toBeNull();
  });
});
