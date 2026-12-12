/**
 * @license
 * SPDX-License-Identifier: MIT
 *
 * Consume one-shot history "Generate again" navigation state.
 */

import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  readHistoryReplayState,
  type HistoryReplayState,
  HISTORY_REPLAY_STATE_KEY,
} from '../utils/historyReplay';

/**
 * Reads `bloomHistoryReplay` from router state once, invokes `apply`, then
 * clears the state so a refresh does not re-apply.
 */
export function useHistoryReplay(
  apply: (payload: HistoryReplayState[typeof HISTORY_REPLAY_STATE_KEY]) => void,
): void {
  const location = useLocation();
  const navigate = useNavigate();
  const appliedRef = useRef(false);

  useEffect(() => {
    if (appliedRef.current) return;
    const payload = readHistoryReplayState(location.state);
    if (!payload) return;
    appliedRef.current = true;
    // Gallery URLs belong to a page of cards and may already be revoked after navigation.
    const local =
      payload.sourceBlob && payload.sourceUrl ? URL.createObjectURL(payload.sourceBlob) : undefined;
    if (local) {
      try {
        apply({ ...payload, sourceUrl: local });
      } finally {
        setTimeout(() => URL.revokeObjectURL(local), 1000);
      }
    } else apply(payload);
    navigate(location.pathname + location.search, { replace: true, state: null });
  }, [apply, location.pathname, location.search, location.state, navigate]);
}

/** Turn a source object/data URL into a File for re-upload fields. */
export async function fileFromSourceUrl(
  sourceUrl: string,
  fileName = 'replay-source.png',
): Promise<File> {
  const res = await fetch(sourceUrl);
  const blob = await res.blob();
  const type = blob.type || 'image/png';
  return new File([blob], fileName, { type });
}
