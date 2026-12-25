import { useEffect, useRef, useState } from 'react';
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
import type { CardCameraProps } from './cameraProps';
import { CameraFrame } from './CameraFrame';
import type { CameraState } from './cameraState';

// eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro bundles it as an asset.
const MODEL_FILE: number = require('../../../assets/models/cards.tflite');

const { inputSize, read } = CARD_MODEL;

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
          error: errorOf(error),
        }),
    );
    return () => {
      mounted = false;
    };
  }, []);
  return state;
}

/**
 * The phone's back camera. Each look runs on the camera's own thread: the camera hands over a
 * small upright RGB frame, the worklet scales its centred square to the model's input on the
 * CPU, the TensorFlow Lite model reads it, and only the cards come back to the app, so the
 * screen never waits on the model.
 */
export function CardCamera({ onRead }: CardCameraProps) {
  const { hasPermission, canRequestPermission, requestPermission } = useCameraPermission();
  // A refused request can leave `canRequestPermission` true, so the answer is kept here.
  const [answer, setAnswer] = useState<PermissionAnswer>();
  useEffect(() => {
    if (!canRequestPermission) return;
    let mounted = true;
    requestPermission().then(
      (granted) => mounted && !granted && setAnswer({ refused: true }),
      (error: unknown) => mounted && setAnswer({ refused: false, error: errorOf(error) }),
    );
    return () => {
      mounted = false;
    };
  }, [canRequestPermission, requestPermission]);
  const modelState = useCardModel();
  const see = useCardVotes(onRead);
  const [lookState, setLookState] = useState<CameraState>({ kind: 'reading' });
  // Any failure ends this camera session: looks still on their way are dropped, and closing and
  // opening the camera tries again.
  const failed = useRef(false);
  const look = (seen: readonly Card[], seconds: number) => {
    if (failed.current) return;
    see(seen);
    setLookState({ kind: 'reading', secondsPerLook: seconds });
  };
  const fail = (message: string) => {
    if (failed.current) return;
    failed.current = true;
    setLookState({ kind: 'failed', message });
  };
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
        const seen = read(new Float32Array(output!));
        scheduleOnRN(look, seen, (Date.now() - started) / 1000);
      } catch (error) {
        scheduleOnRN(fail, String(error));
      } finally {
        frame.dispose();
      }
    },
  });
  const permission: Permission = hasPermission
    ? 'granted'
    : answer?.error
      ? answer.error
      : canRequestPermission && !answer?.refused
        ? 'asking'
        : 'blocked';
  const state = cameraState(permission, modelState, lookState);
  return (
    <CameraFrame state={state}>
      {/* Unmounted on failure, which stops the camera and its frame reads. */}
      {hasPermission && state.kind !== 'failed' && (
        <Camera
          device="back"
          isActive
          outputs={[frames]}
          resizeMode="cover"
          // A TextureView: Android's overscroll stretch crashed drawing over the default SurfaceView.
          implementationMode="compatible"
          onError={(error) => fail(error.message)}
          style={StyleSheet.absoluteFill}
        />
      )}
    </CameraFrame>
  );
}

type PermissionAnswer = { refused: true; error?: never } | { refused: false; error: Error };
/** Where camera access stands: an Error when the request itself failed. */
type Permission = 'granted' | 'asking' | 'blocked' | Error;

/** Native rejections are often plain `{ code, message }` objects, not Errors. */
function errorOf(error: unknown): Error {
  if (error instanceof Error) return error;
  const message = (error as { message?: unknown } | null)?.message;
  return new Error(typeof message === 'string' ? message : String(error));
}

function cameraState(
  permission: Permission,
  model: ModelState,
  lookState: CameraState,
): CameraState {
  if (permission instanceof Error) return { kind: 'failed', message: permission.message };
  if (permission === 'asking') return { kind: 'starting' };
  if (permission === 'blocked') return { kind: 'blocked' };
  // The camera mounts only once access is granted, so its failure can win over loading.
  if (lookState.kind === 'failed') return lookState;
  if (model.state === 'error') return { kind: 'failed', message: model.error.message };
  if (model.state === 'loading') return { kind: 'loading' };
  return lookState;
}
