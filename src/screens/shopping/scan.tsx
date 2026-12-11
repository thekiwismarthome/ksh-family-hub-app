// Scan a product's barcode to add it, as the hub does: known ones go straight on the list; new ones are looked up on
// Open Food Facts (only the barcode is sent) and shown to be checked, then remembered.
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { QrScanner } from '@/components/qr-scanner';
import { Body, Button, Chip, Field, Label, Sheet } from '@/components/ui';
import { cleanBarcode, lookUpBarcode, matchByName, type Scanned } from '@/core/barcode';
import { useApp } from '@/data/app-context';
import { useShoppingActions } from './actions';
import { Picture } from './parts';

async function openFoodFacts(barcode: string): Promise<unknown | null> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 8000);
  try {
    const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${barcode}.json?fields=product_name,categories_tags,image_front_url,image_url`,
      { signal: stop.signal, headers: { 'User-Agent': 'FamilyHubApp (Android)' } });
    return res.ok ? await res.json() : null;
  } catch { return null; } finally { clearTimeout(timer); }
}

type Check = { barcode: string; item: Scanned | null };

export function BarcodeAdd({ scanning, onClose, onNotice }: { scanning: boolean; onClose(): void; onNotice(text: string): void }) {
  const { sync } = useApp();
  const { data, catalog, add, act } = useShoppingActions();
  const [check, setCheck] = useState<Check | null>(null);

  const put = async (barcode: string, s: Scanned, price?: string) => {
    const done = await add({ name: s.name, productId: s.product_id, categoryId: s.category_id, imageUrl: s.image_url, barcode, ...(price?.trim() ? { price } : {}) });
    if (!done) return false;
    // remember what this barcode is, so next time it goes straight on
    await act(d => { (d.barcodes ??= {})[barcode] = { ...s, product_id: done.item.product_id }; });
    onNotice(`Added ${done.item.name}`);
    return true;
  };

  const scanned = async (text: string) => {
    const barcode = cleanBarcode(text);
    if (!barcode) return;
    onClose();
    onNotice('Looking up that barcode…');
    const result = await lookUpBarcode(data, barcode, { ha: (type, payload) => sync.ask(type, payload), off: openFoodFacts });
    if (result.found === 'known') { await put(barcode, result.item); return; }
    if (result.found === 'online') {
      const match = matchByName(data, catalog, result.item.name);
      if (match) { await put(barcode, { ...result.item, name: match.name, product_id: match.id, category_id: match.category_id }); return; }
    }
    onNotice('');
    setCheck({ barcode, item: result.found === 'online' ? result.item : null });
  };

  return (
    <>
      <QrScanner product visible={scanning} onCode={scanned} onClose={onClose} hint="Point the camera at the product’s barcode" />
      <NewProduct check={check} onClose={() => setCheck(null)} onAdd={async (s, price) => { if (check && await put(check.barcode, s, price)) setCheck(null); }} />
    </>
  );
}

function NewProduct({ check, onClose, onAdd }: { check: Check | null; onClose(): void; onAdd(item: Scanned, price: string): void }) {
  const { catalog } = useApp();
  const [name, setName] = useState('');
  const [aisle, setAisle] = useState('other');
  const [cost, setCost] = useState('');
  useEffect(() => { if (check) { setName(check.item?.name ?? ''); setAisle(check.item?.category_id ?? 'other'); setCost(''); } }, [check]);
  if (!check) return null;
  const save = () => onAdd({ name: name.trim(), category_id: aisle, unit: check.item?.unit ?? 'ea', price: null, image_url: check.item?.image_url ?? null, product_id: null }, cost);
  return (
    <Sheet visible onClose={onClose} title="New product">
      <Body muted>{check.item ? 'Found on Open Food Facts. Check it, then add it.' : 'This barcode isn’t known yet. Name it once and it is remembered.'}</Body>
      {check.item?.image_url ? <View style={{ alignItems: 'center' }}><Picture name={name} category={aisle} photo={check.item.image_url} size={110} /></View> : null}
      <Field label="Name" value={name} onChangeText={setName} maxLength={80} autoFocus={!check.item} placeholder="What is it?" />
      <Field label={`Price (optional${catalog.currency ? `, ${catalog.currency}` : ''})`} value={cost} onChangeText={setCost} keyboardType="decimal-pad" />
      <View style={{ gap: 8 }}>
        <Label>Aisle</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {catalog.categories.map(c => <Chip key={c.id} label={c.name} on={aisle === c.id} color={c.color} onPress={() => setAisle(c.id)} />)}
        </View>
      </View>
      <Body muted>Barcode {check.barcode}</Body>
      <Button label="Add to list" onPress={save} disabled={!name.trim()} />
    </Sheet>
  );
}
