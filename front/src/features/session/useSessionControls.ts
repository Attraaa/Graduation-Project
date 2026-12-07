import { useCallback, useEffect, useRef, useState } from 'react';
import { createSessionClock } from './sessionClock';
import { readPreference, writePreference } from '../../utils/localPreferences';

export function useSessionControls(modeId?: string) {
  const [isRunning, setIsRunning] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [deviceId, selectDevice] = useState(() => modeId ? readPreference(`moti.camera-device.${modeId}`) ?? '' : '');
  const [deviceError, setDeviceError] = useState('');
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [run, setRun] = useState(0);
  const [failed, setFailed] = useState(false);
  const current = useRef({ running: false, paused: false, run: 0 });
  const clock = useRef(createSessionClock());
  const setDeviceId = useCallback((id: string) => {
    if (modeId && !writePreference(`moti.camera-device.${modeId}`, id)) {
      setDeviceError('사용할 카메라를 저장하지 못했어요. 이 앱의 저장 공간을 확인해 주세요.');
      return;
    }
    setDeviceError('');
    selectDevice(id);
  }, [modeId]);

  useEffect(() => {
    let active = true;
    const media = navigator.mediaDevices;
    if (!media) return;
    const refresh = () => void media.enumerateDevices()
      .then(list => { if (active) setDevices(list.filter(device => device.kind === 'videoinput')); })
      .catch(() => { /* Starting the camera presents the actionable permission/device error. */ });
    refresh();
    media.addEventListener('devicechange', refresh);
    return () => { active = false; media.removeEventListener('devicechange', refresh); };
  }, [isRunning]);

  useEffect(() => {
    if (!isRunning || isPaused) return;
    const timer = window.setInterval(() => setElapsedSeconds(clock.current.seconds()), 1000);
    return () => window.clearInterval(timer);
  }, [isRunning, isPaused, run]);

  const start = useCallback(() => {
    if (current.current.running) return;
    current.current = { running: true, paused: false, run: current.current.run + 1 };
    setFailed(false);
    clock.current.start();
    setElapsedSeconds(0);
    setRun(value => value + 1);
    setIsRunning(true);
    setIsPaused(false);
  }, []);
  const stop = useCallback(() => {
    current.current.running = false;
    current.current.paused = false;
    clock.current.pause();
    const duration = clock.current.seconds();
    // The caller gets the run's length (the completion popup); the screen goes back to 00:00 (2026-12-07).
    setElapsedSeconds(0);
    setIsRunning(false);
    setIsPaused(false);
    return duration;
  }, []);
  const pause = useCallback(() => {
    if (!current.current.running || current.current.paused) return;
    current.current.paused = true; clock.current.pause(); setElapsedSeconds(clock.current.seconds()); setIsPaused(true);
  }, []);
  const resume = useCallback(() => {
    if (!current.current.running || !current.current.paused) return;
    current.current.paused = false; clock.current.resume(); setIsPaused(false);
  }, []);
  const fail = useCallback(() => { if (current.current.running) { stop(); setFailed(true); } }, [stop]);
  const getState = useCallback(() => ({ ...current.current }), []);

  return { isRunning, isPaused, elapsedSeconds, run, failed, deviceId, devices, deviceError, setDeviceId, start, stop, pause, resume, fail, getState };
}
