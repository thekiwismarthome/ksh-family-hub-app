// "New Recipe", as in the hub: choose From URL or Manual. From URL reads the recipe from a web page.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/text';
import { Button, Field, Segmented, Sheet } from '@/components/ui';
import type { Recipe } from '@/core/recipes-logic';
import { fetchRecipe } from '@/data/web-import';
import { useTheme } from '@/theme/theme';
import { useRecipeActions } from './actions';

type How = 'url' | 'manual';

export function NewRecipe({ open, onClose, onManual, onSaved }: { open: boolean; onClose(): void; onManual(): void; onSaved(r: Recipe): void }) {
  const t = useTheme();
  const { add } = useRecipeActions();
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => { if (open) { setUrl(''); setProblem(null); setBusy(false); } }, [open]);
  if (!open) return null;

  const fetchIt = async () => {
    setProblem(null);
    setBusy(true);
    try {
      const saved = await add(await fetchRecipe(url));
      if (saved) { onSaved(saved); onClose(); }
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible onClose={onClose} title="New Recipe">
      <Segmented<How> value="url" onChange={v => { if (v === 'manual') { onClose(); onManual(); } }}
        options={[{ id: 'url', label: 'From URL', icon: 'link-variant' }, { id: 'manual', label: 'Manual', icon: 'pencil-outline' }]} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: 'rgba(80,130,220,0.16)', borderRadius: 14, padding: 14 }}>
        <MaterialCommunityIcons name="information-outline" size={20} color={t.accent} />
        <Text style={{ flex: 1, color: t.text, fontSize: 14 }}>Paste a recipe URL to automatically extract the recipe details. The app keeps its own copy, so you can cook from it with no signal.</Text>
      </View>
      <Field label="Web address" value={url} onChangeText={setUrl} placeholder="https://www.example.com/recipe/…" autoCapitalize="none" autoCorrect={false} keyboardType="url" autoFocus onSubmitEditing={fetchIt} />
      {problem ? <Text style={{ color: '#e5484d', fontWeight: '700' }}>{problem}</Text> : null}
      <Button label={busy ? 'Reading…' : 'Fetch'} onPress={fetchIt} disabled={busy || !url.trim()} />
    </Sheet>
  );
}
