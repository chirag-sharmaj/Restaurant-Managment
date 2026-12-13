import { useCallback, useEffect, useMemo, useState } from 'react';

export interface CartModifier {
  id: string;
  name: string;
  priceDelta: number;
}

export interface CartMenuItem {
  id: string;
  name: string;
  description?: string;
  price: number;
  imageUrl?: string;
  dietary: string;
  isAvailable: boolean;
  prepTimeMin: number;
  modifiers: CartModifier[];
}

export interface CartEntry {
  key: string;
  menuItemId: string;
  name: string;
  price: number;
  imageUrl?: string;
  quantity: number;
  modifierIds: string[];
  modifierNames: string[];
  unitTotal: number;
  notes: string;
}

export function useCartStore(scopeKey: string) {
  const storageKey = `rms_cart_${scopeKey}`;

  const [items, setItems] = useState<CartEntry[]>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? (JSON.parse(raw) as CartEntry[]) : [];
    } catch {
      return [];
    }
  });

  // Reload cart if scopeKey (restaurant or session) changes
  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      setItems(raw ? (JSON.parse(raw) as CartEntry[]) : []);
    } catch {
      setItems([]);
    }
  }, [storageKey]);

  // Persist cart on every change
  useEffect(() => {
    try {
      if (items.length === 0) localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey, JSON.stringify(items));
    } catch {
      // Ignore storage quota errors
    }
  }, [items, storageKey]);

  const addItem = useCallback((item: CartMenuItem, modifierIds: string[] = [], note = '') => {
    if (!item.isAvailable) return;
    const cleanNote = note.trim();
    const sortedModIds = [...modifierIds].sort();
    const mods = item.modifiers.filter((m) => sortedModIds.includes(m.id));
    const modDelta = mods.reduce((s, m) => s + m.priceDelta, 0);
    const key = `${item.id}:${sortedModIds.join(',')}:${cleanNote}`;

    setItems((prev) => {
      const idx = prev.findIndex((c) => c.key === key);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        return next;
      }
      return [
        ...prev,
        {
          key,
          menuItemId: item.id,
          name: item.name,
          price: item.price,
          imageUrl: item.imageUrl,
          quantity: 1,
          modifierIds: sortedModIds,
          modifierNames: mods.map((m) => m.name),
          unitTotal: item.price + modDelta,
          notes: cleanNote,
        },
      ];
    });
  }, []);

  const incrementItem = useCallback((item: CartMenuItem) => {
    if (!item.isAvailable) return;
    setItems((prev) => {
      // Increment the most recently added entry for this menu item if present
      let targetIdx = -1;
      for (let i = prev.length - 1; i >= 0; i--) {
        if (prev[i].menuItemId === item.id) {
          targetIdx = i;
          break;
        }
      }
      if (targetIdx >= 0) {
        const next = [...prev];
        next[targetIdx] = { ...next[targetIdx], quantity: next[targetIdx].quantity + 1 };
        return next;
      }
      const key = `${item.id}::`;
      return [
        ...prev,
        {
          key,
          menuItemId: item.id,
          name: item.name,
          price: item.price,
          imageUrl: item.imageUrl,
          quantity: 1,
          modifierIds: [],
          modifierNames: [],
          unitTotal: item.price,
          notes: '',
        },
      ];
    });
  }, []);

  const decrementItem = useCallback((menuItemId: string) => {
    setItems((prev) => {
      let targetIdx = -1;
      for (let i = prev.length - 1; i >= 0; i--) {
        if (prev[i].menuItemId === menuItemId) {
          targetIdx = i;
          break;
        }
      }
      if (targetIdx === -1) return prev;
      const nextQty = prev[targetIdx].quantity - 1;
      if (nextQty <= 0) {
        return prev.filter((_, idx) => idx !== targetIdx);
      }
      const next = [...prev];
      next[targetIdx] = { ...next[targetIdx], quantity: nextQty };
      return next;
    });
  }, []);

  const updateEntryQty = useCallback((key: string, delta: number) => {
    setItems((prev) =>
      prev
        .map((c) => (c.key === key ? { ...c, quantity: Math.max(0, c.quantity + delta) } : c))
        .filter((c) => c.quantity > 0),
    );
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const getItemQuantity = useCallback(
    (menuItemId: string) =>
      items.filter((c) => c.menuItemId === menuItemId).reduce((sum, c) => sum + c.quantity, 0),
    [items],
  );

  const totalCount = useMemo(() => items.reduce((sum, c) => sum + c.quantity, 0), [items]);
  const subtotal = useMemo(() => items.reduce((sum, c) => sum + c.unitTotal * c.quantity, 0), [items]);

  return {
    items,
    totalCount,
    subtotal,
    getItemQuantity,
    addItem,
    incrementItem,
    decrementItem,
    updateEntryQty,
    clearCart,
  };
}
