import '@/global.css';

import { AppRoot } from '@/components/app-root';
import { DesktopFrame } from '@/components/desktop-frame';
import { RootStack } from '@/components/root-stack';

export const unstable_settings = { anchor: '(tabs)' };

export default function RootLayout() {
  return <AppRoot><DesktopFrame><RootStack /></DesktopFrame></AppRoot>;
}
