import { formatPhone } from "@dar-khadija/i18n";
import { Stagger, StaggerItem } from "@dar-khadija/motion";
import { Button, SocialLinks, whatsAppLink } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { PublicSettings } from "@/lib/api";

export type ContactSettings = Pick<
  PublicSettings,
  "whatsApp" | "phones" | "address" | "mapUrl" | "workingHours" | "socialLinks"
>;

/** Without any of them the form stands alone. */
export const hasContactDetails = ({
  whatsApp,
  phones,
  address,
  mapUrl,
  workingHours,
  socialLinks,
}: ContactSettings) =>
  Boolean(whatsApp || phones.length || address || mapUrl || workingHours || socialLinks.length);

/** Every way to reach the shop (014 FR-001), from the settings. What is not set is left out with its heading. */
export function ContactDetails({ settings }: { settings: ContactSettings }) {
  const t = useTranslations("storefront.contact");
  const { whatsApp, phones, address, mapUrl, workingHours, socialLinks } = settings;

  return (
    <Stagger className="grid grid-cols-1 content-start gap-7">
      {whatsApp && (
        <StaggerItem>
          {/* The form has the one primary button of the page. */}
          <Button
            variant="outline"
            size="lg"
            iconStart="whatsapp"
            href={whatsAppLink(whatsApp, t("greeting"))}
            newTab
            className="max-sm:flex max-sm:w-full"
          >
            {t("whatsApp")}
          </Button>
        </StaggerItem>
      )}
      {phones.length > 0 && (
        <Part title={t("phone")}>
          <ul className="grid gap-1">
            {phones.map(({ label, number }) => (
              <li key={number}>
                {label}:{" "}
                <a href={`tel:${number}`} dir="ltr" className={`inline-block py-0.5 ${link}`}>
                  {formatPhone(number)}
                </a>
              </li>
            ))}
          </ul>
        </Part>
      )}
      {(address || mapUrl) && (
        <Part title={t("address")}>
          {address && <p>{address}</p>}
          {mapUrl && (
            <a href={mapUrl} target="_blank" rel="noopener noreferrer" className={link}>
              {t("openMap")}
            </a>
          )}
        </Part>
      )}
      {workingHours && (
        <Part title={t("hours")}>
          <p>{workingHours}</p>
        </Part>
      )}
      {socialLinks.length > 0 && (
        <Part title={t("social")}>
          <SocialLinks links={socialLinks} />
        </Part>
      )}
    </Stagger>
  );
}

const link = "text-accent-text underline underline-offset-4";

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <StaggerItem className="grid min-w-0 justify-items-start gap-2 text-body wrap-anywhere text-ink">
      <h2 className="text-title font-semibold text-ink-heading">{title}</h2>
      {children}
    </StaggerItem>
  );
}
