"use client";

import { type ComponentProps, useState } from "react";
import logoFull from "../brand/logo-full-on-pattern.png";
import logoOutlined from "../brand/logo-full-outlined.png";
import logoMark from "../brand/logo-mark-on-white.png";
import pattern from "../brand/pattern-background.png";
import {
  Accordion,
  Button,
  BarChart,
  CartItem,
  Chip,
  DataTable,
  type DataTableColumn,
  Drawer,
  FreeShippingProgress,
  Icon,
  IconButton,
  OrderSummary,
  Price,
  PriceRange,
  ProductCard,
  type ProductCardImage,
  ProductGallery,
  RatingBars,
  SizeGuideTable,
  StatTile,
  StickyActionBar,
  SuggestionsList,
  TextField,
  useLocale,
} from "../src";
import { ProductLightbox } from "../src/components/ProductLightbox";
import { Example, Group, useSample } from "./Example";
import { sampleVideo } from "./sample-data";

interface Sale {
  product: string;
  sold: number;
  revenue: number;
}

function SampleCard({ wished = false, ...props }: ComponentProps<typeof ProductCard>) {
  const [favorite, setFavorite] = useState(wished);
  const [added, setAdded] = useState(0);
  const { t, num } = useLocale();
  return (
    <ProductCard
      {...props}
      wished={favorite}
      onWish={setFavorite}
      onAdd={() => setAdded(added + 1)}
      addLabel={added ? `${t("addToBag")} (${num(added)})` : undefined}
    />
  );
}

function SampleLightbox({ images }: { images: { src: string; alt: string }[] }) {
  const text = useSample();
  const { dir, t } = useLocale();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        {text.productGallery.openLightbox}
      </Button>
      <ProductLightbox
        open={open}
        index={0}
        slides={images}
        dir={dir}
        labels={{
          viewer: t("imageViewer"),
          close: t("close"),
          previous: t("previous"),
          next: t("next"),
          zoomIn: t("zoomIn"),
          zoomOut: t("zoomOut"),
        }}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

function SampleSizeGuide() {
  const { guide } = useSample();
  const { t } = useLocale();
  const [open, setOpen] = useState(false);

  return (
    <>
      <Accordion items={[{ id: "details", label: guide.details, content: guide.description }]} />
      <Button variant="link" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {guide.action}
      </Button>
      <Drawer open={open} onClose={() => setOpen(false)} label={guide.action}>
        <div className="grid min-w-0 gap-4 p-5">
          <header className="flex items-center justify-between gap-3">
            <h2 className="text-heading-3 text-ink-heading">{guide.title}</h2>
            <IconButton icon="close" label={t("close")} onClick={() => setOpen(false)} />
          </header>
          <SizeGuideTable
            title={guide.title}
            columns={guide.columns}
            rows={[
              ["S", "86", "68", "94"],
              ["M", "90", "72", "98"],
            ]}
          />
          <p className="text-body-sm text-ink-muted">{guide.notes}</p>
        </div>
      </Drawer>
    </>
  );
}

/** The phone's sticky Add to bag. Fixed at the foot of the screen, so the example opens it on demand. */
function SampleStickyBar() {
  const { stickyBar } = useSample();
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" aria-pressed={open} onClick={() => setOpen(!open)}>
        {open ? stickyBar.hide : stickyBar.show}
      </Button>
      <StickyActionBar open={open} label={stickyBar.label}>
        <div className="shrink-0">
          <Price amount={1295} compareAt={1650} />
        </div>
        <div className="min-w-0 flex-1">
          <Button block size="lg" iconStart="bag">
            {t("addToBag")}
          </Button>
        </div>
      </StickyActionBar>
    </>
  );
}

/** The second row is the one the arrow keys are on. */
function SampleSuggestions() {
  const { suggestions, products } = useSample();
  const categories = {
    id: "categories",
    label: suggestions.categories,
    items: [{ id: "category", label: suggestions.category, href: "#" }],
  };
  return (
    <>
      <SuggestionsList
        id="sample-suggestions"
        label={suggestions.label}
        activeId="product-1"
        groups={[
          {
            id: "products",
            label: suggestions.products,
            items: products.slice(0, 2).map((product, index) => ({
              id: `product-${index}`,
              label: product.name,
              href: "#",
              image: null,
              price: 1295,
              compareAt: index === 0 ? 1650 : undefined,
            })),
          },
          categories,
        ]}
      />
      <SuggestionsList
        id="sample-suggestions-none"
        label={suggestions.label}
        empty={<p className="px-2">{suggestions.none}</p>}
        groups={[categories]}
      />
      <SuggestionsList id="sample-loading" label={suggestions.label} groups={[]} loading />
    </>
  );
}

function SamplePriceRange() {
  const { priceRange } = useSample();
  const [value, setValue] = useState<[number, number]>([600, 1800]);
  return (
    <PriceRange
      min={350}
      max={2400}
      value={value}
      onChange={setValue}
      label={priceRange.label}
      minLabel={priceRange.min}
      maxLabel={priceRange.max}
    />
  );
}

export function Shop({ productCardImages }: { productCardImages?: ProductCardImage[] }) {
  const text = useSample();
  const { lang, num, money } = useLocale();
  const percent = (value: number) => num(value, { style: "percent", signDisplay: "exceptZero" });
  const [dress, abaya, bag, evening] = text.products.map((product) => ({ ...product, href: "#" }));
  if (!dress || !abaya || !bag || !evening) return null;

  const sales: Sale[] = [
    { product: evening.name, sold: 48, revenue: 115200 },
    { product: dress.name, sold: 41, revenue: 53095 },
  ];
  const columns: DataTableColumn<Sale>[] = [
    { id: "product", header: text.table.product, cell: (sale) => sale.product },
    { id: "sold", header: text.table.sold, cell: (sale) => num(sale.sold) },
    { id: "revenue", header: text.table.revenue, cell: (sale) => money(sale.revenue) },
  ];
  const table = { columns, rowKey: (sale: Sale) => sale.product, empty: text.table.empty };
  const galleryImages = [pattern, logoMark, logoFull, logoOutlined].map((url, index) => ({
    url,
    alt: text.productGallery.alts[index] ?? "",
  }));

  return (
    <Group title={text.groups.shop}>
      <Example
        name="ProductCard"
        className="grid grid-cols-2 gap-4 md:grid-cols-3 md:gap-6 lg:grid-cols-4"
      >
        <SampleCard
          {...dress}
          price={1295}
          images={productCardImages}
          compareAt={1650}
          badges={[
            { tone: "sale", label: text.badges.sale },
            { tone: "new", label: text.badges.new },
          ]}
          rating={{ value: 4.5, count: 38 }}
          colors={text.colors}
        />
        <SampleCard {...abaya} price={1850} images={[{ url: pattern, alt: "" }]} wished />
        <SampleCard
          {...bag}
          price={890}
          badges={[
            { tone: "warning", label: text.badges.warning },
            { tone: "hot", label: text.badges.hot },
          ]}
        />
        <SampleCard {...evening} price={2400} soldOut />
      </Example>
      <Example name="ProductGallery" className="max-w-[40rem]">
        <ProductGallery
          images={galleryImages}
          video={sampleVideo}
          sizes="(min-width: 768px) 40rem, 100vw"
        />
      </Example>
      <Example name="ProductLightbox">
        <SampleLightbox
          images={galleryImages.map((image) => ({ src: image.url.src, alt: image.alt }))}
        />
      </Example>
      <Example name="Accordion and SizeGuideTable" className="grid max-w-drawer gap-4">
        <SampleSizeGuide />
      </Example>
      <Example name="StickyActionBar">
        <SampleStickyBar />
      </Example>
      <Example name="SuggestionsList" className="grid gap-6 md:grid-cols-3">
        <SampleSuggestions />
      </Example>
      <Example name="PriceRange" className="grid max-w-drawer">
        <SamplePriceRange />
      </Example>
      <Example name="RatingBars" className="grid gap-6 md:grid-cols-2">
        {[
          [1, 0, 3, 9, 25],
          [0, 0, 0, 0, 0],
        ].map((stars) => (
          <RatingBars
            key={stars.join()}
            stars={stars}
            rowName={(value, count) => text.stars.row(num(value), num(count))}
            locale={lang}
          />
        ))}
      </Example>
      <Example name="CartItem">
        <CartItem {...dress} price={1295} compareAt={1650} variant={text.variant} />
        <CartItem {...bag} price={890} image={pattern} max={2} note={text.cartNote} />
        <CartItem {...dress} price={1295} variant={text.variant} quantity={2} busy />
        <CartItem {...dress} price={1100} variant={text.variant} note={text.cartChanged} />
        <CartItem {...bag} price={890} image={pattern} unavailable note={text.cartGone} />
        <CartItem {...dress} price={1295} variant={text.variant} quantity={2} readOnly />
      </Example>
      <Example name="OrderSummary" className="grid gap-6 md:grid-cols-2">
        <div className="max-w-drawer">
          <OrderSummary
            lines={[{ label: text.summary.subtotal, value: 2185 }]}
            promo={
              <Button variant="link" className="justify-self-start">
                {text.coupon.open}
              </Button>
            }
          />
        </div>
        <div className="max-w-drawer">
          <OrderSummary
            lines={[{ label: text.summary.subtotal, value: 2185 }]}
            promo={
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                <TextField
                  label={text.coupon.label}
                  dir="ltr"
                  defaultValue="EID2"
                  error={text.coupon.invalid}
                />
                <Button variant="secondary" className="mt-6.5 min-h-12">
                  {text.coupon.apply}
                </Button>
              </div>
            }
          />
        </div>
        <div className="max-w-drawer">
          <OrderSummary
            lines={[{ label: text.summary.subtotal, value: 900 }]}
            promo={
              <div className="grid gap-2">
                <Chip className="justify-self-start" onRemove={() => {}}>
                  <bdi dir="ltr">EID20</bdi>
                </Chip>
                <p className="flex items-center gap-1 text-body-sm text-warning">
                  <Icon name="alert" size={16} />
                  {text.coupon.waiting(money(100))}
                </p>
              </div>
            }
          />
        </div>
        <div className="max-w-drawer">
          <OrderSummary
            lines={[
              { label: text.summary.subtotal, value: 2185 },
              {
                key: "discount",
                label: (
                  <>
                    {text.summary.discount} (<bdi dir="ltr">EID20</bdi>)
                  </>
                ),
                value: -200,
                tone: "discount",
                appear: true,
              },
              { label: text.summary.delivery, value: text.summary.free, tone: "success" },
            ]}
            total={1985}
            onCheckout={() => {}}
            note={text.summaryNote}
            promo={
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <Chip onRemove={() => {}}>
                  <bdi dir="ltr">EID20</bdi>
                </Chip>
                <span className="text-body-sm text-ink-muted">{text.coupon.title}</span>
              </div>
            }
          />
        </div>
      </Example>
      <Example name="FreeShippingProgress" className="grid max-w-drawer gap-4">
        <FreeShippingProgress
          threshold={1500}
          remaining={200}
          label={text.shippingProgress.label}
          message={text.shippingProgress.remaining(money(200))}
        />
        <FreeShippingProgress
          threshold={1500}
          remaining={0}
          label={text.shippingProgress.label}
          message={text.shippingProgress.reached}
        />
      </Example>
      <Example name="DataTable" className="grid grid-cols-1 gap-6">
        <DataTable {...table} caption={text.table.caption} rows={sales} />
        <DataTable {...table} caption={text.table.empty} rows={[]} />
        <DataTable {...table} caption={text.table.loading} rows={[]} loading />
      </Example>
      <Example name="StatTile" className="grid grid-cols-1">
        <dl aria-label={text.figures.label} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatTile
            label={text.figures.delivered}
            value={money(18450)}
            change={{
              trend: "up",
              text: `${percent(0.12)} ${text.figures.rise.shown}`,
              spoken: text.figures.rise.spoken,
            }}
            note={text.figures.note}
          />
          <StatTile
            label={text.figures.average}
            value={money(1620)}
            change={{
              trend: "down",
              text: `${percent(-0.03)} ${text.figures.fall.shown}`,
              spoken: text.figures.fall.spoken,
            }}
          />
          <StatTile
            label={text.figures.orders}
            value={num(23)}
            change={{ trend: "none", text: text.figures.same }}
          />
          <StatTile label={text.figures.customers} change="pending" />
        </dl>
      </Example>
      <Example name="BarChart" className="grid grid-cols-1 gap-6">
        <BarChart
          label={text.chart.label}
          columns={[text.chart.columns[0] ?? "", text.chart.columns[1] ?? ""]}
          bars={[2, 5, 0, 12, 9, 4, 1].map((value, day) => ({
            id: String(day),
            label: text.chart.days[day] ?? "",
            value,
            text: num(value),
          }))}
          empty={text.chart.empty}
        />
        <BarChart
          label={text.chart.two.label}
          columns={[
            text.chart.two.columns[0] ?? "",
            text.chart.two.columns[1] ?? "",
            text.chart.two.columns[2] ?? "",
          ]}
          bars={[
            [3200, 0],
            [2400, 0],
            [4100, 350],
            [0, 0],
            [2900, 900],
            [1200, 1750],
            [400, 3100],
          ].map(([delivered = 0, expected = 0], day) => ({
            id: String(day),
            label: text.chart.days[day] ?? "",
            value: delivered,
            text: money(delivered),
            stacked: {
              value: expected,
              text: money(expected),
              total: money(delivered + expected),
            },
          }))}
          empty={text.chart.empty}
        />
        <BarChart
          label={text.chart.emptyLabel}
          columns={["", ""]}
          bars={[]}
          empty={text.chart.empty}
        />
      </Example>
    </Group>
  );
}
