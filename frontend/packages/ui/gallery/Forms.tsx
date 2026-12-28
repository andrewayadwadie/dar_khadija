"use client";

import { useState } from "react";
import {
  AccountNav,
  Badge,
  Breadcrumbs,
  Button,
  Checkbox,
  Chip,
  ChipLink,
  ChoiceCard,
  CodeInput,
  ColorSwatches,
  DateOfBirthField,
  Menu,
  PhoneField,
  type PickerItem,
  QuantityStepper,
  SearchPicker,
  SegmentedControl,
  Select,
  SizePicker,
  StarInput,
  Switch,
  Tabs,
  TextField,
} from "../src";
import { Example, Group, row, useSample } from "./Example";

const fields = "grid gap-5 md:grid-cols-2";

export function Forms() {
  const text = useSample();

  return (
    <Group title={text.groups.forms}>
      <Example name="TextField" className={fields}>
        <TextField label={text.name} hint={text.nameHint} iconStart="user" autoComplete="off" />
        <TextField
          label={text.phone}
          type="tel"
          defaultValue="0100"
          error={text.phoneError}
          autoComplete="off"
        />
        <TextField label={text.searchLabel} placeholder={text.seeNew} iconStart="search" />
        <TextField label={text.disabled} disabled />
      </Example>
      <Example name="PhoneField" className={fields}>
        <SamplePhone label={text.phone} />
        <SamplePhone label={text.phone} error={text.phoneError} />
      </Example>
      <Example name="DateOfBirthField" className={fields}>
        <SampleBirth value="2000-02-29" />
        <SampleBirth value="" error={text.birthError} />
      </Example>
      <Example name="SegmentedControl" className={fields}>
        <SampleGender label={text.gender} options={text.genders} value="0" />
        <SampleGender label={text.gender} options={text.genders} error={text.genderError} />
      </Example>
      <Example name="StarInput" className={fields}>
        <SampleStars value={4} />
        <SampleStars error={text.stars.error} />
      </Example>
      <Example name="ChoiceCard">
        <SampleChoice {...text.choices} />
      </Example>
      <Example name="Select" className={fields}>
        <Select
          label={text.governorate}
          placeholder={text.governorateEmpty}
          options={text.governorates}
        />
        <Select
          label={text.governorate}
          options={text.governorates}
          error={text.governorateEmpty}
        />
      </Example>
      <Example name="SearchPicker" className={fields}>
        <SamplePicker />
        <SamplePicker error={text.picker.error} chosen={0} />
      </Example>
      <Example name="Checkbox" className="grid justify-items-start gap-3">
        <Checkbox label={text.saveAddress} description={text.saveAddressHint} defaultChecked />
        <Checkbox label={text.seeNew} />
        <Checkbox label={text.saveAddress} error={text.saveAddressError} />
        <Checkbox label={text.disabled} disabled />
      </Example>
      <Example name="Switch" className="grid gap-4">
        <Switch label={text.saveAddress} description={text.saveAddressHint} defaultChecked />
        <Switch label={text.seeNew} />
      </Example>
      <Example name="CodeInput" className="max-w-drawer">
        <SampleCode label={text.code} />
      </Example>
      <Example name="QuantityStepper" className={row}>
        <QuantityStepper defaultValue={2} />
        <QuantityStepper size="sm" />
      </Example>
      <Example name="SizePicker" className="grid gap-6">
        <SizePicker
          label={text.size}
          sizes={["S", "M", "L", { label: "XL", disabled: true }]}
          defaultValue="M"
          action={
            <Button variant="link" href="#">
              {text.sizeGuide}
            </Button>
          }
        />
        {/* Where she can wait for a sold-out one, as on the product page. */}
        <SizePicker
          label={text.size}
          soldOutLabel={text.soldOut}
          sizes={["S", { label: "M", soldOut: true }, { label: "L", soldOut: true }]}
          defaultValue="M"
        />
      </Example>
      <Example name="ColorSwatches" className="grid gap-6">
        <ColorSwatches label={text.color} colors={text.colors} />
        <ColorSwatches colors={text.colors} size="sm" />
        <ColorSwatches
          label={text.color}
          soldOutLabel={text.soldOut}
          colors={text.colors.map((color, index) => ({ ...color, soldOut: index > 1 }))}
        />
      </Example>
      <Example name="Chip" className={row}>
        {text.filters.map((filter) => (
          <ToggleChip key={filter} label={filter} />
        ))}
        <RemovableChip label={text.applied} />
      </Example>
      <Example name="ChipLink" className={row}>
        {text.filters.map((filter, index) => (
          <ChipLink key={filter} href="#ChipLink" current={index === 0} prefetch={false}>
            {filter}
          </ChipLink>
        ))}
      </Example>
    </Group>
  );
}

function SampleCode({ label }: { label: string }) {
  const [code, setCode] = useState("4829");
  return <CodeInput label={label} value={code} onChange={setCode} autoComplete="off" />;
}

function SamplePhone(props: { label: string; error?: string }) {
  const [phone, setPhone] = useState("");
  return <PhoneField {...props} value={phone} onChange={setPhone} autoComplete="off" />;
}

function SampleBirth({ value, error }: { value: string; error?: string }) {
  const [date, setDate] = useState(value);
  return <DateOfBirthField value={date} onChange={setDate} error={error} />;
}

function SampleGender({
  options,
  value = "",
  ...props
}: {
  label: string;
  options: string[];
  value?: string;
  error?: string;
}) {
  const [gender, setGender] = useState(value);
  return (
    <SegmentedControl
      {...props}
      options={options.map((label, index) => ({ value: String(index), label }))}
      value={gender}
      onChange={setGender}
    />
  );
}

function SampleStars({ value = 0, error }: { value?: number; error?: string }) {
  const { label, names } = useSample().stars;
  const [stars, setStars] = useState(value);
  return <StarInput label={label} names={names} value={stars} onChange={setStars} error={error} />;
}

function SampleChoice({
  label,
  badge,
  options,
}: {
  label: string;
  badge: string;
  options: { name: string; about: string; off?: string }[];
}) {
  const [chosen, setChosen] = useState("0");
  return (
    <div role="radiogroup" aria-label={label} className="grid gap-3">
      {options.map(({ name, about, off }, index) => (
        <ChoiceCard
          key={name}
          name="sample-choice"
          value={String(index)}
          checked={chosen === String(index)}
          onChoose={() => setChosen(String(index))}
          label={name}
          badge={index === 0 && <Badge tone="brand">{badge}</Badge>}
          offBecause={off}
        >
          {about}
        </ChoiceCard>
      ))}
    </div>
  );
}

/** Finds the sample products by a part of their name. */
function SamplePicker({ chosen: count = 2, error }: { chosen?: number; error?: string }) {
  const { products, picker } = useSample();
  const all: PickerItem[] = products.map(({ name, category }, id) => ({
    id,
    label: name,
    detail: category,
  }));
  const [chosen, setChosen] = useState(all.slice(0, count));
  const [text, setText] = useState("");
  return (
    <SearchPicker
      label={picker.label}
      placeholder={picker.placeholder}
      error={error}
      chosen={chosen}
      onChange={setChosen}
      onSearch={setText}
      results={all.filter(({ label }) => label.toLowerCase().includes(text.toLowerCase()))}
      max={12}
    />
  );
}

function ToggleChip({ label }: { label: string }) {
  const [on, setOn] = useState(false);
  return (
    <Chip selected={on} onClick={() => setOn(!on)}>
      {label}
    </Chip>
  );
}

function RemovableChip({ label }: { label: string }) {
  const [shown, setShown] = useState(true);
  return shown && <Chip onRemove={() => setShown(false)}>{label}</Chip>;
}

export function Navigation() {
  const text = useSample();

  return (
    <Group title={text.groups.navigation}>
      <Example name="Tabs">
        <Tabs tabs={text.tabs} />
      </Example>
      <Example name="AccountNav">
        <AccountNav
          label={text.account.label}
          links={[
            { label: text.account.profile, href: "#profile", icon: "user", active: true },
            { label: text.account.orders, href: "#orders", icon: "bag" },
            { label: text.account.favourites, href: "#favourites", icon: "heart" },
          ]}
        >
          <Button variant="ghost" iconStart="logout">
            {text.account.logout}
          </Button>
        </AccountNav>
      </Example>
      <Example name="Menu">
        <Menu
          trigger={text.seeAll}
          className="rounded-pill border-[1.5px] border-line-strong px-4 py-2 text-label"
          items={[
            { label: text.seeNew, icon: "star", href: "#" },
            { label: text.modalTitle, icon: "trash", tone: "danger" },
          ]}
        />
      </Example>
      <Example name="Breadcrumbs">
        <Breadcrumbs
          items={[
            { label: text.nav[0] ?? "", href: "#" },
            { label: text.nav[1] ?? "", href: "#" },
            { label: text.products[0]?.name ?? "" },
          ]}
        />
      </Example>
    </Group>
  );
}
