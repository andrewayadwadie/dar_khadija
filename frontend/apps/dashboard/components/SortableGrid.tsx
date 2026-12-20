"use client";

import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  type DragStartEvent,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import { arrayMove, rectSortingStrategy, SortableContext, useSortable } from "@dnd-kit/sortable";
import { cx, Icon, useLocale } from "@dar-khadija/ui";
import { ArrowDownToLine, ArrowUpToLine, GripVertical, Keyboard } from "lucide-react";
import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { useAnnouncements, useSortSensors } from "./SortableList";

export interface SortableGridProps<T extends { id: number }> {
  items: T[];
  /** What the grid holds, for screen readers: "Products of Abayas". */
  label: string;
  /** What one card is called when it is moved. */
  nameOf: (item: T) => string;
  /** The new order, on drop or on "move to the top / bottom". Not called when nothing moved. */
  onReorder: (items: T[]) => void;
  /** For admins who may only look: the same cards without handles or move buttons. */
  disabled?: boolean;
  /** A dashed line after the first cards, such as those the home page shows. Drawn only when cards follow it. */
  divider?: { after: number; label: string };
  /** More buttons in the card's top row, such as "remove". */
  actions?: (item: T) => ReactNode;
  children: (item: T) => ReactNode;
}

/** Product cards put in order with a handle, by mouse, touch or keyboard, or sent to the top or the bottom. */
export function SortableGrid<T extends { id: number }>({
  items,
  label,
  nameOf,
  onReorder,
  disabled = false,
  divider,
  actions,
  children,
}: SortableGridProps<T>) {
  const t = useTranslations("dashboard.sortable");
  const { num } = useLocale();
  const [lifted, setLifted] = useState<{ name: string; position: number }>();
  // What the move buttons did, for screen readers; dnd-kit speaks only for drags.
  const [said, setSaid] = useState("");
  // The card sent to the top or the bottom: its handle gets the focus once it is in its new place.
  const follow = useRef<number | null>(null);
  const grid = useRef<HTMLUListElement>(null);
  const id = useId();
  const announcements = useAnnouncements(items, nameOf);
  const sensors = useSortSensors();

  useEffect(() => {
    if (follow.current === null) return;
    grid.current?.querySelector<HTMLElement>(`[data-handle="${follow.current}"]`)?.focus();
    follow.current = null;
  }, [items]);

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

  function send(item: T, to: "top" | "bottom") {
    const from = items.indexOf(item);
    const place = to === "top" ? 0 : items.length - 1;
    if (from < 0 || from === place) return;
    follow.current = item.id;
    setSaid(t("moved", { name: nameOf(item), position: num(place + 1), total: num(items.length) }));
    onReorder(arrayMove(items, from, place));
  }

  const showDivider = divider !== undefined && divider.after > 0 && items.length > divider.after;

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
      <SortableContext items={items} strategy={rectSortingStrategy} disabled={disabled}>
        <div className="relative">
          <p role="status" className="sr-only">
            {said}
          </p>
          {lifted && (
            // Over what is above the grid, so that nothing moves. Screen readers hear it already.
            <p
              aria-hidden
              className="absolute inset-x-0 bottom-full z-10 mb-2 flex min-h-12 items-center gap-2.5 rounded-sm bg-secondary px-4 py-3 text-body-sm text-on-secondary"
            >
              <Icon name={Keyboard} />
              {t("keys", {
                name: lifted.name,
                position: num(lifted.position),
                total: num(items.length),
              })}
            </p>
          )}
          <ul
            ref={grid}
            aria-label={label}
            className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 sm:gap-4"
          >
            {items.map((item, index) => (
              <GridCard
                key={item.id}
                id={item.id}
                name={nameOf(item)}
                position={index + 1}
                total={items.length}
                inFront={divider !== undefined && index < divider.after}
                disabled={disabled}
                onSend={(to) => send(item, to)}
                actions={actions?.(item)}
                divider={showDivider && index === divider.after - 1 ? divider.label : undefined}
              >
                {children(item)}
              </GridCard>
            ))}
          </ul>
        </div>
      </SortableContext>
    </DndContext>
  );
}

interface GridCardProps {
  id: number;
  name: string;
  position: number;
  total: number;
  /** Before the divider, when there is one: its number is drawn strong. */
  inFront: boolean;
  disabled: boolean;
  onSend: (to: "top" | "bottom") => void;
  actions?: ReactNode;
  /** The line drawn after this card, across the grid. */
  divider?: string;
  children: ReactNode;
}

function GridCard({
  id,
  name,
  position,
  total,
  inFront,
  disabled,
  onSend,
  actions,
  divider,
  children,
}: GridCardProps) {
  const t = useTranslations("dashboard.sortable");
  const tGrid = useTranslations("dashboard.sortableGrid");
  const { num } = useLocale();
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, attributes: { roleDescription: t("role") } });

  const move =
    "grid size-9 place-items-center rounded-pill border border-line text-ink-muted transition duration-fast hover:bg-surface-sunken disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-transparent";

  return (
    <>
      <li
        ref={setNodeRef}
        style={{
          transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
          transition,
        }}
        className={cx(
          "grid content-start gap-3 rounded-md border border-line bg-surface-raised p-3 motion-reduce:transition-none!",
          isDragging && "relative z-10 border-primary shadow-md",
        )}
      >
        {/* Wraps: on a phone the buttons do not fit beside the handle in a half-width card. */}
        <div className="flex flex-wrap items-center gap-1.5">
          {!disabled && (
            <button
              {...attributes}
              {...listeners}
              ref={setActivatorNodeRef}
              type="button"
              data-handle={id}
              aria-label={t("handle", { name })}
              title={t("handle", { name })}
              // touch-none: on a phone the handle drags the card and does not scroll the page.
              className={cx(
                "grid size-9 flex-none touch-none place-items-center rounded-pill text-ink-muted transition duration-fast hover:bg-surface-sunken",
                isDragging ? "cursor-grabbing bg-accent-soft text-accent-text" : "cursor-grab",
              )}
            >
              <Icon name={GripVertical} size={18} />
            </button>
          )}
          <span
            className={cx(
              "grid h-8 min-w-8 place-items-center rounded-pill px-1.5 text-label tabular-nums",
              inFront ? "bg-secondary text-on-secondary" : "bg-surface-brand text-ink",
            )}
          >
            <span className="sr-only">{tGrid("place", { position: num(position) })}</span>
            <span aria-hidden data-testid="place">
              {num(position)}
            </span>
          </span>
          <span className="flex-1" />
          {actions}
          {!disabled && (
            <>
              <button
                type="button"
                className={move}
                aria-label={tGrid("top", { name })}
                title={tGrid("top", { name })}
                disabled={position === 1}
                onClick={() => onSend("top")}
              >
                <Icon name={ArrowUpToLine} size={16} />
              </button>
              <button
                type="button"
                className={move}
                aria-label={tGrid("bottom", { name })}
                title={tGrid("bottom", { name })}
                disabled={position === total}
                onClick={() => onSend("bottom")}
              >
                <Icon name={ArrowDownToLine} size={16} />
              </button>
            </>
          )}
        </div>
        <div className="min-w-0">{children}</div>
      </li>
      {divider && (
        <li
          aria-hidden
          className="col-span-full flex items-center gap-3 text-label text-accent-text"
        >
          <span className="h-0 flex-1 border-t-2 border-dashed border-primary" />
          {divider}
          <span className="h-0 flex-1 border-t-2 border-dashed border-primary" />
        </li>
      )}
    </>
  );
}
