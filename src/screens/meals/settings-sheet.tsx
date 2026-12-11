// Meals settings: the choices that apply on this phone (the hub's recipe grid options).
import { Switch, View } from 'react-native';
import { Text } from '@/components/text';
import { Segmented, Sheet } from '@/components/ui';
import type { MealsPrefs } from '@/core/meals-look';
import { useTheme } from '@/theme/theme';

export function MealsSettings({ visible, prefs, onChange, onClose }: { visible: boolean; prefs: MealsPrefs; onChange(p: Partial<MealsPrefs>): void; onClose(): void }) {
  const t = useTheme();
  const heading = (label: string) => <Text style={{ color: t.muted, fontSize: 11.5, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase', marginTop: 6 }}>{label}</Text>;
  const card = { backgroundColor: t.surface, borderRadius: 16, borderWidth: 1, borderColor: t.border, padding: 14, gap: 12 } as const;
  return (
    <Sheet visible={visible} onClose={onClose} title="Settings">
      {heading('Recipe grid')}
      <View style={card}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ flex: 1, paddingRight: 12 }}>
            <Text style={{ color: t.text, fontSize: 16, fontWeight: '700' }}>Favourites section</Text>
            <Text style={{ color: t.muted, fontSize: 13 }}>Favourite recipes first, above the rest</Text>
          </View>
          <Switch value={prefs.favourites} onValueChange={favourites => onChange({ favourites })} accessibilityLabel="Favourites section" trackColor={{ true: t.accent, false: t.surface2 }} thumbColor="#fff" />
        </View>
        <View style={{ gap: 8 }}>
          <Text style={{ color: t.text, fontSize: 16, fontWeight: '700' }}>Recent recipes count</Text>
          <Text style={{ color: t.muted, fontSize: 13 }}>Recipes shown in the Recent filter</Text>
          <Segmented<'6' | '12' | '24'> value={String(prefs.recentCount) as '6' | '12' | '24'} onChange={v => onChange({ recentCount: Number(v) as MealsPrefs['recentCount'] })}
            options={[{ id: '6', label: '6' }, { id: '12', label: '12' }, { id: '24', label: '24' }]} />
        </View>
      </View>
      {heading('Screen')}
      <View style={card}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ flex: 1, paddingRight: 12 }}>
            <Text style={{ color: t.text, fontSize: 16, fontWeight: '700' }}>Keep screen awake</Text>
            <Text style={{ color: t.muted, fontSize: 13 }}>While you are on Meals, so you can cook with the phone propped up</Text>
          </View>
          <Switch value={prefs.keepAwake} onValueChange={keepAwake => onChange({ keepAwake })} accessibilityLabel="Keep screen awake" trackColor={{ true: t.accent, false: t.surface2 }} thumbColor="#fff" />
        </View>
      </View>
    </Sheet>
  );
}
