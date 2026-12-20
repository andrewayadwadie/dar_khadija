"use client";

import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  type DragMoveEvent,
  type DragOverEvent,
  type DragStartEvent,
  type KeyboardCoordinateGetter,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { AlertPanel, cx, Icon, useLocale } from "@dar-khadija/ui";
import { ChevronDown, GripVertical, Keyboard } from "lucide-react";
import { useTranslations } from "next-intl";
import { type ReactNode, useId, useRef, useState } from "react";
import { useSortSensors } from "./SortableList";

/** Something in a two-level tree: only items at the top have children. */
export interface TreeNode<T> {
  id: number;
  children: T[];
}

export interface SortableTreeProps<T extends TreeNode<T>> {
  items: T[];
  /** What the tree holds, for screen readers: "Categories". */
  label: string;
  /** What one item is called when it is moved: "فساتين". */
  nameOf: (item: T) => string;
  /** The new tree, on drop. Show it at once; saving can follow. Not called when nothing moved. */
  onReorder: (items: T[]) => void;
  /** For admins who may only look: the same tree without handles. */
  disabled?: boolean;
  children: (item: T, place: { depth: number }) => ReactNode;
}

/** How far a child sits in from its parent, and how far a pointer moves to change the level. */
const INDENT = 40;
/** The deepest anything goes: a parent and its children. */
const DEEPEST = 1;

interface Row<T> {
  item: T;
  depth: number;
  parentId: number | null;
}

type Refusal = "tooDeep" | "hasChildren";

interface Drag {
  activeId: number;
  overId?: number;
  /** How far a pointer moved sideways, in pixels. */
  dx: number;
  /** The side arrows pressed: one level deeper each, or back. */
  steps: number;
  startDepth: number;
  byKeyboard: boolean;
  /** What was said last, so that the same place is not said twice. */
  said?: string;
}

interface Projection {
  depth: number;
  parentId: number | null;
  position: number;
  total: number;
  refused?: Refusal;
}

/** Top items and, under those that are open, their children: the rows on screen. */
function flatten<T extends TreeNode<T>>(items: T[], folded: ReadonlySet<number>): Row<T>[] {
  return items.flatMap((item) => [
    { item, depth: 0, parentId: null },
    ...(folded.has(item.id)
      ? []
      : item.children.map((child) => ({ item: child, depth: 1, parentId: item.id }))),
  ]);
}

/**
 * Where the moved item would land: the place it is over gives its neighbours, and how far it was
 * pushed sideways gives the level it asks for, kept between what the neighbours allow.
 */
function project<T extends TreeNode<T>>(
  rows: Row<T>[],
  activeId: number,
  overId: number | undefined,
  push: number,
  folded: ReadonlySet<number>,
): { rows: Row<T>[]; projection: Projection } {
  const from = rows.findIndex(({ item }) => item.id === activeId);
  const over = rows.findIndex(({ item }) => item.id === overId);
  const to = over < 0 ? from : over;
  const moved = arrayMove(rows, from, to);
  const active = moved[to];
  // Only when the item is not in the tree, which dnd-kit never reports.
  if (!active) return { rows, projection: { depth: 0, parentId: null, position: 0, total: 0 } };
  const before = moved[to - 1];
  const after = moved[to + 1];

  const asked = active.depth + push;
  const deepest = before ? before.depth + 1 : 0;
  const shallowest = after ? after.depth : 0;
  const depth = Math.min(Math.max(asked, shallowest), deepest);
  const allowed = active.item.children.length > 0 ? 0 : DEEPEST;
  const refused: Refusal | undefined =
    depth > allowed ? (allowed === 0 ? "hasChildren" : "tooDeep") : undefined;
  const parentId =
    depth === 0 || !before ? null : depth > before.depth ? before.item.id : before.parentId;

  const landed = moved.map((row, index) => (index === to ? { ...row, depth, parentId } : row));
  const siblings = landed.filter((row) => row.depth === depth && row.parentId === parentId);
  const unseen = parentId !== null && folded.has(parentId) ? hiddenCount(rows, parentId) : 0;
  return {
    rows: landed,
    projection: {
      depth,
      parentId,
      position: siblings.findIndex(({ item }) => item.id === activeId) + 1,
      total: siblings.length + unseen,
      refused,
    },
  };
}

function hiddenCount<T extends TreeNode<T>>(rows: Row<T>[], parentId: number) {
  return rows.find(({ item }) => item.id === parentId)?.item.children.length ?? 0;
}

/** The rows back into a tree. Folded parents keep their children after any that were dropped in. */
function rebuild<T extends TreeNode<T>>(rows: Row<T>[], folded: ReadonlySet<number>): T[] {
  const tree: T[] = [];
  for (const { item, depth } of rows) {
    if (depth === 0) tree.push({ ...item, children: [] });
    else tree.at(-1)?.children.push({ ...item, children: [] });
  }
  const original = new Map(rows.map(({ item }) => [item.id, item]));
  return tree.map((top) =>
    folded.has(top.id)
      ? { ...top, children: [...top.children, ...(original.get(top.id)?.children ?? [])] }
      : top,
  );
}

const shapeOf = <T extends TreeNode<T>>(items: T[]) =>
  JSON.stringify(items.map(({ id, children }) => [id, children.map((child) => child.id)]));

/**
 * A two-level tree put in order with a handle, by mouse, touch or keyboard. Dragging sideways (or
 * the side arrows) puts an item under the one above it or brings it back to the top. A parent
 * moves with its children; a third level is refused and said why.
 */
export function SortableTree<T extends TreeNode<T>>({
  items,
  label,
  nameOf,
  onReorder,
  disabled = false,
  children,
}: SortableTreeProps<T>) {
  const t = useTranslations("dashboard.sortableTree");
  const { num, lang } = useLocale();
  const rtl = lang === "ar";
  const id = useId(); // Otherwise dnd-kit counts by itself, differently on the server and in the browser.

  const tSortable = useTranslations("dashboard.sortable");
  const [collapsed, setCollapsed] = useState<ReadonlySet<number>>(new Set());
  // While an item moves. A ref as well as state: the keyboard sensor keeps the first getter it got.
  const [drag, setDragState] = useState<Drag>();
  const dragRef = useRef<Drag>(undefined);
  const setDrag = (next: Drag | undefined) => {
    dragRef.current = next;
    setDragState(next);
  };
  const [message, setMessage] = useState("");
  const [refusal, setRefusal] = useState<string>();

  const foldedFor = (now?: Drag) => (now ? new Set([...collapsed, now.activeId]) : collapsed);
  const folded = foldedFor(drag);
  const rows = flatten(items, folded);
  const nameById = new Map(
    items.flatMap((item) => [item, ...item.children]).map((item) => [item.id, nameOf(item)]),
  );

  /** Where the item would land now: the pointer's sideways distance, or the side arrows pressed. */
  function landingOf(now: Drag) {
    const pushed = now.byKeyboard ? now.steps : Math.round(((rtl ? -1 : 1) * now.dx) / INDENT);
    const shown = foldedFor(now);
    return project(flatten(items, shown), now.activeId, now.overId, pushed, shown);
  }
  const landing = drag ? landingOf(drag) : undefined;

  function say(projection: Projection, name: string, phase: "lifted" | "moved" | "dropped") {
    if (projection.refused) return t(projection.refused, { name });
    const parent = projection.parentId === null ? undefined : nameById.get(projection.parentId);
    return t(`${phase}${parent === undefined ? "Top" : "Under"}`, {
      name,
      parent: parent ?? "",
      position: num(projection.position),
      total: num(projection.total),
    });
  }

  /** A new place: show it, and say it if it differs from what was said last. */
  function moveTo(next: Drag) {
    const said = say(landingOf(next).projection, nameById.get(next.activeId) ?? "", "moved");
    setDrag({ ...next, said });
    if (said !== next.said) setMessage(said);
  }

  const keyboardCoordinates: KeyboardCoordinateGetter = (event, args) => {
    const now = dragRef.current;
    if (now && (event.code === "ArrowLeft" || event.code === "ArrowRight")) {
      event.preventDefault();
      const deeper = (event.code === "ArrowLeft") === rtl;
      // One level past the deepest may be asked for, so that the refusal is heard.
      const steps = Math.min(
        Math.max(now.steps + (deeper ? 1 : -1), -now.startDepth),
        DEEPEST + 1 - now.startDepth,
      );
      if (steps !== now.steps) moveTo({ ...now, steps });
      return undefined;
    }
    return sortableKeyboardCoordinates(event, args);
  };
  const sensors = useSortSensors(keyboardCoordinates);

  function start({ active, activatorEvent }: DragStartEvent) {
    const activeId = Number(active.id);
    const startDepth = rows.find(({ item }) => item.id === activeId)?.depth ?? 0;
    const now: Drag = {
      activeId,
      overId: activeId,
      dx: 0,
      steps: 0,
      startDepth,
      byKeyboard: activatorEvent instanceof KeyboardEvent,
    };
    const said = say(landingOf(now).projection, nameById.get(activeId) ?? "", "lifted");
    setDrag({ ...now, said });
    setRefusal(undefined);
    setMessage(said);
  }

  function follow({ over, delta }: DragMoveEvent | DragOverEvent) {
    const now = dragRef.current;
    if (!now) return;
    const overId = over ? Number(over.id) : now.overId;
    if (overId !== now.overId || delta.x !== now.dx) moveTo({ ...now, overId, dx: delta.x });
  }

  function end({ active }: DragEndEvent) {
    const now = dragRef.current;
    setDrag(undefined);
    if (!now) return;
    const name = nameById.get(Number(active.id)) ?? "";
    const result = landingOf(now);
    if (result.projection.refused) {
      const text = t(result.projection.refused, { name });
      setRefusal(text);
      setMessage(text);
      return;
    }
    setMessage(say(result.projection, name, "dropped"));
    const next = rebuild(result.rows, foldedFor(now));
    if (shapeOf(next) !== shapeOf(items)) onReorder(next);
  }

  function cancel({ active }: { active: { id: UniqueIdentifier } }) {
    setDrag(undefined);
    setMessage(tSortable("cancelled", { name: nameById.get(Number(active.id)) ?? "" }));
  }

  const toggle = (parentId: number) =>
    setCollapsed((now) => {
      const next = new Set(now);
      if (!next.delete(parentId)) next.add(parentId);
      return next;
    });

  return (
    <DndContext
      id={id}
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={start}
      onDragMove={follow}
      onDragOver={follow}
      onDragEnd={end}
      onDragCancel={cancel}
      accessibility={{
        // Said by the region below: where an item lands also depends on how far it was pushed sideways.
        announcements: {
          onDragStart: () => undefined,
          onDragOver: () => undefined,
          onDragEnd: () => undefined,
          onDragCancel: () => undefined,
        },
        screenReaderInstructions: { draggable: t("instructions") },
      }}
    >
      <p role="status" aria-live="assertive" className="sr-only">
        {message}
      </p>
      {refusal && (
        <AlertPanel
          role="alert"
          tone="warning"
          className="mb-3"
          onClose={() => setRefusal(undefined)}
          closeLabel={t("closeRefusal")}
        >
          {refusal}
        </AlertPanel>
      )}
      <SortableContext
        items={rows.map(({ item }) => item.id)}
        strategy={verticalListSortingStrategy}
        disabled={disabled}
      >
        <div className="relative">
          {drag?.byKeyboard && (
            // Over what is above the tree, so that nothing moves. Screen readers hear it already.
            <p
              aria-hidden
              className="absolute inset-x-0 bottom-full z-10 mb-2 flex min-h-17 items-center gap-2.5 rounded-sm bg-secondary px-4 py-3 text-body-sm text-on-secondary"
            >
              <Icon name={Keyboard} />
              {message} {t("keys")}
            </p>
          )}
          <ul aria-label={label} className="grid grid-cols-1 gap-2">
            {rows.map((row) => {
              const isActive = drag?.activeId === row.item.id;
              // The rows keep their order while an item moves: dnd-kit slides them out of its way, and
              // only the level it would land at shows. Reordering them too moved what is under the
              // pointer or the focus, so the item sprang back to where it was a moment later.
              const depth = isActive && landing ? landing.projection.depth : row.depth;
              const parentOf = row.depth === 0 && row.item.children.length > 0;
              const open = !collapsed.has(row.item.id);
              return (
                <TreeRow
                  key={row.item.id}
                  id={row.item.id}
                  name={nameOf(row.item)}
                  depth={depth}
                  disabled={disabled}
                  refused={isActive && landing?.projection.refused !== undefined}
                  toggle={
                    parentOf && (
                      <button
                        type="button"
                        aria-expanded={open && !isActive}
                        aria-label={t(open ? "collapse" : "expand", { name: nameOf(row.item) })}
                        title={t(open ? "collapse" : "expand", { name: nameOf(row.item) })}
                        onClick={() => toggle(row.item.id)}
                        className="grid size-11 flex-none place-items-center rounded-pill text-ink-muted transition duration-fast hover:bg-surface-sunken"
                      >
                        <Icon
                          name={ChevronDown}
                          size={20}
                          className={cx(
                            "transition-transform duration-fast motion-reduce:transition-none",
                            !open && "ltr:-rotate-90 rtl:rotate-90",
                          )}
                        />
                      </button>
                    )
                  }
                >
                  {children(row.item, { depth: row.depth })}
                </TreeRow>
              );
            })}
          </ul>
        </div>
      </SortableContext>
    </DndContext>
  );
}

interface TreeRowProps {
  id: number;
  name: string;
  depth: number;
  disabled: boolean;
  refused: boolean;
  toggle: ReactNode;
  children: ReactNode;
}

function TreeRow({ id, name, depth, disabled, refused, toggle, children }: TreeRowProps) {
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
      aria-level={depth + 1}
      // Rows only move up and down; the level shows as space at the start of the row.
      style={{
        transform: transform ? `translateY(${transform.y}px)` : undefined,
        transition,
        paddingInlineStart: depth * INDENT,
      }}
      className="motion-reduce:transition-none!"
    >
      <div
        className={cx(
          "flex items-center gap-2 rounded-md border border-line bg-surface px-2 py-2.5 transition-colors duration-fast sm:px-3",
          isDragging && "relative z-10 border-accent-text! bg-surface-raised shadow-md",
          isDragging && refused && "border-danger! bg-danger-soft",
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
            // touch-none: on a phone the handle drags the row and does not scroll the page.
            className={cx(
              "grid size-11 flex-none touch-none place-items-center rounded-pill text-ink-muted transition duration-fast hover:bg-surface-sunken",
              isDragging ? "cursor-grabbing bg-accent-soft text-accent-text" : "cursor-grab",
            )}
          >
            <Icon name={GripVertical} size={20} />
          </button>
        )}
        {toggle}
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </li>
  );
}
