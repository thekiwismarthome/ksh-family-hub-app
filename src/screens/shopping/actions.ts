import { Alert } from 'react-native';
import * as S from '@/core/shopping-logic';
import { useApp } from '@/data/app-context';

/** Run a shopping rule against the saved lists, and say so plainly if it is not allowed. */
export function useShoppingActions() {
  const { shopping, shoppingData, catalog } = useApp();

  async function act<T>(fn: (data: S.ShoppingData, now: string) => T): Promise<T | null> {
    try {
      return await shopping.mutate(d => fn(d, new Date().toISOString()));
    } catch (e) {
      Alert.alert('That did not work', e instanceof S.ShoppingError ? e.message : 'Something went wrong. Please try again.');
      return null;
    }
  }

  const list = shoppingData.lists.find(l => l.active) ?? shoppingData.lists[0] ?? null;

  return {
    act, list, catalog, data: shoppingData,
    add: (raw: S.NewItem) => (list ? act((d, now) => S.addItem(d, catalog, list.id, raw, now)) : Promise.resolve(null)),
    check: (itemId: string, checked: boolean) => act((d, now) => S.checkItem(d, itemId, checked, now)),
    update: (itemId: string, patch: S.ItemPatch) => act((d, now) => S.updateItem(d, catalog, itemId, patch, now)),
    remove: (itemId: string) => act(d => S.deleteItem(d, itemId)),
    untickAll: () => (list ? act((d, now) => S.checkAll(d, list.id, false, now)) : Promise.resolve(null)),
    clearTicked: () => (list ? act(d => S.clearChecked(d, list.id)) : Promise.resolve(null)),
    selectList: (id: string) => act(d => S.setActiveList(d, id)),
    createList: (name: string, icon: string) => act((d, now) => { const l = S.createList(d, { name, icon }, now); S.setActiveList(d, l.id); return l; }),
    renameList: (id: string, name: string, icon: string) => act((d, now) => S.updateList(d, id, { name, icon }, now)),
    deleteList: (id: string) => act(d => S.deleteList(d, id)),
  };
}
