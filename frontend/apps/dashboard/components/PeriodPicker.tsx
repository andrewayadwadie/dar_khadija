"use client";

import { Chip } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { startTransition, useOptimistic, useState } from "react";
import { type Period, periodChoices, periodPath, daysProblem, readPeriod } from "@/lib/period";
import { DateRange } from "./DateRange";

/** The period in the address, which every card and report of the page is about. */
export const usePeriod = () => readPeriod(useSearchParams());

/** Changes the period of the page. It is in the address, so it survives a reload. */
export function PeriodPicker() {
  const t = useTranslations("dashboard.period");
  const router = useRouter();
  const path = usePathname();
  const period = usePeriod();
  // What she chose shows at once, while the address is on its way.
  const [chosen, choose] = useOptimistic(period);
  /** She pressed "chosen dates" and has not sent any. */
  const [choosing, setChoosing] = useState(false);
  const isCustom = choosing || chosen.period === "Custom";

  const go = (next: Period) =>
    startTransition(() => {
      choose(next);
      setChoosing(false);
      router.push(periodPath(path, next), { scroll: false });
    });

  return (
    <div className="grid gap-3">
      <div role="group" aria-label={t("label")} className="flex flex-wrap gap-2">
        {periodChoices.map((choice) => (
          <Chip
            key={choice}
            selected={choice === "Custom" ? isCustom : !isCustom && chosen.period === choice}
            onClick={() => (choice === "Custom" ? setChoosing(true) : go({ period: choice }))}
          >
            {t(`choices.${choice}`)}
          </Chip>
        ))}
      </div>
      {isCustom && (
        <DateRange
          // The key empties the fields into the new days, also when she goes back.
          key={`${chosen.from}/${chosen.to}`}
          label={t("choices.Custom")}
          days={chosen}
          check={daysProblem}
          onApply={(days) => go({ period: "Custom", ...days })}
        />
      )}
    </div>
  );
}
