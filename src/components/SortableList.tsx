import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { ReactNode } from 'react'

/** Vertical list reorderable by dragging the ☰ handle (touch-friendly). */
export function SortableList({
  ids,
  onReorder,
  renderItem,
  rowClass,
}: {
  ids: string[]
  onReorder: (ids: string[]) => void
  renderItem: (id: string) => ReactNode
  rowClass?: (id: string) => string
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 0, tolerance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const onDragEnd = (e: DragEndEvent) => {
    const { active, over } = e
    if (!over || active.id === over.id) return
    onReorder(arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))))
  }
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        {ids.map((id) => (
          <Row key={id} id={id} className={rowClass?.(id) ?? ''}>
            {renderItem(id)}
          </Row>
        ))}
      </SortableContext>
    </DndContext>
  )
}

function Row({ id, children, className }: { id: string; children: ReactNode; className: string }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id })
  return (
    <div
      ref={setNodeRef}
      className={`sort-row ${className} ${isDragging ? 'dragging' : ''}`}
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      {children}
      <button className="handle" ref={setActivatorNodeRef} {...attributes} {...listeners} aria-label="גרור לשינוי סדר">
        ☰
      </button>
    </div>
  )
}
