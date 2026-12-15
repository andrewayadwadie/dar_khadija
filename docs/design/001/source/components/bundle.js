/* @ds-bundle: {"format":4,"namespace":"DarKhadija","components":[{"name":"LocaleProvider"},{"name":"LanguageSwitch"},{"name":"ThemeToggle"},{"name":"Button"},{"name":"IconButton"},{"name":"Icon"},{"name":"Badge"},{"name":"Price"},{"name":"Rating"},{"name":"TextField"},{"name":"Select"},{"name":"Checkbox"},{"name":"QuantityStepper"},{"name":"SizePicker"},{"name":"ColorSwatches"},{"name":"Chip"},{"name":"Tabs"},{"name":"Breadcrumbs"},{"name":"Alert"},{"name":"AnnouncementBar"},{"name":"Header"},{"name":"ProductCard"},{"name":"CartItem"},{"name":"OrderSummary"},{"name":"Footer"}]} */
(function () {
  var React = window.React;
  var h = React.createElement;
  var useState = React.useState, useEffect = React.useEffect, useContext = React.useContext;

  function cx() {
    var out = [];
    for (var i = 0; i < arguments.length; i++) if (arguments[i]) out.push(arguments[i]);
    return out.join(' ');
  }
  function omit(obj, keys) {
    var o = {};
    for (var k in obj) if (Object.prototype.hasOwnProperty.call(obj, k) && keys.indexOf(k) < 0) o[k] = obj[k];
    return o;
  }

  /* =========================================================
     Language: Arabic (RTL, default) and English (LTR)
     ========================================================= */
  var STRINGS = {
    ar: {
      brandName: 'دار خديجة', slogan: 'أناقة مُفصلة لكِ',
      addToBag: 'أضيفي إلى الحقيبة', buyNow: 'اشتري الآن', soldOut: 'نفدت الكمية',
      wishAdd: 'أضيفي للمفضلة', wishRemove: 'إزالة من المفضلة',
      menu: 'القائمة', search: 'بحث', searchPlaceholder: 'ابحثي عن فستان، حقيبة…', account: 'حسابي', wishlist: 'المفضلة', bag: 'الحقيبة',
      remove: 'إزالة', close: 'إغلاق', quantity: 'الكمية', decrease: 'إنقاص', increase: 'زيادة',
      orderSummary: 'ملخص الطلب', total: 'الإجمالي', checkout: 'إتمام الشراء', was: 'السعر السابق ', off: 'خصم ',
      breadcrumb: 'مسار التنقل', mainNav: 'الأقسام', colours: 'الألوان: ', listSep: '، ',
      themeToDark: 'التبديل إلى الوضع الداكن', themeToLight: 'التبديل إلى الوضع الفاتح',
      language: 'اللغة', otherLanguage: 'English', otherLanguageShort: 'EN', thisLanguageShort: 'ع',
      currency: 'ج.م', ratingOf: ' من ٥'
    },
    en: {
      brandName: 'Dar Khadija', slogan: 'Elegance tailored for you',
      addToBag: 'Add to bag', buyNow: 'Buy now', soldOut: 'Sold out',
      wishAdd: 'Add to wishlist', wishRemove: 'Remove from wishlist',
      menu: 'Menu', search: 'Search', searchPlaceholder: 'Search dresses, bags…', account: 'Account', wishlist: 'Wishlist', bag: 'Bag',
      remove: 'Remove', close: 'Close', quantity: 'Quantity', decrease: 'Decrease', increase: 'Increase',
      orderSummary: 'Order summary', total: 'Total', checkout: 'Checkout', was: 'Was ', off: '−',
      breadcrumb: 'Breadcrumb', mainNav: 'Main', colours: 'Colours: ', listSep: ', ',
      themeToDark: 'Switch to dark mode', themeToLight: 'Switch to light mode',
      language: 'Language', otherLanguage: 'العربية', otherLanguageShort: 'ع', thisLanguageShort: 'EN',
      currency: 'EGP', ratingOf: ' of 5'
    }
  };

  function docLang() {
    try { return (document.documentElement.getAttribute('lang') || 'ar').toLowerCase().indexOf('en') === 0 ? 'en' : 'ar'; } catch (e) { return 'ar'; }
  }
  function normLang(l) { return l && String(l).toLowerCase().indexOf('en') === 0 ? 'en' : 'ar'; }

  function makeLocale(lang, digits, setLocale) {
    lang = normLang(lang);
    var d = digits || (lang === 'ar' ? 'arab' : 'latn');
    var numberLocale = lang === 'ar' ? (d === 'latn' ? 'ar-EG-u-nu-latn' : 'ar-EG') : 'en-EG';
    var dict = STRINGS[lang];
    return {
      lang: lang, dir: lang === 'ar' ? 'rtl' : 'ltr', digits: d, numberLocale: numberLocale,
      t: function (k) { return dict[k] !== undefined ? dict[k] : k; },
      num: function (n, opts) { try { return new Intl.NumberFormat(numberLocale, opts || { maximumFractionDigits: 2 }).format(n); } catch (e) { return String(n); } },
      money: function (n, cur) { return this.num(n) + ' ' + (cur || dict.currency); },
      setLocale: setLocale || function () {}
    };
  }

  var LocaleContext = React.createContext(null);

  /* useLoc(propLocale): a component's locale prop wins, then the nearest LocaleProvider, then <html lang>. */
  function useLoc(propLocale) {
    var ctx = useContext(LocaleContext);
    if (propLocale) return makeLocale(propLocale, ctx && ctx.digits, ctx && ctx.setLocale);
    return ctx || makeLocale(docLang());
  }

  function applyDocumentLocale(lang) {
    try { var el = document.documentElement; el.setAttribute('lang', lang); el.setAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr'); } catch (e) {}
  }

  function LocaleProvider(props) {
    var s = useState(normLang(props.locale || props.defaultLocale || docLang()));
    var lang = props.locale ? normLang(props.locale) : s[0];
    function setLocale(next) {
      next = normLang(next);
      if (!props.locale) s[1](next);
      if (props.onLocaleChange) props.onLocaleChange(next);
    }
    var value = makeLocale(lang, props.digits, setLocale);
    useEffect(function () { if (props.syncDocument) applyDocumentLocale(lang); }, [lang, props.syncDocument]);
    return h(LocaleContext.Provider, { value: value },
      props.syncDocument ? props.children : h('div', { dir: value.dir, lang: lang, className: cx('dk-locale', props.className) }, props.children));
  }

  /* =========================================================
     Theme: light / dark / system, on <html data-theme>
     ========================================================= */
  var THEME_KEY = 'dk-theme';
  function systemTheme() { try { return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'; } catch (e) { return 'light'; } }
  function storedTheme() { try { return window.localStorage.getItem(THEME_KEY); } catch (e) { return null; } }
  var listeners = [];
  var theme = {
    /* the preference: 'light' | 'dark' | 'system' */
    preference: function () { var p = storedTheme(); return p === 'light' || p === 'dark' ? p : 'system'; },
    /* the theme in effect: 'light' | 'dark' */
    get: function () { try { var t = document.documentElement.getAttribute('data-theme'); if (t === 'light' || t === 'dark') return t; } catch (e) {} var p = theme.preference(); return p === 'system' ? systemTheme() : p; },
    set: function (mode) {
      try { if (mode === 'system') window.localStorage.removeItem(THEME_KEY); else window.localStorage.setItem(THEME_KEY, mode); } catch (e) {}
      var eff = mode === 'system' ? systemTheme() : mode;
      try { document.documentElement.setAttribute('data-theme', eff); document.documentElement.style.colorScheme = eff; } catch (e) {}
      listeners.slice().forEach(function (fn) { fn(eff); });
      return eff;
    },
    /* call once on page load, before first paint if you can */
    init: function () {
      var eff = theme.set(theme.preference());
      try { window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function () { if (theme.preference() === 'system') theme.set('system'); }); } catch (e) {}
      return eff;
    },
    subscribe: function (fn) { listeners.push(fn); return function () { listeners = listeners.filter(function (f) { return f !== fn; }); }; }
  };
  function useTheme() {
    var s = useState(theme.get());
    useEffect(function () { return theme.subscribe(s[1]); }, []);
    return [s[0], function (m) { theme.set(m); }];
  }

  /* =========================================================
     Icons: 24px grid, 1.75 stroke, round caps
     ========================================================= */
  var PATHS = {
    bag: ['M6 8h12l-1 12H7L6 8z', 'M9 8V7a3 3 0 0 1 6 0v1'],
    heart: ['M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z'],
    search: ['M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z', 'M20 20l-4-4'],
    user: ['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M4 20a8 8 0 0 1 16 0'],
    menu: ['M4 7h16', 'M4 12h16', 'M4 17h16'],
    close: ['M6 6l12 12', 'M18 6L6 18'],
    plus: ['M12 5v14', 'M5 12h14'],
    minus: ['M5 12h14'],
    check: ['M5 12.5l4.5 4.5L19 7.5'],
    'chevron-down': ['M6 9l6 6 6-6'],
    'chevron-end': ['M9 6l6 6-6 6'],
    'arrow-end': ['M5 12h14', 'M13 6l6 6-6 6'],
    truck: ['M3 6h11v10H3z', 'M14 10h4l3 3v3h-7', 'M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z', 'M17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z'],
    trash: ['M5 7h14', 'M10 7V5h4v2', 'M7 7l1 13h8l1-13'],
    info: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M12 11v5', 'M12 8h.01'],
    alert: ['M12 4l9 16H3L12 4z', 'M12 10v4', 'M12 17h.01'],
    hanger: ['M12 7a2 2 0 1 1 2-2', 'M12 7v2', 'M12 9l9 7H3l9-7z'],
    filter: ['M4 6h16', 'M7 12h10', 'M10 18h4'],
    star: ['M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9L12 3.5z'],
    sun: ['M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M12 2.5v2', 'M12 19.5v2', 'M4.6 4.6l1.4 1.4', 'M18 18l1.4 1.4', 'M2.5 12h2', 'M19.5 12h2', 'M4.6 19.4L6 18', 'M18 6l1.4-1.4'],
    moon: ['M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z'],
    globe: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M3 12h18', 'M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z']
  };
  var FLIP = { 'chevron-end': 1, 'arrow-end': 1 };

  function Icon(props) {
    var name = props.name, size = props.size || 20;
    var d = PATHS[name] || [];
    return h('svg', {
      className: cx('dk-icon', FLIP[name] && 'dk-flip', props.className),
      width: size, height: size, viewBox: '0 0 24 24', fill: props.filled ? 'currentColor' : 'none',
      stroke: 'currentColor', strokeWidth: 1.75, strokeLinecap: 'round', strokeLinejoin: 'round',
      'aria-hidden': props.label ? undefined : 'true', role: props.label ? 'img' : undefined, 'aria-label': props.label
    }, d.map(function (p, i) { return h('path', { key: i, d: p }); }));
  }

  /* =========================================================
     Actions
     ========================================================= */
  function Button(props) {
    var variant = props.variant || 'primary', size = props.size || 'md';
    var Tag = props.href ? 'a' : 'button';
    var rest = omit(props, ['variant', 'size', 'block', 'loading', 'iconStart', 'iconEnd', 'children', 'className']);
    if (Tag === 'button' && !rest.type) rest.type = 'button';
    if (props.loading) { rest['aria-busy'] = 'true'; rest.disabled = true; }
    rest.className = cx('dk-btn', 'dk-btn-' + variant, 'dk-btn-' + size, props.block && 'dk-btn-block', props.loading && 'dk-btn-loading', props.className);
    var is = size === 'sm' ? 16 : 20;
    return h(Tag, rest,
      props.loading ? h('span', { className: 'dk-spinner', 'aria-hidden': 'true' }) : null,
      props.iconStart ? h(Icon, { name: props.iconStart, size: is }) : null,
      h('span', null, props.children),
      props.iconEnd ? h(Icon, { name: props.iconEnd, size: is }) : null);
  }

  function IconButton(props) {
    var rest = omit(props, ['icon', 'label', 'variant', 'size', 'count', 'active', 'className', 'locale']);
    rest.type = rest.type || 'button';
    rest['aria-label'] = props.label;
    rest.title = rest.title || props.label;
    if (props.active !== undefined) rest['aria-pressed'] = props.active ? 'true' : 'false';
    rest.className = cx('dk-iconbtn', 'dk-iconbtn-' + (props.variant || 'ghost'), 'dk-iconbtn-' + (props.size || 'md'), props.active && 'is-active', props.className);
    var L = useLoc(props.locale);
    return h('button', rest,
      h(Icon, { name: props.icon, size: props.size === 'sm' ? 18 : 22, filled: props.active && props.icon === 'heart' }),
      props.count ? h('span', { className: 'dk-count', 'aria-hidden': 'true' }, props.count > 99 ? L.num(99) + '+' : L.num(props.count)) : null);
  }

  /* LanguageSwitch: shows the OTHER language; segmented shows both */
  function LanguageSwitch(props) {
    var L = useLoc(props.locale);
    function go(next) {
      if (props.onChange) props.onChange(next); else L.setLocale(next);
      if (props.syncDocument) applyDocumentLocale(next);
    }
    var other = L.lang === 'ar' ? 'en' : 'ar';
    if (props.variant === 'segmented') {
      return h('div', { className: cx('dk-langseg', props.className), role: 'group', 'aria-label': L.t('language') },
        ['ar', 'en'].map(function (lg) {
          return h('button', { key: lg, type: 'button', lang: lg, 'aria-pressed': L.lang === lg ? 'true' : 'false', className: L.lang === lg ? 'is-active' : null, onClick: function () { go(lg); } },
            lg === 'ar' ? 'العربية' : 'English');
        }));
    }
    var compact = props.variant === 'compact';
    return h('button', {
      type: 'button', lang: other, className: cx('dk-langbtn', compact && 'dk-langbtn-compact', props.className),
      onClick: function () { go(other); }, 'aria-label': L.t('language') + ': ' + L.t('otherLanguage'), title: L.t('otherLanguage')
    }, h(Icon, { name: 'globe', size: 18 }), h('span', null, compact ? L.t('otherLanguageShort') : L.t('otherLanguage')));
  }

  /* ThemeToggle: flips light <-> dark on <html data-theme> and remembers it */
  function ThemeToggle(props) {
    var L = useLoc(props.locale);
    var th = useTheme();
    var current = props.value || th[0];
    var next = current === 'dark' ? 'light' : 'dark';
    return h(IconButton, {
      icon: current === 'dark' ? 'sun' : 'moon', variant: props.variant || 'ghost', size: props.size, className: cx('dk-themetoggle', props.className),
      label: current === 'dark' ? L.t('themeToLight') : L.t('themeToDark'),
      onClick: function () { if (props.onChange) props.onChange(next); else th[1](next); }
    });
  }

  /* =========================================================
     Display
     ========================================================= */
  function Badge(props) {
    return h('span', { className: cx('dk-badge', 'dk-badge-' + (props.tone || 'neutral'), props.className) }, props.children);
  }

  function Price(props) {
    var L = useLoc(props.locale);
    var size = props.size || 'md';
    var onSale = props.compareAt && props.compareAt > props.amount;
    var pct = onSale ? Math.round((1 - props.amount / props.compareAt) * 100) : 0;
    return h('span', { className: cx('dk-price', 'dk-price-' + size, onSale && 'is-sale', props.className) },
      h('span', { className: 'dk-price-now' }, L.money(props.amount, props.currency)),
      onSale ? h('s', { className: 'dk-price-was' }, h('span', { className: 'dk-sr' }, L.t('was')), L.money(props.compareAt, props.currency)) : null,
      onSale && props.showDiscount !== false ? h(Badge, { tone: 'sale' }, L.t('off') + L.num(pct / 100, { style: 'percent', maximumFractionDigits: 0 })) : null);
  }

  function Rating(props) {
    var L = useLoc(props.locale);
    var v = Math.max(0, Math.min(5, props.value || 0));
    var stars = [];
    for (var i = 1; i <= 5; i++) {
      var fill = v >= i ? 1 : (v > i - 1 ? v - (i - 1) : 0);
      stars.push(h('span', { key: i, className: 'dk-star' },
        h(Icon, { name: 'star', size: props.size || 16 }),
        h('span', { className: 'dk-star-fill', style: { width: (fill * 100) + '%' } }, h(Icon, { name: 'star', size: props.size || 16, filled: true }))));
    }
    return h('span', { className: 'dk-rating', role: 'img', 'aria-label': props.label || (L.num(v, { maximumFractionDigits: 1 }) + L.t('ratingOf')) },
      h('span', { className: 'dk-stars' }, stars),
      props.count !== undefined ? h('span', { className: 'dk-rating-count' }, '(' + L.num(props.count) + ')') : null);
  }

  /* =========================================================
     Forms
     ========================================================= */
  var uid = 0;
  function useId(given) {
    var s = useState(function () { uid += 1; return given || 'dk-f' + uid; });
    return s[0];
  }

  function Field(id, label, hint, error, control) {
    return h('div', { className: cx('dk-field', error && 'has-error') },
      label ? h('label', { className: 'dk-label', htmlFor: id }, label) : null,
      control,
      error ? h('p', { className: 'dk-field-msg dk-field-error', id: id + '-msg' }, h(Icon, { name: 'alert', size: 16 }), error)
        : hint ? h('p', { className: 'dk-field-msg', id: id + '-msg' }, hint) : null);
  }

  function TextField(props) {
    var id = useId(props.id);
    var rest = omit(props, ['label', 'hint', 'error', 'iconStart', 'className', 'id']);
    rest.id = id;
    rest.className = 'dk-input-el';
    /* emails, phones, URLs, codes are always typed left-to-right */
    if (!rest.dir && /^(email|tel|url|number|password)$/.test(rest.type || '')) rest.dir = 'ltr';
    if (props.error || props.hint) rest['aria-describedby'] = id + '-msg';
    if (props.error) rest['aria-invalid'] = 'true';
    return Field(id, props.label, props.hint, props.error,
      h('div', { className: cx('dk-input', props.iconStart && 'has-icon', props.className) },
        props.iconStart ? h(Icon, { name: props.iconStart, size: 20 }) : null,
        h('input', rest)));
  }

  function Select(props) {
    var id = useId(props.id);
    var rest = omit(props, ['label', 'hint', 'error', 'options', 'className', 'id', 'placeholder']);
    rest.id = id;
    rest.className = 'dk-select-el';
    if (props.error) rest['aria-invalid'] = 'true';
    var opts = (props.options || []).map(function (o) {
      var v = typeof o === 'string' ? o : o.value, l = typeof o === 'string' ? o : o.label;
      return h('option', { key: v, value: v }, l);
    });
    if (props.placeholder) opts.unshift(h('option', { key: '__ph', value: '', disabled: true }, props.placeholder));
    return Field(id, props.label, props.hint, props.error,
      h('div', { className: cx('dk-select', props.className) }, h('select', rest, opts), h(Icon, { name: 'chevron-down', size: 18 })));
  }

  function Checkbox(props) {
    var id = useId(props.id);
    var rest = omit(props, ['label', 'className', 'id', 'description']);
    rest.id = id; rest.type = 'checkbox';
    return h('label', { className: cx('dk-check', props.className), htmlFor: id },
      h('input', rest),
      h('span', { className: 'dk-check-box', 'aria-hidden': 'true' }, h(Icon, { name: 'check', size: 14 })),
      h('span', { className: 'dk-check-text' }, props.label, props.description ? h('small', null, props.description) : null));
  }

  function QuantityStepper(props) {
    var L = useLoc(props.locale);
    var min = props.min === undefined ? 1 : props.min, max = props.max === undefined ? 10 : props.max;
    var inner = useState(props.defaultValue || min);
    var val = props.value !== undefined ? props.value : inner[0];
    function set(n) { n = Math.max(min, Math.min(max, n)); if (props.value === undefined) inner[1](n); if (props.onChange) props.onChange(n); }
    return h('div', { className: cx('dk-stepper', props.size === 'sm' && 'dk-stepper-sm'), role: 'group', 'aria-label': props.label || L.t('quantity') },
      h('button', { type: 'button', onClick: function () { set(val - 1); }, disabled: val <= min, 'aria-label': L.t('decrease') }, h(Icon, { name: 'minus', size: 18 })),
      h('output', { 'aria-live': 'polite' }, L.num(val)),
      h('button', { type: 'button', onClick: function () { set(val + 1); }, disabled: val >= max, 'aria-label': L.t('increase') }, h(Icon, { name: 'plus', size: 18 })));
  }

  function SizePicker(props) {
    var inner = useState(props.defaultValue || null);
    var val = props.value !== undefined ? props.value : inner[0];
    return h('fieldset', { className: 'dk-picker' },
      props.label ? h('legend', { className: 'dk-label' }, props.label, val ? h('span', { className: 'dk-picker-val' }, ': ', h('bdi', null, val)) : null) : null,
      h('div', { className: 'dk-sizes' }, (props.sizes || []).map(function (s) {
        var lab = typeof s === 'string' ? s : s.label, dis = typeof s === 'string' ? false : !!s.disabled;
        return h('button', {
          key: lab, type: 'button', className: cx('dk-size', val === lab && 'is-selected'), disabled: dis, dir: 'ltr',
          'aria-pressed': val === lab ? 'true' : 'false',
          onClick: function () { if (props.value === undefined) inner[1](lab); if (props.onChange) props.onChange(lab); }
        }, lab);
      })),
      props.action ? h('div', { className: 'dk-picker-action' }, props.action) : null);
  }

  function ColorSwatches(props) {
    var inner = useState(props.defaultValue || (props.colors && props.colors[0] && props.colors[0].name));
    var val = props.value !== undefined ? props.value : inner[0];
    var cur = (props.colors || []).filter(function (c) { return c.name === val; })[0];
    return h('fieldset', { className: 'dk-picker' },
      props.label ? h('legend', { className: 'dk-label' }, props.label, cur ? h('span', { className: 'dk-picker-val' }, ': ' + cur.name) : null) : null,
      h('div', { className: cx('dk-swatches', props.size === 'sm' && 'dk-swatches-sm') }, (props.colors || []).map(function (c) {
        return h('button', {
          key: c.name, type: 'button', className: cx('dk-swatch', val === c.name && 'is-selected'), title: c.name, 'aria-label': c.name,
          'aria-pressed': val === c.name ? 'true' : 'false', disabled: c.disabled,
          onClick: function () { if (props.value === undefined) inner[1](c.name); if (props.onChange) props.onChange(c.name); }
        }, h('span', { style: { background: c.hex } }));
      })));
  }

  function Chip(props) {
    var L = useLoc(props.locale);
    var rest = omit(props, ['selected', 'onRemove', 'children', 'className', 'removeLabel', 'locale']);
    rest.type = 'button';
    if (props.onRemove) {
      return h('span', { className: cx('dk-chip', 'is-selected', 'has-remove', props.className) },
        h('span', null, props.children),
        h('button', { type: 'button', onClick: props.onRemove, 'aria-label': props.removeLabel || L.t('remove') }, h(Icon, { name: 'close', size: 14 })));
    }
    rest['aria-pressed'] = props.selected ? 'true' : 'false';
    rest.className = cx('dk-chip', props.selected && 'is-selected', props.className);
    return h('button', rest, props.selected ? h(Icon, { name: 'check', size: 16 }) : null, props.children);
  }

  /* =========================================================
     Navigation
     ========================================================= */
  function Tabs(props) {
    var inner = useState(props.defaultValue || (props.tabs && props.tabs[0] && props.tabs[0].id));
    var val = props.value !== undefined ? props.value : inner[0];
    var active = (props.tabs || []).filter(function (t) { return t.id === val; })[0];
    return h('div', { className: 'dk-tabs' },
      h('div', { role: 'tablist', className: 'dk-tablist' }, (props.tabs || []).map(function (t) {
        return h('button', {
          key: t.id, role: 'tab', type: 'button', 'aria-selected': t.id === val ? 'true' : 'false', className: cx('dk-tab', t.id === val && 'is-active'),
          onClick: function () { if (props.value === undefined) inner[1](t.id); if (props.onChange) props.onChange(t.id); }
        }, t.label);
      })),
      active && active.content ? h('div', { role: 'tabpanel', className: 'dk-tabpanel' }, active.content) : null);
  }

  function Breadcrumbs(props) {
    var L = useLoc(props.locale);
    var items = props.items || [];
    return h('nav', { className: 'dk-crumbs', 'aria-label': props.label || L.t('breadcrumb') },
      h('ol', null, items.map(function (it, i) {
        var last = i === items.length - 1;
        return h('li', { key: i },
          last ? h('span', { 'aria-current': 'page' }, it.label) : h('a', { href: it.href || '#' }, it.label),
          last ? null : h(Icon, { name: 'chevron-end', size: 14 }));
      })));
  }

  /* =========================================================
     Feedback
     ========================================================= */
  function Alert(props) {
    var L = useLoc(props.locale);
    var tone = props.tone || 'info';
    var icon = tone === 'success' ? 'check' : tone === 'info' ? 'info' : 'alert';
    return h('div', { className: cx('dk-alert', 'dk-alert-' + tone, props.className), role: tone === 'danger' ? 'alert' : 'status' },
      h(Icon, { name: icon, size: 20 }),
      h('div', { className: 'dk-alert-body' }, props.title ? h('strong', null, props.title) : null, props.children ? h('p', null, props.children) : null),
      props.action ? h('div', { className: 'dk-alert-action' }, props.action) : null,
      props.onClose ? h('button', { type: 'button', className: 'dk-alert-close', onClick: props.onClose, 'aria-label': props.closeLabel || L.t('close') }, h(Icon, { name: 'close', size: 18 })) : null);
  }

  function AnnouncementBar(props) {
    return h('div', { className: 'dk-announce' },
      props.icon !== false ? h(Icon, { name: props.icon || 'truck', size: 18 }) : null,
      h('span', null, props.children),
      props.link ? h('a', { href: props.link.href || '#' }, props.link.label) : null);
  }

  /* =========================================================
     Commerce: layout
     ========================================================= */
  function Header(props) {
    var L = useLoc(props.locale);
    return h('header', { className: 'dk-header' },
      h('div', { className: 'dk-header-in' },
        h(IconButton, { icon: 'menu', label: L.t('menu'), className: 'dk-header-menu' }),
        h('a', { className: 'dk-brand', href: props.homeHref || '#' },
          props.logoSrc ? h('img', { src: props.logoSrc, alt: '', width: 40, height: 56 }) : null,
          h('span', null, props.brandName || L.t('brandName'))),
        h('nav', { className: 'dk-nav', 'aria-label': L.t('mainNav') },
          (props.nav || []).map(function (n, i) { return h('a', { key: i, href: n.href || '#', className: cx(n.active && 'is-active', n.sale && 'is-sale'), 'aria-current': n.active ? 'page' : undefined }, n.label); })),
        h('div', { className: 'dk-header-actions' },
          props.search !== false ? h(IconButton, { icon: 'search', label: L.t('search'), className: 'dk-header-searchbtn' }) : null,
          props.search !== false ? h('label', { className: 'dk-search' }, h(Icon, { name: 'search', size: 18 }), h('input', { type: 'search', placeholder: props.searchPlaceholder || L.t('searchPlaceholder'), 'aria-label': L.t('search') })) : null,
          props.languageSwitch !== false ? h(LanguageSwitch, { variant: 'compact', className: 'dk-header-lang', onChange: props.onLocaleChange, syncDocument: props.syncDocument }) : null,
          props.themeToggle !== false ? h(ThemeToggle, { className: 'dk-header-theme', value: props.theme, onChange: props.onThemeChange }) : null,
          h(IconButton, { icon: 'user', label: L.t('account'), className: 'dk-header-account' }),
          h(IconButton, { icon: 'heart', label: L.t('wishlist'), count: props.wishCount, className: 'dk-header-wish' }),
          h(IconButton, { icon: 'bag', label: L.t('bag') + (props.cartCount ? ' (' + L.num(props.cartCount) + ')' : ''), count: props.cartCount, onClick: props.onCart }))));
  }

  function Footer(props) {
    var L = useLoc(props.locale);
    return h('footer', { className: 'dk-footer' },
      h('div', { className: 'dk-footer-in' },
        h('div', { className: 'dk-footer-brand' },
          props.logoSrc ? h('img', { src: props.logoSrc, alt: '', width: 48, height: 67 }) : null,
          h('strong', null, props.brandName || L.t('brandName')),
          h('p', null, props.tagline || L.t('slogan')),
          props.settings !== false ? h('div', { className: 'dk-footer-settings' },
            h(LanguageSwitch, { variant: 'segmented', onChange: props.onLocaleChange, syncDocument: props.syncDocument }),
            h(ThemeToggle, { variant: 'outline', value: props.theme, onChange: props.onThemeChange })) : null),
        (props.columns || []).map(function (col, i) {
          return h('div', { key: i, className: 'dk-footer-col' },
            h('h3', null, col.title),
            h('ul', null, (col.links || []).map(function (l, j) { return h('li', { key: j }, h('a', { href: l.href || '#' }, l.label)); })));
        })),
      props.legal ? h('div', { className: 'dk-footer-legal' }, props.legal) : null);
  }

  /* =========================================================
     Commerce: product & cart
     ========================================================= */
  function ProductImage(props) {
    return h('div', { className: cx('dk-pimg', props.className) },
      props.src ? h('img', { src: props.src, alt: props.alt || '', loading: 'lazy' })
        : h('div', { className: 'dk-pimg-ph', 'aria-hidden': 'true' }, h(Icon, { name: 'hanger', size: 40 })),
      props.children);
  }

  function ProductCard(props) {
    var L = useLoc(props.locale);
    var w = useState(!!props.wished);
    var wished = props.onWish ? !!props.wished : w[0];
    return h('article', { className: cx('dk-pcard', props.soldOut && 'is-soldout') },
      h(ProductImage, { src: props.image, alt: props.name },
        props.badge ? h('div', { className: 'dk-pcard-badges' }, h(Badge, { tone: props.badge.tone }, props.badge.label)) : null,
        h(IconButton, {
          icon: 'heart', variant: 'soft', size: 'sm', active: wished, className: 'dk-pcard-wish',
          label: wished ? L.t('wishRemove') : L.t('wishAdd'),
          onClick: function () { if (props.onWish) props.onWish(!wished); else w[1](!wished); }
        }),
        props.soldOut ? null : h('div', { className: 'dk-pcard-quick' },
          h(Button, { size: 'sm', variant: 'primary', block: true, iconStart: 'bag', onClick: props.onAdd }, props.addLabel || L.t('addToBag')))),
      h('div', { className: 'dk-pcard-body' },
        props.category ? h('p', { className: 'dk-pcard-cat' }, props.category) : null,
        h('h3', { className: 'dk-pcard-name' }, h('a', { href: props.href || '#' }, props.name)),
        props.rating ? h(Rating, { value: props.rating.value, count: props.rating.count, size: 14, locale: props.locale }) : null,
        props.soldOut ? h(Badge, { tone: 'danger' }, L.t('soldOut'))
          : h(Price, { amount: props.price, compareAt: props.compareAt, locale: props.locale, currency: props.currency, showDiscount: false }),
        props.colors ? h('div', { className: 'dk-pcard-dots', role: 'img', 'aria-label': L.t('colours') + props.colors.map(function (c) { return c.name; }).join(L.t('listSep')) },
          props.colors.slice(0, 4).map(function (c) { return h('span', { key: c.name, style: { background: c.hex }, title: c.name }); }),
          props.colors.length > 4 ? h('small', null, '+' + L.num(props.colors.length - 4)) : null) : null));
  }

  function CartItem(props) {
    var L = useLoc(props.locale);
    var q = props.quantity || 1;
    return h('div', { className: 'dk-cartitem' },
      h(ProductImage, { src: props.image, alt: props.name, className: 'dk-cartitem-img' }),
      h('div', { className: 'dk-cartitem-info' },
        h('div', { className: 'dk-cartitem-top' },
          h('div', null,
            h('h4', { className: 'dk-cartitem-name' }, props.name),
            props.variant ? h('p', { className: 'dk-cartitem-var' }, props.variant) : null),
          h(IconButton, { icon: 'trash', size: 'sm', label: L.t('remove'), onClick: props.onRemove, className: 'dk-cartitem-remove' })),
        h('div', { className: 'dk-cartitem-bottom' },
          h(QuantityStepper, { size: 'sm', value: props.quantity, defaultValue: props.quantity === undefined ? 1 : undefined, onChange: props.onQuantity, locale: props.locale, max: props.max }),
          h(Price, { amount: props.price * q, compareAt: props.compareAt ? props.compareAt * q : undefined, locale: props.locale, currency: props.currency, showDiscount: false })),
        props.note ? h('p', { className: 'dk-cartitem-note' }, props.note) : null));
  }

  function OrderSummary(props) {
    var L = useLoc(props.locale);
    return h('section', { className: 'dk-summary' },
      h('h3', { className: 'dk-summary-title' }, props.title || L.t('orderSummary')),
      h('dl', null, (props.lines || []).map(function (l, i) {
        return h('div', { key: i, className: cx('dk-summary-row', l.tone && 'is-' + l.tone) },
          h('dt', null, l.label),
          h('dd', null, typeof l.value === 'number' ? (l.value < 0 ? '−' : '') + L.money(Math.abs(l.value), props.currency) : l.value));
      })),
      props.promo ? h('div', { className: 'dk-summary-promo' }, props.promo) : null,
      h('div', { className: 'dk-summary-total' },
        h('span', null, props.totalLabel || L.t('total')),
        h('strong', null, L.money(props.total, props.currency))),
      props.note ? h('p', { className: 'dk-summary-note' }, props.note) : null,
      h(Button, { variant: 'primary', size: 'lg', block: true, onClick: props.onCheckout }, props.ctaLabel || L.t('checkout')),
      props.children);
  }

  var DK = {
    LocaleProvider: LocaleProvider, LanguageSwitch: LanguageSwitch, ThemeToggle: ThemeToggle,
    Button: Button, IconButton: IconButton, Icon: Icon, Badge: Badge, Price: Price, Rating: Rating,
    TextField: TextField, Select: Select, Checkbox: Checkbox, QuantityStepper: QuantityStepper,
    SizePicker: SizePicker, ColorSwatches: ColorSwatches, Chip: Chip, Tabs: Tabs, Breadcrumbs: Breadcrumbs,
    Alert: Alert, AnnouncementBar: AnnouncementBar, Header: Header, ProductCard: ProductCard,
    CartItem: CartItem, OrderSummary: OrderSummary, Footer: Footer, ProductImage: ProductImage,
    useLocale: useLoc, useTheme: useTheme, theme: theme, strings: STRINGS, applyDocumentLocale: applyDocumentLocale
  };
  window.DarKhadija = Object.assign(window.DarKhadija || {}, DK);
})();
