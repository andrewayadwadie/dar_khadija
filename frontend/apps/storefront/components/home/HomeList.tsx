import { Stagger, StaggerItem } from "@dar-khadija/motion";
import type { ReactNode } from "react";
import { KeepCardInView } from "./KeepCardInView";

/** Keep the first section usable in the initial HTML, before motion starts. */
export function HomeList<T extends { id: number }>({
  items,
  first,
  className,
  itemClassName,
  children,
}: {
  items: T[];
  first: boolean;
  className: string;
  itemClassName: string;
  children: (item: T) => ReactNode;
}) {
  if (first) {
    return (
      <KeepCardInView>
        <ul className={className}>
          {items.map((item) => (
            <li className={itemClassName} key={item.id}>
              {children(item)}
            </li>
          ))}
        </ul>
      </KeepCardInView>
    );
  }
  return (
    <KeepCardInView>
      <Stagger as="ul" className={className}>
        {items.map((item) => (
          <StaggerItem as="li" className={itemClassName} key={item.id}>
            {children(item)}
          </StaggerItem>
        ))}
      </Stagger>
    </KeepCardInView>
  );
}
