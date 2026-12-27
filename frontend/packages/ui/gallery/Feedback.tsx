"use client";

import { useRef, useState } from "react";
import {
  Alert,
  type AlertProps,
  Button,
  Drawer,
  ErrorScreen,
  Modal,
  Popover,
  Skeleton,
  SuccessMark,
  Timeline,
  Toast,
} from "../src";
import { Example, Group, useSample } from "./Example";

export function Feedback() {
  const text = useSample();
  const [open, setOpen] = useState<"toast" | "modal" | "drawer" | "sheet" | "popover" | "error">();
  const popoverAnchor = useRef<HTMLSpanElement>(null);
  const close = () => setOpen(undefined);

  return (
    <Group title={text.groups.feedback}>
      <Example name="Alert" className="grid gap-3">
        {Object.entries(text.alert).map(([tone, message]) => (
          <Alert
            key={tone}
            tone={tone as AlertProps["tone"]}
            title={tone === "danger" ? text.alertTitle : undefined}
            onClose={tone === "info" ? () => undefined : undefined}
          >
            {message}
          </Alert>
        ))}
      </Example>
      <Example name="SuccessMark">
        <SuccessMark />
      </Example>
      <Example name="Timeline" className="grid gap-8 sm:grid-cols-2">
        <Timeline label={text.timeline.label} steps={text.timeline.steps} />
        <Timeline label={text.timeline.stoppedLabel} steps={text.timeline.stopped} stopped />
      </Example>
      <Example name="Toast">
        <Button variant="outline" onClick={() => setOpen("toast")}>
          {text.showToast}
        </Button>
        <Toast open={open === "toast"} onClose={close} tone="success">
          {text.toast}
        </Toast>
      </Example>
      <Example name="Modal">
        <Button variant="outline" onClick={() => setOpen("modal")}>
          {text.openModal}
        </Button>
        <Modal
          open={open === "modal"}
          onClose={close}
          title={text.modalTitle}
          footer={
            <>
              <Button onClick={close}>{text.confirm}</Button>
              <Button variant="ghost" onClick={close}>
                {text.cancel}
              </Button>
            </>
          }
        >
          {text.modalText}
        </Modal>
      </Example>
      <Example name="Drawer">
        <Button variant="outline" onClick={() => setOpen("drawer")}>
          {text.openDrawer}
        </Button>
        <Drawer open={open === "drawer"} onClose={close} label={text.openDrawer}>
          <div className="p-6">
            <Button variant="outline" onClick={close}>
              {text.cancel}
            </Button>
          </div>
        </Drawer>
      </Example>
      <Example name="Bottom drawer">
        <Button variant="outline" onClick={() => setOpen("sheet")}>
          {text.sizeGuide}
        </Button>
        <Drawer open={open === "sheet"} onClose={close} label={text.sizeGuide} side="bottom">
          <div className="p-6">
            <Button variant="outline" onClick={close}>
              {text.cancel}
            </Button>
          </div>
        </Drawer>
      </Example>
      <Example name="Popover">
        <span ref={popoverAnchor}>
          <Button variant="outline" onClick={() => setOpen("popover")}>
            {text.applied}
          </Button>
        </span>
        <Popover anchor={popoverAnchor} open={open === "popover"} onClose={close} label={text.size}>
          <div className="p-4">
            <Button variant="outline" onClick={close}>
              {text.cancel}
            </Button>
          </div>
        </Popover>
      </Example>
      <Example name="ErrorScreen">
        {/* It takes the focus when it appears, so it waits for a press here. */}
        <Button variant="outline" onClick={() => setOpen("error")}>
          {text.alertTitle}
        </Button>
        {open === "error" && (
          <ErrorScreen {...text.errorScreen} onRetry={close} homeHref="/">
            <Button size="lg" variant="outline" onClick={close}>
              {text.cancel}
            </Button>
          </ErrorScreen>
        )}
      </Example>
      <Example name="Skeleton" className="grid gap-3">
        <Skeleton className="h-6 w-1/2" />
        <Skeleton className="h-4" />
        <Skeleton className="h-4 w-3/4" />
      </Example>
    </Group>
  );
}
