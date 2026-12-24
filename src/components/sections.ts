import type { Href } from 'expo-router';

import type { IconName } from '@/ui/icon';

export const SECTIONS: { name: string; href: Href; title: string; icon: IconName }[] = [
  { name: '(home)', href: '/', title: 'Home', icon: 'home' },
  { name: 'dashboards', href: '/dashboards', title: 'Dashboards', icon: 'dashboards' },
  { name: 'views', href: '/views', title: 'Views', icon: 'views' },
  { name: 'alerts', href: '/alerts', title: 'Alerts', icon: 'alerts' },
  { name: 'settings', href: '/settings', title: 'Settings', icon: 'settings' },
];
