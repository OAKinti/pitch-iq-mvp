import { act, fireEvent, screen } from '@testing-library/react-native';
import { renderNavigator } from './helpers';

describe('OVR card empty state', () => {
  it('"Go to combine" opens the Combine drill even when the card is the only screen in the stack', async () => {
    // Reached via the "My card" tab, the stack is just ['OVRCard'], so goBack() would be a no-op.
    await renderNavigator({ initialRoute: 'OVRCard' });
    await act(async () => undefined);
    await fireEvent.press(screen.getByTestId('ovr-to-combine'));
    await act(async () => undefined);
    expect(screen.queryByTestId('ovr-to-combine')).toBeNull();
    expect(screen.getByTestId('drill-start')).toBeTruthy();
  });
});
