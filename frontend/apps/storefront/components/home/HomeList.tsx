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
  children: (item: T, index: number) => ReactNode;
}) {
  if (first) {
    return (
      <KeepCardInView>
        <ul className={className}>
          {items.map((item, index) => (
            <li className={itemClassName} key={item.id}>
              {children(item, index)}
            </li>
          ))}
        </ul>
      </KeepCardInView>
    );
  }
  return (
    <KeepCardInView>
      <Stagger as="ul" className={className}>
        {items.map((item, index) => (
          <StaggerItem as="li" className={itemClassName} key={item.id}>
            {children(item, index)}
          </StaggerItem>
        ))}
      </Stagger>
    </KeepCardInView>
  );
}
