import { AppRoot } from '@/components/app-root';
import { RootStack } from '@/components/root-stack';

export const unstable_settings = { anchor: '(tabs)' };

export default function RootLayout() {
  return <AppRoot><RootStack /></AppRoot>;
}
