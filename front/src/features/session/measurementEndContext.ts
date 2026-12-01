import { createContext, useContext } from 'react';
import type { MonitoringMode } from './modes';

export const MeasurementEndContext = createContext<(mode: MonitoringMode) => void>(() => {});

/** Stops a running mode and shows the completion popup on the current page (MeasurementEnd.tsx). */
export const useEndMeasurement = () => useContext(MeasurementEndContext);
