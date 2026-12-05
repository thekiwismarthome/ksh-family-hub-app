import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar, Body, Button, Card, Chip, Field, PersonRow, Screen, Title, sheetColumn } from '@/components/ui';
import { useApp } from '@/data/app-context';
import { COLOURS, PeopleError, type Person, type Role } from '@/core/people';
import { useTheme } from '@/theme/theme';
import { choosePhoto } from '@/data/photo-picker';
import { Text } from '@/components/text';

const ROLE_LABEL: Record<Role, string> = { adult: 'Adult', child: 'Child', guest: 'Guest' };
const QUICK_EMOJI = ['🙂', '😎', '🦊', '🦄', '🦖', '🐼', '🐯', '🐸', '🦁', '🐙', '🚀', '⚽', '🎨', '🎸', '🌈', '⭐'];

type Draft = { id: string | null; name: string; preferredName: string; emoji: string; color: string; role: Role; pin: string; hadPin: boolean; removePin: boolean; photo: string | null; userId: string | null };
const blank = (count: number): Draft => ({ id: null, name: '', preferredName: '', emoji: '🙂', color: COLOURS[count % COLOURS.length], role: count === 0 ? 'adult' : 'child', pin: '', hadPin: false, removePin: false, photo: null, userId: null });
const fromPerson = (p: Person): Draft => ({ id: p.id, name: p.name, preferredName: p.preferredName, emoji: p.emoji, color: p.color, role: p.role, pin: '', hadPin: p.hasPin, removePin: false, photo: p.photo, userId: p.userId ?? null });

export default function People() {
  const t = useTheme();
  const router = useRouter();
  const { people, repo, refreshPeople, picture, sync } = useApp();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const insets = useSafeAreaInsets();

  const close = () => { setDraft(null); setError(null); };
  const save = async () => {
    if (!draft) return;
    try {
      if (draft.pin && !/^\d{4}$/.test(draft.pin)) { setError('A PIN is four digits'); return; }
      const base = { name: draft.name, preferredName: draft.preferredName, emoji: draft.emoji, color: draft.color, role: draft.role, photo: draft.photo };
      if (draft.id) await repo.update(draft.id, { ...base, ...(draft.pin ? { pin: draft.pin } : draft.removePin ? { pin: null } : {}) });
      else await repo.add({ ...base, pin: draft.pin || null });
      await refreshPeople();
      close();
    } catch (e) {
      setError(e instanceof PeopleError ? e.message : 'Something went wrong');
    }
  };
  const remove = () => {
    if (!draft?.id) return;
    const id = draft.id;
    Alert.alert('Remove this person?', 'Their chores and history go with them.', [
      { text: 'Keep', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: async () => {
        try { await repo.remove(id); await refreshPeople(); close(); }
        catch (e) { setError(e instanceof PeopleError ? e.message : 'Something went wrong'); }
      } },
    ]);
  };
  const set = (patch: Partial<Draft>) => setDraft(d => (d ? { ...d, ...patch } : d));
  const own = async (from: 'library' | 'camera') => {
    setError(null);
    try {
      const photo = await choosePhoto(from);
      if (photo) set({ photo });
    } catch (e) { setError(e instanceof Error ? e.message : 'That picture could not be used'); }
  };
  const useHaPicture = () => { set({ photo: 'ha' }); void sync.refreshPictures(); };

  return (
    <Screen title="People & guests" back={() => router.back()}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
        <Body muted>Add everyone who uses the hub. A preferred name is what the hub shows; children and guests do not need a login.</Body>
        <Card style={{ paddingVertical: 8 }}>
          {people.length === 0 ? <Body muted style={{ paddingVertical: 12 }}>Nobody yet.</Body> : null}
          {people.map(p => <PersonRow key={p.id} person={p} onPress={() => setDraft(fromPerson(p))}
            right={<Text style={{ color: t.muted, fontSize: 20 }}>›</Text>} />)}
        </Card>
        <Button label="Add a person" onPress={() => setDraft(blank(people.length))} />
      </ScrollView>

      <Modal visible={!!draft} animationType="slide" transparent onRequestClose={close}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <Pressable style={{ flex: 1 }} onPress={close} accessibilityLabel="Close" />
          {draft ? (
            <View style={[sheetColumn, { backgroundColor: t.sheet, borderTopLeftRadius: 28, borderTopRightRadius: 28, maxHeight: '90%', paddingBottom: insets.bottom + 8 }]}>
              <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, gap: 16 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <Avatar person={draft} size={56} />
                  <Title>{draft.id ? 'Edit person' : 'Add a person'}</Title>
                </View>
                <Field label="Name" value={draft.name} onChangeText={name => set({ name })} placeholder="Full name" autoCapitalize="words" maxLength={40} />
                <Field label="Preferred name (shown in the hub)" value={draft.preferredName} onChangeText={preferredName => set({ preferredName })} placeholder="Optional, e.g. Alex" autoCapitalize="words" maxLength={40} />
                <View style={{ gap: 8 }}>
                  <Text style={{ color: t.muted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4 }}>Picture</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    <Chip label="Emoji" on={!draft.photo} onPress={() => set({ photo: null })} />
                    {draft.userId ? <Chip label="HA picture" on={draft.photo === 'ha'} onPress={useHaPicture} /> : null}
                    <Chip label="Choose a photo" on={!!draft.photo?.startsWith('data:')} onPress={() => void own('library')} />
                    <Chip label="Take a photo" onPress={() => void own('camera')} />
                  </View>
                  {draft.photo === 'ha' && !picture(draft) ? <Body muted style={{ fontSize: 13 }}>No Home Assistant picture has arrived for this person. It needs a connection to Home Assistant, and a picture on that person there (Settings → People).</Body> : null}
                  {!draft.userId ? <Body muted style={{ fontSize: 13 }}>A Home Assistant picture is offered for people linked to a Home Assistant login. Link the login in the Home Assistant hub, then sync.</Body> : null}
                </View>
                {!draft.photo ? <View style={{ gap: 8 }}>
                  <Text style={{ color: t.muted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4 }}>Emoji</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {QUICK_EMOJI.map(e => (
                      <Pressable key={e} accessibilityRole="button" accessibilityLabel={`Choose ${e}`} onPress={() => set({ emoji: e })}
                        style={{ width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surface, borderWidth: 1, borderColor: draft.emoji === e ? t.accent : 'transparent' }}>
                        <Text style={{ fontSize: 22 }}>{e}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View> : null}
                <View style={{ gap: 8 }}>
                  <Text style={{ color: t.muted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4 }}>Colour</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                    {COLOURS.map(c => (
                      <Pressable key={c} accessibilityRole="button" accessibilityLabel={`Colour ${c}`} accessibilityState={{ selected: draft.color === c }} onPress={() => set({ color: c })}
                        style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c, borderWidth: 3, borderColor: draft.color === c ? t.text : 'transparent' }} />
                    ))}
                  </View>
                </View>
                <View style={{ gap: 8 }}>
                  <Text style={{ color: t.muted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4 }}>Role</Text>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {(['adult', 'child', 'guest'] as Role[]).map(r => <Chip key={r} label={ROLE_LABEL[r]} on={draft.role === r} onPress={() => set({ role: r })} />)}
                  </View>
                </View>
                <Field label={draft.hadPin && !draft.removePin ? 'New PIN (leave empty to keep the current one)' : 'PIN (optional, four digits)'}
                  value={draft.pin} onChangeText={pin => set({ pin: pin.replace(/\D/g, '').slice(0, 4), removePin: false })}
                  keyboardType="number-pad" secureTextEntry maxLength={4} placeholder="••••" />
                {draft.hadPin ? <Chip label={draft.removePin ? 'The PIN will be removed' : 'Remove the PIN'} on={draft.removePin} onPress={() => set({ removePin: !draft.removePin, pin: '' })} /> : null}
                {error ? <Text accessibilityLiveRegion="polite" style={{ color: '#e5484d', fontWeight: '700' }}>{error}</Text> : null}
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Button kind="quiet" label="Cancel" onPress={close} style={{ flex: 1 }} />
                  <Button label="Save" onPress={save} style={{ flex: 1 }} />
                </View>
                {draft.id ? <Button kind="danger" label="Remove this person" onPress={remove} /> : null}
              </ScrollView>
            </View>
          ) : null}
        </KeyboardAvoidingView>
      </Modal>
    </Screen>
  );
}
