import { useRouter } from 'expo-router';
import { ComingSoon } from '@/components/coming-soon';

export default function Finance() {
  const router = useRouter();
  return <ComingSoon title="Finance" what="A Cash and a Bank account for each child, and pocket money rules." back={() => router.back()} />;
}
