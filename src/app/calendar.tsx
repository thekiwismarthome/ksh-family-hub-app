import { useRouter } from 'expo-router';
import { ComingSoon } from '@/components/coming-soon';

export default function Calendar() {
  const router = useRouter();
  return <ComingSoon title="Calendar" what="Family events with each person's colour, and chores alongside." back={() => router.back()} />;
}
