import { ThemeMode } from './DemoState';

export interface Palette {
    bg: string;
    bgElevated: string;
    bgSunken: string;
    cardBg: string;
    border: string;
    borderStrong: string;
    text: string;
    textMuted: string;
    textFaint: string;
    headerBg: string;
    headerText: string;
    headerTextMuted: string;
    navBorder: string;
    accent: string;
    accentText: string;
    danger: string;
    dangerBg: string;
    dangerText: string;
    success: string;
    successBg: string;
    successText: string;
    info: string;
    infoBg: string;
    infoText: string;
    phoneBody: string;
    phoneScreen: string;
    phoneKey: string;
    phoneKeyBorder: string;
}

const LIGHT: Palette = {
    bg: '#f7f5f0',
    bgElevated: '#ffffff',
    bgSunken: '#f0ece0',
    cardBg: '#ffffff',
    border: '#e3ded2',
    borderStrong: '#c9c2b2',
    text: '#262626',
    textMuted: '#5a5a5a',
    textFaint: '#6b6b6b', // WCAG AA: >= 4.76:1 on every light surface (was #8a8a8a, 3.17-3.45:1)
    headerBg: '#16213e',
    headerText: '#ffffff',
    headerTextMuted: '#c7cbe0',
    navBorder: '#3a4374',
    accent: '#d98324',
    accentText: '#1a1206',
    danger: '#b23a2f',
    dangerBg: '#f6d9d4',
    dangerText: '#8a2a1f',
    success: '#2f6d4f',
    successBg: '#d9efe1',
    successText: '#1f5a3a',
    info: '#2a4a8a',
    infoBg: '#dfe6f3',
    infoText: '#1f3a73',
    phoneBody: '#16213e',
    phoneScreen: '#0f1630',
    phoneKey: '#1d2a52',
    phoneKeyBorder: '#3a4374',
};

const DARK: Palette = {
    bg: '#12141c',
    bgElevated: '#1b1e2a',
    bgSunken: '#0e1018',
    cardBg: '#1b1e2a',
    border: '#2c2f3e',
    borderStrong: '#3c4057',
    text: '#ecebf0',
    textMuted: '#a8acc0',
    textFaint: '#9599b0', // WCAG AA: >= 5.89:1 on dark surfaces (was #767a90, 3.92-4.34:1)
    headerBg: '#0c0e16',
    headerText: '#f5f4f8',
    headerTextMuted: '#9aa0c4',
    navBorder: '#2c2f3e',
    accent: '#e3972f',
    accentText: '#1a1206',
    danger: '#e05b4d',
    dangerBg: '#3a211e',
    dangerText: '#f2a89d',
    success: '#49a876',
    successBg: '#1b3327',
    successText: '#8fdcb3',
    info: '#5f88e0',
    infoBg: '#1d2a44',
    infoText: '#a9c0ef',
    phoneBody: '#0c0e16',
    phoneScreen: '#06070d',
    phoneKey: '#1a1f33',
    phoneKeyBorder: '#2c2f3e',
};

export function getPalette(theme: ThemeMode): Palette {
    return theme === 'dark' ? DARK : LIGHT;
}
