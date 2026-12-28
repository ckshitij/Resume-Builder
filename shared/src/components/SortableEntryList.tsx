import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useListDragReorder } from '../hooks/useListDragReorder';
import { moveItem } from '../utils/reorder';
import { IconChevronDown, IconChevronRight, IconGrip } from './Icons';

interface Props<T extends { id: string }> {
  items: T[];
  labelPrefix: string;
  /** Names an entry in its header. When empty, the label and number are used. */
  title: (item: T) => string;
  /** A short note in the header, such as something missing. */
  hint?: (item: T) => string;
  emptyHint?: ReactNode;
  onReorder: (items: T[]) => void;
  onRemove: (id: string) => void;
  renderFields: (item: T, index: number) => ReactNode;
}

/** Longer lists start with only the first entry open. */
const OPEN_ALL_UP_TO = 2;

export function SortableEntryList<T extends { id: string }>({
  items,
  labelPrefix,
  title,
  hint,
  emptyHint,
  onReorder,
  onRemove,
  renderFields,
}: Props<T>) {
  const drag = useListDragReorder((from, to) => {
    onReorder(moveItem(items, from, to));
  });
  /** Holds the closed ones, so an entry the user adds starts open. */
  const [closed, setClosed] = useState(() => new Set(items.length > OPEN_ALL_UP_TO ? items.slice(1).map((i) => i.id) : []));
  const last = useRef<HTMLDivElement>(null);
  const previousLength = useRef(items.length);

  useEffect(() => {
    if (items.length > previousLength.current) last.current?.scrollIntoView({ block: 'start' });
    previousLength.current = items.length;
  }, [items.length]);

  const toggle = (id: string) => setClosed((prev) => {
    const next = new Set(prev);
    if (!next.delete(id)) next.add(id);
    return next;
  });

  if (items.length === 0 && emptyHint) {
    return <>{emptyHint}</>;
  }

  return (
    <>
      {items.map((item, idx) => {
        const open = !closed.has(item.id);
        const name = title(item) || `${labelPrefix} ${idx + 1}`;
        const note = hint?.(item);
        return (
          <div
            key={item.id}
            ref={idx === items.length - 1 ? last : undefined}
            className={drag.itemClassName(idx, `entry-card ${open ? '' : 'entry-closed'}`)}
            {...drag.getItemProps(idx)}
          >
            <div className="entry-card-header">
              <div className="entry-card-title">
                <button
                  type="button"
                  className="drag-handle"
                  aria-label={`Drag to reorder ${name}`}
                  {...drag.getHandleProps(idx)}
                >
                  <IconGrip />
                </button>
                <button type="button" className="entry-toggle" aria-expanded={open} onClick={() => toggle(item.id)}>
                  {open ? <IconChevronDown /> : <IconChevronRight />}
                  <strong>{name}</strong>
                  {note && <span className="entry-hint">{note}</span>}
                </button>
              </div>
              <button type="button" className="btn-text danger" aria-label={`Remove ${name}`} onClick={() => onRemove(item.id)}>
                Remove
              </button>
            </div>
            {/* Hidden, not removed, so AI suggestions are still there when it is opened again. */}
            <div hidden={!open}>{renderFields(item, idx)}</div>
          </div>
        );
      })}
    </>
  );
}
