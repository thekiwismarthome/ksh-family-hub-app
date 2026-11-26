"use no memo";
// The widget library needs plain functions, so the React Compiler must leave this file alone.
// The home-screen widget: today's events and chores at a glance. Drawn with the widget library's own pieces (not React Native's).
import { FlexWidget, TextWidget } from 'react-native-android-widget';
import type { WidgetData } from '@/core/widget-summary';

const COLOURS = {
  light: { bg: '#F7F8FC' as const, text: '#0F1B3D' as const, muted: '#6B7390' as const, accent: '#2563EB' as const },
  dark: { bg: '#101215' as const, text: '#E6EBF6' as const, muted: '#8C9098' as const, accent: '#659FFF' as const },
};

function Today({ data, mode }: { data: WidgetData; mode: 'light' | 'dark' }) {
  const c = COLOURS[mode];
  return (
    <FlexWidget clickAction="OPEN_APP" style={{ height: 'match_parent', width: 'match_parent', backgroundColor: c.bg, borderRadius: 24, padding: 14, flexDirection: 'column' }}>
      <FlexWidget style={{ flexDirection: 'row', width: 'match_parent', alignItems: 'center', justifyContent: 'space-between' }}>
        <TextWidget text="Today" style={{ fontSize: 18, fontWeight: 'bold', color: c.text }} />
        <TextWidget text={data.heading} style={{ fontSize: 13, color: c.accent, fontWeight: 'bold' }} />
      </FlexWidget>
      <TextWidget text={data.summary} maxLines={1} truncate="END" style={{ fontSize: 12, color: c.muted, marginBottom: 6 }} />
      {data.rows.map((r, i) => (
        <FlexWidget key={i} style={{ flexDirection: 'row', width: 'match_parent', alignItems: 'center', paddingVertical: 2 }}>
          <TextWidget text={r.time || ' '} style={{ fontSize: 12, color: c.muted, width: 44 }} />
          <TextWidget text={`${r.done ? '✓' : r.emoji} ${r.title}`} maxLines={1} truncate="END"
            style={{ fontSize: 14, color: r.done ? c.muted : c.text, fontWeight: r.done ? 'normal' : '600' }} />
        </FlexWidget>
      ))}
      {data.more ? <TextWidget text={`+ ${data.more} more`} style={{ fontSize: 12, color: c.muted, marginTop: 2 }} /> : null}
    </FlexWidget>
  );
}

/** Light and dark looks; the home screen picks the one that matches the phone. */
export const todayWidget = (data: WidgetData) => ({ light: <Today data={data} mode="light" />, dark: <Today data={data} mode="dark" /> });
