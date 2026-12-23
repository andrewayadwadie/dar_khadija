import { Phone } from "@dar-khadija/i18n";
import { useTranslations } from "next-intl";
import { Fragment } from "react";
import type { Address } from "@/lib/auth/useAddresses";

type Optional =
  "street" | "building" | "city" | "floor" | "apartment" | "area" | "landmark" | "extraPhone";
type Parts = Pick<Address, "governorate"> & { [Part in Optional]?: string | null };

/** Where an address is, line by line. */
export function AddressLines({ address }: { address: Parts }) {
  const t = useTranslations("storefront.account.addresses");
  const { building, floor, apartment } = address;

  return (
    <>
      <Line
        parts={[
          address.street,
          building && t("building", { value: building }),
          floor && t("floor", { value: floor }),
          apartment && t("apartment", { value: apartment }),
        ]}
      />
      <Line parts={[address.area, address.city, address.governorate]} />
      {address.landmark && (
        <p className="text-ink-muted">
          <bdi>{address.landmark}</bdi>
        </p>
      )}
      {address.extraPhone && (
        <p>
          <Phone>{address.extraPhone}</Phone>
        </p>
      )}
    </>
  );
}

/** What she typed can be in either language, so every part keeps its own direction. */
function Line({ parts }: { parts: (string | null | undefined)[] }) {
  const t = useTranslations("storefront.account.addresses");
  return (
    <p>
      {parts
        .filter((part) => part)
        .map((part, index) => (
          <Fragment key={index}>
            {index > 0 && t("separator")}
            <bdi>{part}</bdi>
          </Fragment>
        ))}
    </p>
  );
}
