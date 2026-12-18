import { useEffect, useState, type ComponentType } from 'react';
import { StyleSheet } from 'react-native';
import { useTensorflowModel } from 'react-native-fast-tflite';
import { useSharedValue } from 'react-native-reanimated';
import { Camera, useCameraPermission, useFrameOutput } from 'react-native-vision-camera';
import { useResizer } from 'react-native-vision-camera-resizer';
import { scheduleOnRN } from 'react-native-worklets';

import { CARD_MODEL } from '../model';
import type { CardSighting } from '../reader';
import { useCardVotes } from '../useCardVotes';
import { sightingsOfYolo } from '../yolo';
import type { CardCameraProps } from './cameraProps';
import { CameraFrame } from './CameraFrame';
import { LOOK_EVERY_MS, type CameraState } from './cameraState';

// eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro bundles it as an asset.
const MODEL_FILE: number = require('../../../assets/models/cards.tflite');

const { classes, inputSize, minScore } = CARD_MODEL;

/**
 * The phone's back camera. Each look runs on the camera's own thread: the frame is scaled to
 * the model's square on the GPU, the TensorFlow Lite model reads it, and only the sightings
 * come back to the app, so the screen never waits on the model.
 */
function NativeCardCamera({ onRead }: CardCameraProps) {
  const { hasPermission, canRequestPermission, requestPermission } = useCameraPermission();
  useEffect(() => {
    if (canRequestPermission) void requestPermission();
  }, [canRequestPermission, requestPermission]);
  const model = useTensorflowModel(MODEL_FILE, []);
  const resizer = useResizer({
    width: inputSize,
    height: inputSize,
    channelOrder: 'rgb',
    dataType: 'float32',
    scaleMode: 'cover',
    pixelLayout: 'interleaved',
  });
  const see = useCardVotes(onRead);
  const [lookState, setLookState] = useState<CameraState>({ kind: 'reading' });
  const look = (sightings: readonly CardSighting[], seconds: number) => {
    see(sightings);
    setLookState({ kind: 'reading', secondsPerLook: seconds });
  };
  const fail = (message: string) => setLookState({ kind: 'failed', message });
  const lastLook = useSharedValue(0);
  const tflite = model.model;
  const scale = resizer.resizer;
  const frames = useFrameOutput({
    pixelFormat: 'native',
    // The model reads cards upright.
    enablePhysicalBufferRotation: true,
    onFrame(frame) {
      'worklet';
      const started = Date.now();
      if (!tflite || !scale || started - lastLook.value < LOOK_EVERY_MS) {
        frame.dispose();
        return;
      }
      lastLook.value = started;
      const resized = scale.resize(frame);
      try {
        const [output] = tflite.runSync([resized.getPixelBuffer()]);
        const sightings = sightingsOfYolo(new Float32Array(output!), classes, minScore);
        scheduleOnRN(look, sightings, (Date.now() - started) / 1000);
      } catch (error) {
        scheduleOnRN(fail, String(error));
      } finally {
        resized.dispose();
        frame.dispose();
      }
    },
  });
  const state = cameraState(hasPermission, canRequestPermission, model, resizer, lookState);
  return (
    <CameraFrame state={state}>
      {hasPermission && (
        <Camera
          device="back"
          isActive
          outputs={[frames]}
          resizeMode="cover"
          style={StyleSheet.absoluteFill}
        />
      )}
    </CameraFrame>
  );
}

export const CardCamera: ComponentType<CardCameraProps> | undefined = NativeCardCamera;

function cameraState(
  hasPermission: boolean,
  canRequestPermission: boolean,
  model: ReturnType<typeof useTensorflowModel>,
  resizer: ReturnType<typeof useResizer>,
  lookState: CameraState,
): CameraState {
  if (!hasPermission) return canRequestPermission ? { kind: 'starting' } : { kind: 'blocked' };
  if (model.state === 'error') return { kind: 'failed', message: model.error.message };
  if (resizer.state === 'error') return { kind: 'failed', message: resizer.error.message };
  if (model.state === 'loading' || resizer.state === 'loading') return { kind: 'loading' };
  return lookState;
}
