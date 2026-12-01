import { CalendarScreen } from '@/screens/calendar';
import { WideCalendar } from '@/screens/calendar/wide';
import { useWide } from '@/theme/layout';

export default function Calendar() {
  return useWide() ? <WideCalendar /> : <CalendarScreen />;
}
