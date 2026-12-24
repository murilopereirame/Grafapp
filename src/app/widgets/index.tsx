import { router } from 'expo-router';
import { useState } from 'react';
import { Platform } from 'react-native';

import { ScreenHeader } from '@/components/header-actions';
import { NameSheet } from '@/components/name-sheet';
import { ANDROID_SLOTS, useViews } from '@/store/views';
import { Action, Form, Link, Section } from '@/ui/form';

const HOW_TO = Platform.OS === 'ios'
  ? 'Add the Grafapp widget to your Home Screen or Lock Screen. Then touch and hold it, choose Edit Widget, and pick one of these. This needs iOS 17 or later.'
  : `Add one of the ${ANDROID_SLOTS} Grafapp widgets to your home screen. “Grafapp 1” shows the first one here, “Grafapp 2” the second, and so on.`;

export default function WidgetsScreen() {
  const { widgets, createWidget } = useViews();
  const [naming, setNaming] = useState(false);
  return (
    <>
      <ScreenHeader title="Widgets" />
      <Form>
        <Section footer={`${HOW_TO} Your device decides how often widgets refresh in the background, usually every 15 to 60 minutes. Opening the app refreshes them right away.`}>
          {widgets.map((w, i) => (
            <Link key={w.id} label={Platform.OS === 'android' ? `${i + 1}. ${w.name}` : w.name}
              detail={Platform.OS === 'android' && i >= ANDROID_SLOTS ? 'No place left for this one' : `${w.cards.length} ${w.cards.length === 1 ? 'card' : 'cards'}`}
              onPress={() => router.push({ pathname: '/widgets/[id]', params: { id: w.id } })} />
          ))}
          <Action label="New widget" onPress={() => setNaming(true)} />
        </Section>
      </Form>
      {naming && <NameSheet title="New widget" action="Create" onClose={() => setNaming(false)} onSubmit={(name) => router.push({ pathname: '/widgets/[id]', params: { id: createWidget(name) } })} />}
    </>
  );
}
