import { FinanceScreen } from '@/screens/finance';
import { WideFinance } from '@/screens/finance/wide';
import { useWide } from '@/theme/layout';

export default function Finance() {
  return useWide() ? <WideFinance /> : <FinanceScreen />;
}
