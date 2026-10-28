"use client";

import { useState } from "react";
import { KeyboardSensor, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";

/** Thai screen-reader text for dnd-kit drag-to-sort lists. */
export const DND_A11Y = {
  screenReaderInstructions: {
    draggable:
      "กด Space หรือ Enter เพื่อจับ ใช้ลูกศรเพื่อย้าย แล้วกด Space หรือ Enter อีกครั้งเพื่อวาง กด Escape เพื่อยกเลิก",
  },
  announcements: {
    onDragStart: () => "จับแล้ว",
    onDragOver: () => "",
    onDragEnd: ({ over }: { over: unknown }) => (over ? "วางแล้ว" : "ยกเลิกการย้าย"),
    onDragCancel: () => "ยกเลิกการย้าย",
  },
};

export function useSortSensors() {
  return useSensors(
    // Small distance so clicks on buttons/selects inside a card don't start a drag.
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
}

/** Local order for instant feedback while dragging; resets whenever the server sends new data. */
export function useLocalOrder<T>(serverItems: T) {
  const [items, setItems] = useState(serverItems);
  const [seen, setSeen] = useState(serverItems);
  if (serverItems !== seen) {
    setSeen(serverItems);
    setItems(serverItems);
  }
  return [items, setItems] as const;
}
