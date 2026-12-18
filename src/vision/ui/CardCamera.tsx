import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { Asset } from 'expo-asset';
import { loadTensorflowModel, type TfliteModel } from 'react-native-fast-tflite';
import { useSharedValue } from 'react-native-reanimated';
import {
  Camera,
  CommonResolutions,
  useCameraPermission,
  useFrameOutput,
} from 'react-native-vision-camera';
import { scheduleOnRN } from 'react-native-worklets';

import { CARD_MODEL, LOOK_EVERY_MS } from '../model';
import type { Card } from '../../hands/cards';
import { byteOrder, squareInput } from '../pixels';
import { useCardVotes } from '../useCardVotes';
import { cardsOfYolo } from '../yolo';
import type { CardCameraProps } from './cameraProps';
import { CameraFrame } from './CameraFrame';
import type { CameraState } from './cameraState';

// eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro bundles it as an asset.
const MODEL_FILE: number = require('../../../assets/models/cards.tflite');

const { classes, inputSize, minScore } = CARD_MODEL;

/** The model, loaded once and kept so the camera opens quickly the second time. */
let model: Promise<TfliteModel> | undefined;

function loadModel(): Promise<TfliteModel> {
  model ??= (async () => {
    // A release build keeps the file as a raw resource; the loader needs a real file path.
    const [file] = await Asset.loadAsync(MODEL_FILE);
    if (!file?.localUri) throw new Error('The card model file is missing');
    return loadTensorflowModel({ url: file.localUri }, []);
  })().catch((error: unknown) => {
    model = undefined;
    throw error;
  });
  return model;
}

type ModelState =
  | { readonly state: 'loading' }
  | { readonly state: 'loaded'; readonly model: TfliteModel }
  | { readonly state: 'error'; readonly error: Error };

function useCardModel(): ModelState {
  const [state, setState] = useState<ModelState>({ state: 'loading' });
  useEffect(() => {
    let mounted = true;
    loadModel().then(
      (loaded) => mounted && setState({ state: 'loaded', model: loaded }),
      (error: unknown) =>
        mounted &&
        setState({
          state: 'error',
          error: error instanceof Error ? error : new Error(String(error)),
        }),
    );
    return () => {
      mounted = false;
    };
  }, []);
  return state;
}

/**
 * The phone's back camera. Each look runs on the camera's own thread: the camera hands over an
 * upright RGB frame, its centred square is scaled to the model's input, the TensorFlow Lite
 * model reads it, and only the cards come back to the app, so the screen never waits on the
 * model. The camera hands over small CPU frames (VGA, so the square needs little scaling), and the
 * worklet scales them itself.
 */
export function CardCamera({ onRead }: CardCameraProps) {
  const { hasPermission, canRequestPermission, requestPermission } = useCameraPermission();
  useEffect(() => {
    if (canRequestPermission) void requestPermission();
  }, [canRequestPermission, requestPermission]);
  const modelState = useCardModel();
  const see = useCardVotes(onRead);
  const [lookState, setLookState] = useState<CameraState>({ kind: 'reading' });
  const look = (seen: readonly Card[], seconds: number) => {
    see(seen);
    setLookState({ kind: 'reading', secondsPerLook: seconds });
  };
  const fail = (message: string) => setLookState({ kind: 'failed', message });
  const lastLook = useSharedValue(0);
  const tflite = modelState.state === 'loaded' ? modelState.model : undefined;
  const frames = useFrameOutput({
    // The model reads cards upright, and the camera can only turn CPU frames, not GPU ones.
    pixelFormat: 'rgb',
    // The camera converts every frame to RGB, so keep them small: the 480 px square is near 416.
    targetResolution: CommonResolutions.VGA_4_3,
    enablePhysicalBufferRotation: true,
    onFrame(frame) {
      'worklet';
      const started = Date.now();
      if (!tflite || started - lastLook.value < LOOK_EVERY_MS) {
        frame.dispose();
        return;
      }
      lastLook.value = started;
      try {
        const order = byteOrder(frame.pixelFormat);
        if (!order) throw new Error(`The camera sent ${frame.pixelFormat} frames, not RGB`);
        const input = squareInput(
          {
            bytes: new Uint8Array(frame.getPixelBuffer()),
            width: frame.width,
            height: frame.height,
            bytesPerRow: frame.bytesPerRow,
            order,
          },
          inputSize,
        );
        const [output] = tflite.runSync([input.buffer]);
        const seen = cardsOfYolo(new Float32Array(output!), classes, minScore);
        scheduleOnRN(look, seen, (Date.now() - started) / 1000);
      } catch (error) {
        scheduleOnRN(fail, String(error));
      } finally {
        frame.dispose();
      }
    },
  });
  const state = cameraState(hasPermission, canRequestPermission, modelState, lookState);
  return (
    <CameraFrame state={state}>
      {hasPermission && (
        <Camera
          device="back"
          isActive
          outputs={[frames]}
          resizeMode="cover"
          // A TextureView: Android's overscroll stretch crashed drawing over the default SurfaceView.
          implementationMode="compatible"
          style={StyleSheet.absoluteFill}
        />
      )}
    </CameraFrame>
  );
}

function cameraState(
  hasPermission: boolean,
  canRequestPermission: boolean,
  model: ModelState,
  lookState: CameraState,
): CameraState {
  if (!hasPermission) return canRequestPermission ? { kind: 'starting' } : { kind: 'blocked' };
  if (model.state === 'error') return { kind: 'failed', message: model.error.message };
  if (model.state === 'loading') return { kind: 'loading' };
  return lookState;
}
