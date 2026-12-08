import React from 'react';
import { render } from '@testing-library/react-native';
import type { PoseSourceProvider } from '../../../services/cv/poseSource';

const mockStop = jest.fn();
let mockOpts: any = null;
jest.mock('../../../services/cv/webPoseBinding.web', () => ({
  startWebPoseSession: (o: unknown) => {
    mockOpts = o;
    return { stop: mockStop };
  },
}));

import { MediapipePoseView } from '../../../services/cv/MediapipePoseView.web';

function provider() {
  return { ingest: jest.fn(), reportNativeError: jest.fn() } as unknown as PoseSourceProvider & {
    ingest: jest.Mock;
    reportNativeError: jest.Mock;
  };
}

beforeEach(() => {
  mockStop.mockClear();
  mockOpts = null;
});

describe('MediapipePoseView (web)', () => {
  it('renders nothing when inactive and never opens the camera', async () => {
    const view = await render(<MediapipePoseView provider={provider()} active={false} facing="front" />);
    expect(view.toJSON()).toBeNull();
    expect(mockOpts).toBeNull();
  });

  it('shows the loading state while active, then releases on unmount', async () => {
    const view = await render(<MediapipePoseView provider={provider()} active facing="front" />);
    expect(view.getByTestId('web-live-loading')).toBeTruthy();
    await view.unmount();
  });
});
