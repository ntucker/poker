import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, render, screen } from '@testing-library/react-native';

import { CardCamera } from './CardCamera';

// Stand-ins for the native camera, model runtime and worklets, which Jest can't load.
const mockPermission = {
  hasPermission: false,
  canRequestPermission: true,
  requestPermission: jest.fn(() => Promise.resolve(false)),
};
const mockCamera: { onError?: (error: Error) => void } = {};
jest.mock('react-native-vision-camera', () => ({
  CommonResolutions: { VGA_4_3: { width: 480, height: 640 } },
  useCameraPermission: () => mockPermission,
  useFrameOutput: () => ({}),
  Camera: ({ onError }: { onError: (error: Error) => void }) => {
    const { View } = jest.requireActual<typeof import('react-native')>('react-native');
    mockCamera.onError = onError;
    return <View testID="camera" />;
  },
}));
// The model never finishes loading, so a camera error arrives while it loads.
jest.mock('expo-asset', () => ({ Asset: { loadAsync: () => new Promise(() => {}) } }));
jest.mock('react-native-fast-tflite', () => ({ loadTensorflowModel: jest.fn() }));
jest.mock('react-native-reanimated', () => ({ useSharedValue: (value: number) => ({ value }) }));
jest.mock('react-native-worklets', () => ({ scheduleOnRN: jest.fn() }));
jest.mock('../../../assets/models/cards.tflite', () => 1);

beforeEach(() => {
  mockCamera.onError = undefined;
});

describe('CardCamera on Android', () => {
  it('says camera access is off when the request is refused', async () => {
    Object.assign(mockPermission, { hasPermission: false, canRequestPermission: true });
    await render(<CardCamera onRead={jest.fn()} hint="Hold a card close" />);
    expect(await screen.findByText('Camera access is off: allow it to read cards')).toBeTruthy();
  });

  it('shows why when the permission request itself fails', async () => {
    Object.assign(mockPermission, { hasPermission: false, canRequestPermission: true });
    mockPermission.requestPermission.mockImplementationOnce(() =>
      Promise.reject(new Error('No activity')),
    );
    await render(<CardCamera onRead={jest.fn()} hint="Hold a card close" />);
    expect(await screen.findByText('The camera stopped: No activity')).toBeTruthy();
  });

  it('keeps the message of a request that fails with a plain object', async () => {
    Object.assign(mockPermission, { hasPermission: false, canRequestPermission: true });
    mockPermission.requestPermission.mockImplementationOnce(() =>
      Promise.reject({ code: 'E_ACTIVITY', message: 'No activity' }),
    );
    await render(<CardCamera onRead={jest.fn()} hint="Hold a card close" />);
    expect(await screen.findByText('The camera stopped: No activity')).toBeTruthy();
  });

  it('runs the camera when access arrives although the request failed', async () => {
    Object.assign(mockPermission, { hasPermission: false, canRequestPermission: true });
    mockPermission.requestPermission.mockImplementationOnce(() =>
      Promise.reject(new Error('No activity')),
    );
    const view = await render(<CardCamera onRead={jest.fn()} hint="Hold a card close" />);
    await screen.findByText('The camera stopped: No activity');
    Object.assign(mockPermission, { hasPermission: true, canRequestPermission: false });
    await view.rerender(<CardCamera onRead={jest.fn()} hint="Hold a card close" />);
    expect(screen.getByTestId('camera')).toBeTruthy();
  });

  it('stops the camera when it fails while the model still loads', async () => {
    Object.assign(mockPermission, { hasPermission: true, canRequestPermission: false });
    await render(<CardCamera onRead={jest.fn()} hint="Hold a card close" />);
    expect(screen.getByTestId('camera')).toBeTruthy();
    await act(async () => mockCamera.onError!(new Error('Camera is in use')));
    expect(screen.getByText('The camera stopped: Camera is in use')).toBeTruthy();
    expect(screen.queryByTestId('camera')).toBeNull();
  });
});
