import { ApiProvider } from "@dar-khadija/api-client";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import messages from "../../../packages/i18n/src/messages/ar.json";
import { ImageField } from "./ImageField";

const { image, errors } = messages.dashboard;
const stored = "https://cdn.example.com/uploads/a.webp";
const photo = new File(["photo"], "photo.jpg", { type: "image/jpeg" });
const onChange = vi.fn();

/** Vitest cannot read the bytes of jsdom's files, so only the name of the file is sent. */
class NamesOnly extends FormData {
  override append(name: string, value: string | Blob) {
    super.append(name, value instanceof File ? value.name : String(value));
  }
}

beforeEach(() => {
  vi.stubGlobal("FormData", NamesOnly);
  onChange.mockReset();
  URL.createObjectURL = vi.fn(() => "blob:preview");
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => vi.unstubAllGlobals());

function Example({ start }: { start: string | null }) {
  const [value, setValue] = useState(start);
  return (
    <ImageField
      label="صورة الصفحة"
      value={value}
      onChange={(url) => {
        onChange(url);
        setValue(url);
      }}
    />
  );
}

function open(start: string | null, answer: () => Promise<Response> | Response) {
  const requests: Request[] = [];
  const { container } = render(
    <NextIntlClientProvider locale="ar" messages={messages}>
      <ApiProvider
        baseUrl="https://api.test"
        fetch={async (request) => {
          requests.push(request);
          return answer();
        }}
      >
        <Example start={start} />
      </ApiProvider>
    </NextIntlClientProvider>,
  );
  return { requests, picture: () => container.querySelector("img")?.getAttribute("src") };
}

const input = (action: string) => screen.getByLabelText<HTMLInputElement>(`${action}: صورة الصفحة`);

it("uploads the chosen picture, with a preview and progress meanwhile", async () => {
  let finish: (answer: Response) => void = () => {};
  const { requests, picture } = open(
    null,
    () => new Promise<Response>((resolve) => (finish = resolve)),
  );
  expect(picture()).toBeUndefined();
  expect(screen.getByText(image.empty)).toBeVisible();

  await userEvent.upload(input(image.choose), photo);

  expect(await screen.findByRole("progressbar", { name: image.uploading })).toBeVisible();
  expect(picture()).toBe("blob:preview");
  await waitFor(() => expect(requests).toHaveLength(1));
  const request = requests[0] as Request;
  expect(new URL(request.url).pathname).toBe("/api/v1/admin/uploads/images");
  expect(request.headers.get("content-type")).toMatch(/^multipart\/form-data; boundary=/);
  expect(await request.text()).toMatch(/name="file"\s+photo\.jpg/);
  expect(onChange).not.toHaveBeenCalled();

  finish(Response.json({ url: stored, width: 800, height: 600 }));
  await waitFor(() => expect(picture()).toBe(stored));
  expect(onChange.mock.calls).toEqual([[stored]]);
  expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:preview");
});

it("replaces a picture", async () => {
  const { picture } = open(stored, () =>
    Response.json({ url: "https://cdn.example.com/uploads/b.webp", width: 1, height: 1 }),
  );

  await userEvent.upload(input(image.replace), photo);

  await waitFor(() => expect(picture()).toBe("https://cdn.example.com/uploads/b.webp"));
});

it("takes a picture dropped on the frame", async () => {
  const { picture } = open(null, () => Response.json({ url: stored, width: 1, height: 1 }));

  fireEvent.drop(screen.getByText(image.empty), { dataTransfer: { files: [photo] } });

  await waitFor(() => expect(picture()).toBe(stored));
});

it("removes a picture and leaves the focus on the field", async () => {
  const { picture } = open(stored, () => Response.error());

  await userEvent.click(screen.getByRole("button", { name: image.remove }));

  expect(onChange.mock.calls).toEqual([[null]]);
  expect(picture()).toBeUndefined();
  expect(input(image.choose)).toHaveFocus();
});

it.each([
  "IMAGE_TOO_LARGE",
  "IMAGE_TOO_MANY_PIXELS",
  "IMAGE_TYPE_NOT_SUPPORTED",
  "IMAGE_DAMAGED",
] as const)("explains %s and keeps the old picture", async (code) => {
  const { picture } = open(stored, () =>
    Response.json({ title: code, status: 400, code, traceId: "1" }, { status: 400 }),
  );

  await userEvent.upload(input(image.replace), photo);

  expect(await screen.findByRole("alert")).toHaveTextContent(errors[code]);
  expect(input(image.replace)).toHaveAccessibleDescription(errors[code]);
  expect(picture()).toBe(stored);
  expect(onChange).not.toHaveBeenCalled();
});
