import { NativeTabs } from 'expo-router/native-tabs';
import { Platform } from 'react-native';

import { SECTIONS } from '@/components/sections';
import { useAlertRules } from '@/lib/queries';
import { symbols } from '@/ui/icon';
import { useTheme } from '@/ui/theme';

/** The system tab bar: Liquid Glass on iOS (a sidebar on iPad) and Material on Android. */
export default function TabsLayout() {
  const theme = useTheme();
  const firing = useAlertRules().data?.filter((r) => r.state === 'firing').length;
  return (
    <NativeTabs sidebarAdaptable minimizeBehavior="onScrollDown" tintColor={theme.accent} backBehavior="initialRoute"
      // The selected icon sits on Material's secondary container, which can be dark even in light mode.
      iconColor={Platform.OS === 'android' ? { default: theme.textMuted, selected: theme.onAccentSoft } : undefined}>
      {SECTIONS.map(({ name, title, icon }) => (
        <NativeTabs.Trigger key={name} name={name}>
          <NativeTabs.Trigger.Label>{title}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={symbols[icon].ios} md={symbols[icon].android} />
          {name === 'alerts' && !!firing && <NativeTabs.Trigger.Badge>{String(firing)}</NativeTabs.Trigger.Badge>}
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}
