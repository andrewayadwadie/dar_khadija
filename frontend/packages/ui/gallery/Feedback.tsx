"use client";

import { useState } from "react";
import { Alert, type AlertProps, Button, Drawer, Modal, Skeleton, Toast } from "../src";
import { Example, Group, useSample } from "./Example";

export function Feedback() {
  const text = useSample();
  const [open, setOpen] = useState<"toast" | "modal" | "drawer">();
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
      <Example name="Skeleton" className="grid gap-3">
        <Skeleton className="h-6 w-1/2" />
        <Skeleton className="h-4" />
        <Skeleton className="h-4 w-3/4" />
      </Example>
    </Group>
  );
}
