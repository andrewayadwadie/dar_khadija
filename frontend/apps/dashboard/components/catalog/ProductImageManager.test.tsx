/* eslint-disable no-restricted-syntax -- the hex values are colours stored in the lookup list: data, not styling */
import { ApiProvider, type components } from "@dar-khadija/api-client";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import messages from "../../../../packages/i18n/src/messages/ar.json";
import { standInForLayout } from "../editor/testing";
import { ToastProvider } from "../ToastProvider";
import { ProductImageManager } from "./ProductImageManager";
import type { Lookup } from "./VariantMatrix";

type Image = components["schemas"]["ProductImageView"];
type View = components["schemas"]["ProductView"];

const { images: m } = messages.dashboard.catalog;
const { errors } = messages.dashboard;

const picture = (id: number, extra: Partial<Image> = {}): Image => ({
  id,
  url: `https://cdn.test/p/${id}-1600.webp`,
  width: 1600,
  height: 2000,
  widths: [320, 640, 1600],
  lqip: "data:image/webp;base64,AA",
  altAr: null,
  altEn: null,
  colorId: null,
  displayOrder: id,
  ...extra,
});
const black: Lookup = {
  id: 1,
  nameAr: "أسود",
  nameEn: "Black",
  slug: "black",
  isActive: true,
  displayOrder: 1,
  hex: "#111",
  minAge: null,
  maxAge: null,
  code: null,
  group: null,
  productCount: 0,
};
const view = (images: Image[]) => ({ id: 9, images, rowVersion: "00A2" }) as unknown as View;
const photo = (name: string, type = "image/jpeg", size = 1000) => {
  const file = new File(["x"], name, { type });
  Object.defineProperty(file, "size", { value: size });
  return file;
};

/** Vitest cannot read the bytes of jsdom's files, so only the name of the file is sent. */
class NamesOnly extends FormData {
  override append(name: string, value: string | Blob) {
    super.append(name, value instanceof File ? value.name : String(value));
  }
}

const onChange = vi.fn<(images: Image[]) => void>();
const onServerChange = vi.fn<(view: View) => void>();

beforeEach(() => {
  vi.stubGlobal("FormData", NamesOnly);
  standInForLayout();
  onChange.mockReset();
  onServerChange.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

interface Options {
  productId?: number | null;
  start?: Image[];
  readOnly?: boolean;
  answer?: (request: Request) => Promise<Response> | Response;
}

function open({ productId = 9, start = [], readOnly, answer = () => Response.error() }: Options) {
  const requests: Request[] = [];
  function Example() {
    const [images, setImages] = useState(start);
    return (
      <ProductImageManager
        productId={productId}
        images={images}
        colors={[black]}
        readOnly={readOnly}
        onChange={(next) => {
          onChange(next);
          setImages(next);
        }}
        onServerChange={(next) => {
          onServerChange(next);
          setImages(next.images);
        }}
      />
    );
  }
  render(
    <NextIntlClientProvider locale="ar" messages={messages}>
      <ApiProvider
        baseUrl="https://api.test"
        fetch={async (request) => {
          requests.push(request.clone());
          return answer(request);
        }}
      >
        <ToastProvider>
          <Example />
        </ToastProvider>
      </ApiProvider>
    </NextIntlClientProvider>,
  );
  return requests;
}

const chooser = () => screen.getByLabelText<HTMLInputElement>(m.choose);

it("asks for a saved draft before pictures can be added", () => {
  open({ productId: null });

  expect(screen.getByText(m.saveFirst)).toBeVisible();
  expect(screen.queryByLabelText(m.choose)).not.toBeInTheDocument();
});

it("uploads several pictures one by one, each with its own progress", async () => {
  const finish: ((answer: Response) => void)[] = [];
  const requests = open({ answer: () => new Promise((resolve) => finish.push(resolve)) });

  await userEvent.upload(chooser(), [photo("front.jpg"), photo("back.png", "image/png")]);

  expect(await screen.findByRole("progressbar", { name: "جارٍ رفع front.jpg" })).toBeVisible();
  expect(screen.getByRole("progressbar", { name: "جارٍ رفع back.png" })).toBeVisible();
  await waitFor(() => expect(requests).toHaveLength(1));
  expect(new URL(requests[0]?.url ?? "").pathname).toBe("/api/v1/admin/products/9/images");
  expect(await requests[0]?.text()).toMatch(/name="files"\s+front\.jpg/);

  finish[0]?.(Response.json(view([picture(1)])));
  await waitFor(() => expect(requests).toHaveLength(2));
  expect(screen.queryByRole("progressbar", { name: "جارٍ رفع front.jpg" })).not.toBeInTheDocument();
  finish[1]?.(Response.json(view([picture(1), picture(2)])));

  await waitFor(() => expect(onServerChange).toHaveBeenCalledTimes(2));
  expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  expect(screen.getAllByRole("listitem")).toHaveLength(2);
  expect(screen.getByText("صورتان")).toBeVisible();
});

it("refuses files it cannot take and says why, before sending anything", async () => {
  const requests = open({});

  // A dropped file, or "all files" in the picker, is not held back by `accept`.
  await userEvent
    .setup({ applyAccept: false })
    .upload(chooser(), [
      photo("kaftan-back.heic", "image/heic"),
      photo("huge.jpg", "image/jpeg", 11 * 1024 * 1024),
    ]);

  const alert = screen.getByRole("alert");
  expect(within(alert).getByText("لم يتم رفع ملفين")).toBeVisible();
  expect(alert).toHaveTextContent(`kaftan-back.heic: ${m.badType}`);
  expect(alert).toHaveTextContent(`huge.jpg: ${m.tooBig}`);
  expect(requests).toHaveLength(0);
});

it("explains what the server refused", async () => {
  open({
    answer: () =>
      Response.json(
        { title: "x", status: 422, code: "IMAGE_INVALID", traceId: "t" },
        { status: 422 },
      ),
  });

  await userEvent.upload(chooser(), [photo("renamed.jpg")]);

  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(`renamed.jpg: ${errors.IMAGE_INVALID}`),
  );
});

it("marks the cover and the hover picture", () => {
  open({ start: [picture(1), picture(2), picture(3)] });

  const [first, second, third] = screen.getAllByRole("listitem") as HTMLElement[];
  expect(within(first as HTMLElement).getByText(m.cover)).toBeVisible();
  expect(within(second as HTMLElement).getByText(m.hover)).toBeVisible();
  expect(within(third as HTMLElement).queryByText(m.hover)).not.toBeInTheDocument();
  expect(first?.querySelector("img")?.getAttribute("src")).toBe("https://cdn.test/p/1-320.webp");
});

it("links a picture to a colour and describes it in both languages", async () => {
  open({ start: [picture(1), picture(2)] });

  await userEvent.click(screen.getByRole("button", { name: "تعديل الصورة ٢، صورة التمرير" }));
  await userEvent.selectOptions(screen.getByLabelText("لون الصورة ٢"), "1");
  await userEvent.type(screen.getByLabelText(m.altEn), "Side");

  expect(screen.getByLabelText(m.altEn)).toHaveAttribute("dir", "ltr");
  expect(onChange.mock.lastCall?.[0][1]).toMatchObject({ id: 2, colorId: 1, altEn: "Side" });
  expect(within(screen.getAllByRole("listitem")[1] as HTMLElement).getByText("أسود")).toBeVisible();
});

it("deletes a picture once she confirms", async () => {
  const requests = open({
    start: [picture(1), picture(2)],
    answer: () => Response.json(view([picture(2)])),
  });

  await userEvent.click(screen.getByRole("button", { name: "حذف الصورة ١" }));
  expect(requests).toHaveLength(0);
  await userEvent.click(screen.getByRole("button", { name: m.removeConfirm }));

  await waitFor(() => expect(onServerChange).toHaveBeenCalled());
  expect(requests[0]?.method).toBe("DELETE");
  expect(new URL(requests[0]?.url ?? "").pathname).toBe("/api/v1/admin/products/9/images/1");
  expect(screen.getAllByRole("listitem")).toHaveLength(1);
});

it("only shows the pictures to an admin who may not change them", async () => {
  open({ start: [picture(1)], readOnly: true });

  expect(screen.queryByLabelText(m.choose)).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "حذف الصورة ١" })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "تعديل الصورة ١، الغلاف" }));
  expect(screen.getByLabelText(m.altAr)).toHaveAttribute("readonly");
  expect(screen.getByLabelText("لون الصورة ١")).toBeDisabled();
});
