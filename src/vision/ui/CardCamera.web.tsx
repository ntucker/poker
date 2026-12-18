import { useRef, type ComponentType } from 'react';

import { useCardVotes } from '../useCardVotes';
import { useCardCamera } from '../web/useCardCamera';
import type { CardCameraProps } from './cameraProps';
import { CameraFrame } from './CameraFrame';

/** The browser's camera; the model reads its frames in a Web Worker, so the page stays smooth. */
function WebCardCamera({ onRead }: CardCameraProps) {
  const video = useRef<HTMLVideoElement>(null);
  const state = useCardCamera(video, useCardVotes(onRead));
  return (
    <CameraFrame state={state}>
      <video ref={video} muted playsInline style={VIDEO} />
    </CameraFrame>
  );
}

export const CardCamera: ComponentType<CardCameraProps> | undefined = WebCardCamera;

const VIDEO = { width: '100%', height: '100%', objectFit: 'cover' } as const;
