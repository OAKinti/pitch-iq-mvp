import React from 'react';
import { act, render } from '@testing-library/react-native';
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

describe('MediapipePoseView (web) session wiring', () => {
  // RNTL v14 has no createNodeMock, so hand the component a fake <video> through its ref callback.
  const fakeVideo = { srcObject: null, videoWidth: 640, videoHeight: 480, readyState: 4 };
  let spy: jest.SpyInstance;
  beforeEach(() => {
    const realCreate = React.createElement;
    spy = jest.spyOn(React, 'createElement').mockImplementation(((type: any, props: any, ...children: any[]) => {
      if (type === 'video') {
        props.ref(fakeVideo);
        return realCreate('View', { testID: props['data-testid'] });
      }
      return realCreate(type, props, ...children);
    }) as typeof React.createElement);
  });
  afterEach(() => spy.mockRestore());

  it('starts one session on the video, forwards results/errors/status, and stops it on unmount', async () => {
    const p = provider();
    const onStatus = jest.fn();
    const view = await render(<MediapipePoseView provider={p} active facing="back" onStatus={onStatus} />);
    expect(mockOpts).not.toBeNull();
    expect(mockOpts.video).toBe(fakeVideo);
    expect(mockOpts.facing).toBe('back');

    const raw = { landmarks: [], timestampMs: 1, imageWidth: 640, imageHeight: 480 };
    mockOpts.onResult(raw);
    expect(p.ingest).toHaveBeenCalledWith(raw);
    mockOpts.onError('permission_denied');
    expect(p.reportNativeError).toHaveBeenCalledWith('permission_denied');

    expect(view.getByTestId('web-live-loading')).toBeTruthy();
    await act(async () => mockOpts.onStatus('ready'));
    expect(view.queryByTestId('web-live-loading')).toBeNull();
    expect(onStatus).toHaveBeenCalledWith('ready');

    expect(mockStop).not.toHaveBeenCalled();
    await view.unmount();
    expect(mockStop).toHaveBeenCalledTimes(1);
  });
});
