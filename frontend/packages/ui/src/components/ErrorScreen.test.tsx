import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { ErrorScreen } from "./ErrorScreen";

it("tells what to do, takes the focus, and can load the page again", async () => {
  const onRetry = vi.fn();
  render(
    <ErrorScreen
      title="حدث خطأ غير متوقع"
      text="حاولي مرة أخرى."
      retryLabel="إعادة المحاولة"
      onRetry={onRetry}
      homeLabel="الرجوع للرئيسية"
      homeHref="/ar"
    />,
  );

  expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
  await userEvent.tab();
  expect(screen.getByRole("button", { name: "إعادة المحاولة" })).toHaveFocus();
  await userEvent.keyboard("{Enter}");
  expect(onRetry).toHaveBeenCalledOnce();
  await userEvent.tab();
  expect(screen.getByRole("link", { name: "الرجوع للرئيسية" })).toHaveFocus();
});
