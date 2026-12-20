"use client";

import {
  type Announcements,
  closestCenter,
  DndContext,
  type DragEndEvent,
  type DragStartEvent,
  type KeyboardCoordinateGetter,
  KeyboardSensor,
  PointerSensor,
  type UniqueIdentifier,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  rectSortingStrategy,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { cx, Icon, useLocale } from "@dar-khadija/ui";
import { GripVertical, Keyboard } from "lucide-react";
import { useTranslations } from "next-intl";
import { type ReactNode, useId, useRef, useState } from "react";

export interface SortableListProps<T extends { id: number }> {
  items: T[];
  /** What the list holds, for screen readers: "Social links". */
  label: string;
  /** What one item is called when it is moved: "Instagram". */
  nameOf: (item: T) => string;
  /** The new order, on drop. Show it at once; saving can follow. Not called when nothing moved. */
  onReorder: (items: T[]) => void;
  /** For admins who may only look: the same list without handles. */
  disabled?: boolean;
  /** Separate cards, the lines of a table, or tiles in rows, such as pictures. */
  look?: keyof typeof looks;
  children: (item: T) => ReactNode;
}

const looks = {
  cards: {
    list: "grid grid-cols-1 gap-2",
    item: "rounded-md border border-line bg-surface px-2 py-2.5 sm:px-3",
    lifted: "border-accent-text! bg-surface-raised",
  },
  lines: {
    list: "divide-y divide-line",
    item: "bg-surface-raised py-3",
    lifted: "rounded-md outline outline-accent-text",
  },
  grid: {
    list: "grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6",
    item: "relative",
    lifted: "rounded-md outline-2 outline-accent-text",
  },
};

/** Mouse, touch and keyboard, shared by every sortable list and tree. */
export function useSortSensors(
  coordinateGetter: KeyboardCoordinateGetter = sortableKeyboardCoordinates,
) {
  return useSensors(
    // A small movement first, so that a click on the handle is not a drag.
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter }),
  );
}

/** Tiles move in two directions; a list only up and down. */
const isGrid = (look: keyof typeof looks) => look === "grid";

/** A list that is put in order with a handle: by mouse, touch or keyboard. */
export function SortableList<T extends { id: number }>({
  items,
  label,
  nameOf,
  onReorder,
  disabled = false,
  look = "cards",
  children,
}: SortableListProps<T>) {
  const t = useTranslations("dashboard.sortable");
  const { num } = useLocale();
  // Only while an item is moved with the keyboard: where it is now.
  const [lifted, setLifted] = useState<{ name: string; position: number }>();
  const id = useId(); // Otherwise dnd-kit counts by itself, differently on the server and in the browser.
  const announcements = useAnnouncements(items, nameOf);
  const sensors = useSortSensors();

  const positionOf = (id?: UniqueIdentifier) => items.findIndex((item) => item.id === id) + 1;

  function lift({ active, activatorEvent }: DragStartEvent) {
    const item = items.find(({ id }) => id === active.id);
    if (item && activatorEvent instanceof KeyboardEvent) {
      setLifted({ name: nameOf(item), position: positionOf(active.id) });
    }
  }

  function drop({ active, over }: DragEndEvent) {
    setLifted(undefined);
    const from = items.findIndex((item) => item.id === active.id);
    const to = items.findIndex((item) => item.id === over?.id);
    if (from >= 0 && to >= 0 && from !== to) onReorder(arrayMove(items, from, to));
  }

  return (
    <DndContext
      id={id}
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={lift}
      onDragOver={({ over }) =>
        over && setLifted((now) => now && { ...now, position: positionOf(over.id) })
      }
      onDragEnd={drop}
      onDragCancel={() => setLifted(undefined)}
      accessibility={{
        announcements,
        screenReaderInstructions: { draggable: t("instructions") },
      }}
    >
      <SortableContext
        items={items}
        strategy={isGrid(look) ? rectSortingStrategy : verticalListSortingStrategy}
        disabled={disabled}
      >
        <div className="relative">
          {lifted && (
            // Over what is above the list, so that nothing moves. Screen readers hear it already.
            <p
              aria-hidden
              className="absolute inset-x-0 bottom-full z-10 mb-2 flex min-h-17 items-center gap-2.5 rounded-sm bg-secondary px-4 py-3 text-body-sm text-on-secondary"
            >
              <Icon name={Keyboard} />
              {t("keys", {
                name: lifted.name,
                position: num(lifted.position),
                total: num(items.length),
              })}
            </p>
          )}
          <ul aria-label={label} className={looks[look].list}>
            {items.map((item) => (
              <SortableItem
                key={item.id}
                id={item.id}
                name={nameOf(item)}
                disabled={disabled}
                look={look}
              >
                {children(item)}
              </SortableItem>
            ))}
          </ul>
        </div>
      </SortableContext>
    </DndContext>
  );
}

interface SortableItemProps {
  id: number;
  name: string;
  disabled: boolean;
  look: keyof typeof looks;
  children: ReactNode;
}

function SortableItem({ id, name, disabled, look, children }: SortableItemProps) {
  const t = useTranslations("dashboard.sortable");
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, attributes: { roleDescription: t("role") } });

  return (
    <li
      ref={setNodeRef}
      // A list only up and down, in Arabic or in English; tiles also sideways.
      style={{
        transform: !transform
          ? undefined
          : isGrid(look)
            ? `translate3d(${transform.x}px, ${transform.y}px, 0)`
            : `translateY(${transform.y}px)`,
        transition,
      }}
      className={cx(
        "flex items-start gap-2 motion-reduce:transition-none!",
        looks[look].item,
        isDragging && cx("relative z-10 shadow-md", looks[look].lifted),
      )}
    >
      {!disabled && (
        <button
          {...attributes}
          {...listeners}
          ref={setActivatorNodeRef}
          type="button"
          aria-label={t("handle", { name })}
          title={t("handle", { name })}
          // touch-none: on a phone the handle drags the item and does not scroll the page.
          className={cx(
            "grid size-11 flex-none touch-none place-items-center rounded-pill text-ink-muted transition duration-fast hover:bg-surface-sunken",
            // Over the corner of the tile, which is all picture.
            isGrid(look) && "absolute start-2 bottom-2 z-1 size-9 bg-surface-raised shadow-xs",
            isDragging ? "cursor-grabbing bg-accent-soft text-accent-text" : "cursor-grab",
          )}
        >
          <Icon name={GripVertical} size={20} />
        </button>
      )}
      <div className="min-w-0 flex-1">{children}</div>
    </li>
  );
}

/** What a screen reader says while an item moves, instead of dnd-kit's English sentences. */
export function useAnnouncements<T extends { id: number }>(
  items: T[],
  nameOf: (item: T) => string,
): Announcements {
  const t = useTranslations("dashboard.sortable");
  const { num } = useLocale();
  // dnd-kit reports "over itself" right after the start, which would hide the first sentence.
  const hasMoved = useRef(false);

  function say(
    key: "lifted" | "moved" | "dropped",
    active: UniqueIdentifier,
    place: UniqueIdentifier,
  ) {
    const item = items.find(({ id }) => id === active);
    return (
      item &&
      t(key, {
        name: nameOf(item),
        position: num(items.findIndex(({ id }) => id === place) + 1),
        total: num(items.length),
      })
    );
  }

  function sayCancelled(active: UniqueIdentifier) {
    const item = items.find(({ id }) => id === active);
    return item && t("cancelled", { name: nameOf(item) });
  }

  return {
    onDragStart({ active }) {
      hasMoved.current = false;
      return say("lifted", active.id, active.id);
    },
    onDragOver({ active, over }) {
      if (!over || (!hasMoved.current && over.id === active.id)) return undefined;
      hasMoved.current = true;
      return say("moved", active.id, over.id);
    },
    onDragEnd: ({ active, over }) =>
      over ? say("dropped", active.id, over.id) : sayCancelled(active.id),
    onDragCancel: ({ active }) => sayCancelled(active.id),
  };
}
