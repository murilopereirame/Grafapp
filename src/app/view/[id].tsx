import { useLocalSearchParams } from 'expo-router';

import { CardsScreen } from '@/components/cards-screen';

export default function ViewScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <CardsScreen key={id} id={id} />;
}
