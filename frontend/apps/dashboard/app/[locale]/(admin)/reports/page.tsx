import { redirect } from "next/navigation";
import { periodPath, readPeriod } from "@/lib/period";

export default async function ReportsIndex({
  params,
  searchParams,
}: PageProps<"/[locale]/reports">) {
  const { locale } = await params;
  const query = await searchParams;
  const period = readPeriod({ get: (key) => (typeof query[key] === "string" ? query[key] : null) });
  redirect(periodPath(`/${locale}/reports/sales`, period));
}
