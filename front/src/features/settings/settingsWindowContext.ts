import { createContext, useContext } from 'react';

export type SettingsSection = 'account' | 'security' | 'theme' | 'alerts' | 'posture' | 'data' | 'keyboard';
export const SettingsWindowContext = createContext<(section?: SettingsSection) => void>(() => {});

/** Opens 환경설정 over the current page (SettingsWindow.tsx). */
export const useOpenSettings = () => useContext(SettingsWindowContext);
