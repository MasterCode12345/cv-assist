import {
  CV_LABELS,
  FLUENCY_LABELS,
  GENDER_LABELS,
  SECTION_LABELS,
  SKILL_CATEGORIES,
  SKILL_CATEGORY_LABELS,
  formatAddress,
  formatDateRange,
  formatPartialDate,
  formatPhone,
  languageDisplayName,
  splitPlaceholders,
  type Cv,
  type Language,
  type SectionKey,
  type Template,
} from '@cv-assist/cv-schema';
import { CakeIcon, GlobeIcon, MailIcon, MapPinIcon, PhoneIcon, UserRoundIcon } from 'lucide-react';
import { Fragment, createContext, useContext, type ComponentType, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

/*
 * Bản xem trước CV khổ A4, dùng chung cho màn soạn và bản in (Xuất PDF).
 * Mọi tiêu đề mục lấy từ SECTION_LABELS theo cv.language (sửa lỗi e).
 * Icon là SVG nên PDF xuất ra không chứa ký tự icon font (nguồn gốc lỗi "▯" khi bóc tách).
 */

type HeaderStyle = 'sidebar' | 'band' | 'classic' | 'plain';

interface TemplateLayout {
  header: HeaderStyle;
  main: readonly SectionKey[];
  sidebar: readonly SectionKey[];
  showPhoto: boolean;
  skillChips: boolean;
  headingClass: string;
}

const ALL_SECTIONS: readonly SectionKey[] = [
  'summary',
  'work',
  'projects',
  'education',
  'skills',
  'languages',
  'certificates',
  'awards',
  'activities',
  'interests',
];

export const TEMPLATE_LAYOUTS: Record<Template, TemplateLayout> = {
  modern: {
    header: 'sidebar',
    main: ['summary', 'work', 'projects', 'education', 'awards', 'activities'],
    sidebar: ['skills', 'languages', 'certificates', 'interests'],
    showPhoto: true,
    skillChips: true,
    headingClass: 'border-b border-brand/30 pb-1 text-brand-strong',
  },
  creative: {
    header: 'band',
    main: ['summary', 'work', 'projects', 'education', 'activities'],
    sidebar: ['skills', 'languages', 'certificates', 'awards', 'interests'],
    showPhoto: true,
    skillChips: true,
    headingClass:
      'flex items-center gap-2 text-brand before:h-3.5 before:w-1 before:rounded-full before:bg-brand',
  },
  professional: {
    header: 'classic',
    main: ALL_SECTIONS,
    sidebar: [],
    showPhoto: true,
    skillChips: false,
    headingClass: 'border-b-2 border-brand pb-1 text-brand-strong',
  },
  ats: {
    header: 'plain',
    main: ALL_SECTIONS,
    sidebar: [],
    showPhoto: false,
    skillChips: false,
    headingClass: 'border-b border-neutral-900 pb-0.5 text-neutral-900',
  },
};

const PLACEHOLDER_NAME: Record<Language, string> = { vi: 'Họ và tên', en: 'Full name' };

interface Ctx {
  cv: Cv;
  language: Language;
  layout: TemplateLayout;
}

/** Bật tô vàng placeholder [ ] (chỉ bản xem trước trên màn hình, không dùng cho bản in). */
const HighlightContext = createContext(false);

/** Chữ do người dùng nhập: tô vàng các placeholder [ ] khi đang xem trên màn hình. */
function T({ children }: { children: string }) {
  const highlight = useContext(HighlightContext);
  if (!highlight) return children;
  return splitPlaceholders(children).map((part, i) =>
    part.placeholder ? (
      <mark
        key={i}
        data-cv-placeholder
        className="rounded-[2px] bg-amber-200 text-inherit print:bg-transparent"
      >
        {part.text}
      </mark>
    ) : (
      <Fragment key={i}>{part.text}</Fragment>
    ),
  );
}

export function CvPreview({
  cv,
  className,
  highlightPlaceholders = false,
}: {
  cv: Cv;
  className?: string;
  /** Tô vàng placeholder [ ]: bật ở bản xem trước trên màn hình, tắt ở bản in. */
  highlightPlaceholders?: boolean;
}) {
  const ctx: Ctx = { cv, language: cv.language, layout: TEMPLATE_LAYOUTS[cv.template] };
  return (
    <HighlightContext.Provider value={highlightPlaceholders}>
      <article
        lang={cv.language}
        className={cn(
          // print:bg-transparent: để nền cột bên (PrintColumn) hiện được ở mọi trang khi in
          'cv-page mx-auto min-h-[297mm] w-[210mm] bg-white text-[13px] leading-relaxed text-neutral-800 print:bg-transparent',
          className,
        )}
      >
        {ctx.layout.header === 'sidebar' && <SidebarLayout ctx={ctx} />}
        {ctx.layout.header === 'band' && <BandLayout ctx={ctx} />}
        {ctx.layout.header === 'classic' && <ClassicLayout ctx={ctx} />}
        {ctx.layout.header === 'plain' && <PlainLayout ctx={ctx} />}
      </article>
    </HighlightContext.Provider>
  );
}

// --- Bố cục theo mẫu ------------------------------------------------------------------------

/**
 * Nền/viền cột bên khi IN: khối position:fixed được Chrome vẽ lại ở MỌI trang in, nên cột bên kéo
 * dài hết trang 2, 3… (nền của chính cột chỉ dài bằng nội dung). Nằm dưới nội dung (z-index -1);
 * phần đầu trang có nền riêng (band) che lên. Không hiện trên màn hình.
 */
function PrintColumn({ className }: { className: string }) {
  return (
    <div
      aria-hidden
      data-print-column
      className={cn('pointer-events-none fixed inset-y-0 -z-10 hidden print:block', className)}
    />
  );
}

/** Mỗi trang in đều có lề trên/dưới (khi nội dung tràn sang trang sau). */
const PRINT_FRAGMENT = 'print:[box-decoration-break:clone]';

function SidebarLayout({ ctx }: { ctx: Ctx }) {
  return (
    <div className="grid min-h-[297mm] grid-cols-[34%_1fr]">
      <PrintColumn className="left-0 w-[34%] bg-brand-soft" />
      <aside className={cn('space-y-6 bg-brand-soft p-7', PRINT_FRAGMENT)}>
        <Photo ctx={ctx} className="mx-auto size-32 rounded-full" />
        <section className="space-y-2">
          <Heading ctx={ctx}>{CV_LABELS[ctx.language].contact}</Heading>
          <ContactList ctx={ctx} variant="stack" />
        </section>
        <Sections ctx={ctx} keys={ctx.layout.sidebar} compact />
      </aside>
      <main className={cn('space-y-6 p-8', PRINT_FRAGMENT)}>
        <Identity ctx={ctx} />
        <Sections ctx={ctx} keys={ctx.layout.main} />
      </main>
    </div>
  );
}

function BandLayout({ ctx }: { ctx: Ctx }) {
  return (
    <>
      <header className="flex items-center gap-6 bg-brand px-8 py-7 text-white">
        <Photo ctx={ctx} className="size-28 shrink-0 rounded-full ring-4 ring-white/40" />
        <div className="min-w-0 space-y-1.5">
          <Identity ctx={ctx} inverted />
          <ContactList ctx={ctx} variant="inline" inverted />
        </div>
      </header>
      <PrintColumn className="right-0 w-[35%] border-l border-brand/20" />
      <div className="grid grid-cols-[1fr_35%]">
        <main className={cn('space-y-6 p-8', PRINT_FRAGMENT)}>
          <Sections ctx={ctx} keys={ctx.layout.main} />
        </main>
        <aside
          className={cn(
            // khi in, viền do PrintColumn vẽ (kéo hết mọi trang)
            'space-y-6 border-l border-brand/20 p-7 print:border-l-transparent',
            PRINT_FRAGMENT,
          )}
        >
          <Sections ctx={ctx} keys={ctx.layout.sidebar} compact />
        </aside>
      </div>
    </>
  );
}

function ClassicLayout({ ctx }: { ctx: Ctx }) {
  return (
    <div className={cn('space-y-6 p-10', PRINT_FRAGMENT)}>
      <header className="flex items-start justify-between gap-6 border-b border-neutral-200 pb-5">
        <div className="min-w-0 space-y-2">
          <Identity ctx={ctx} />
          <ContactList ctx={ctx} variant="inline" />
        </div>
        <Photo ctx={ctx} className="size-28 shrink-0 rounded-xl" />
      </header>
      <Sections ctx={ctx} keys={ctx.layout.main} />
    </div>
  );
}

function PlainLayout({ ctx }: { ctx: Ctx }) {
  return (
    <div className={cn('space-y-5 p-10 text-neutral-900', PRINT_FRAGMENT)}>
      <header className="space-y-1 text-center">
        <Identity ctx={ctx} centered />
        <ContactList ctx={ctx} variant="plain" />
      </header>
      <Sections ctx={ctx} keys={ctx.layout.main} />
    </div>
  );
}

// --- Thành phần chung -----------------------------------------------------------------------

function Identity({
  ctx,
  inverted = false,
  centered = false,
}: {
  ctx: Ctx;
  inverted?: boolean;
  centered?: boolean;
}) {
  const { name, label } = ctx.cv.basics;
  const plain = ctx.layout.header === 'plain';
  return (
    <div className={cn(centered && 'text-center')}>
      <h1
        className={cn(
          'leading-tight font-bold',
          plain ? 'text-2xl uppercase' : 'text-[28px]',
          !name && (inverted ? 'text-white/60' : 'text-neutral-300'),
        )}
      >
        {name ? <T>{name}</T> : PLACEHOLDER_NAME[ctx.language]}
      </h1>
      {label && (
        <p
          className={cn(
            'mt-0.5 text-[15px] font-medium',
            inverted ? 'text-white/90' : plain ? 'text-neutral-700' : 'text-brand',
          )}
        >
          <T>{label}</T>
        </p>
      )}
    </div>
  );
}

function Photo({ ctx, className }: { ctx: Ctx; className?: string }) {
  if (!ctx.layout.showPhoto || !ctx.cv.basics.image) return null;
  return (
    // Ảnh là data URL do người dùng tải lên; next/image không cần thiết cho bản in
    // eslint-disable-next-line @next/next/no-img-element
    <img src={ctx.cv.basics.image} alt="" className={cn('object-cover', className)} />
  );
}

function Heading({ ctx, children }: { ctx: Ctx; children: ReactNode }) {
  return (
    // break-after-avoid: khi in, không để tiêu đề mục nằm một mình ở cuối trang
    <h2
      className={cn(
        'break-after-avoid text-[13px] font-bold tracking-wide uppercase',
        ctx.layout.headingClass,
      )}
    >
      {children}
    </h2>
  );
}

interface ContactItem {
  key: string;
  icon: ComponentType<{ className?: string }>;
  label: string;
  value: string;
}

function contactItems({ cv, language }: Ctx): ContactItem[] {
  const labels = CV_LABELS[language];
  const { basics } = cv;
  const address = formatAddress(basics.location);
  const items: Array<ContactItem | null> = [
    basics.email
      ? { key: 'email', icon: MailIcon, label: labels.email, value: basics.email }
      : null,
    basics.phone
      ? {
          key: 'phone',
          icon: PhoneIcon,
          label: labels.phone,
          value: formatPhone(basics.phone, language),
        }
      : null,
    address ? { key: 'address', icon: MapPinIcon, label: labels.address, value: address } : null,
    basics.dateOfBirth
      ? {
          key: 'dob',
          icon: CakeIcon,
          label: labels.dateOfBirth,
          value: formatPartialDate(basics.dateOfBirth, language),
        }
      : null,
    basics.gender
      ? {
          key: 'gender',
          icon: UserRoundIcon,
          label: labels.gender,
          value: GENDER_LABELS[language][basics.gender],
        }
      : null,
    basics.url ? { key: 'url', icon: GlobeIcon, label: labels.website, value: basics.url } : null,
  ];
  return items.filter((item): item is ContactItem => item !== null);
}

function ContactList({
  ctx,
  variant,
  inverted = false,
}: {
  ctx: Ctx;
  variant: 'stack' | 'inline' | 'plain';
  inverted?: boolean;
}) {
  const items = contactItems(ctx);
  if (items.length === 0) return null;

  if (variant === 'plain') {
    return (
      <p className="text-[12px] text-neutral-700">
        <T>{items.map((item) => `${item.label}: ${item.value}`).join('  |  ')}</T>
      </p>
    );
  }
  return (
    <ul
      className={cn(
        variant === 'stack' ? 'space-y-2' : 'flex flex-wrap gap-x-4 gap-y-1',
        'text-[12px]',
        inverted ? 'text-white/90' : 'text-neutral-700',
      )}
    >
      {items.map(({ key, icon: Icon, label, value }) => (
        <li key={key} className="flex min-w-0 items-start gap-2">
          <Icon
            className={cn('mt-0.5 size-3.5 shrink-0', inverted ? 'text-white/80' : 'text-brand')}
          />
          <span className="sr-only">{label}: </span>
          <span className="min-w-0 break-words">
            <T>{value}</T>
          </span>
        </li>
      ))}
    </ul>
  );
}

function Sections({
  ctx,
  keys,
  compact = false,
}: {
  ctx: Ctx;
  keys: readonly SectionKey[];
  compact?: boolean;
}) {
  return (
    <>
      {keys.map((key) => {
        const content = renderSection(key, ctx, compact);
        if (!content) return null;
        return (
          <section key={key} className="space-y-2.5">
            <Heading ctx={ctx}>{SECTION_LABELS[ctx.language][key]}</Heading>
            {content}
          </section>
        );
      })}
    </>
  );
}

const hasText = (...values: string[]) => values.some((value) => value.trim().length > 0);
const nonEmpty = (lines: readonly string[]) => lines.filter((line) => line.trim().length > 0);

function renderSection(key: SectionKey, ctx: Ctx, compact: boolean): ReactNode {
  const { cv, language, layout } = ctx;
  const labels = CV_LABELS[language];

  switch (key) {
    case 'summary':
      return cv.basics.summary.trim() ? (
        <p className="whitespace-pre-line">
          <T>{cv.basics.summary.trim()}</T>
        </p>
      ) : null;

    case 'work': {
      const items = cv.work.filter((w) => hasText(w.name, w.position, w.summary, ...w.highlights));
      if (items.length === 0) return null;
      return items.map((w) => (
        <Entry
          key={w.id}
          title={w.position || w.name}
          subtitle={[w.position ? w.name : '', w.location].filter(Boolean).join(' · ')}
          meta={formatDateRange(w, language)}
          summary={w.summary}
          highlights={w.highlights}
        />
      ));
    }

    case 'education': {
      const items = cv.education.filter((e) => hasText(e.institution, e.area, e.studyType));
      if (items.length === 0) return null;
      return items.map((e) => (
        <Entry
          key={e.id}
          title={e.institution}
          subtitle={[e.studyType, e.area].filter(Boolean).join(' · ')}
          meta={formatDateRange(e, language)}
          summary={[e.score ? `${labels.gpa}: ${e.score}` : '', e.summary]
            .filter(Boolean)
            .join('\n')}
        />
      ));
    }

    case 'projects': {
      const items = cv.projects.filter((p) => hasText(p.name, p.description, ...p.highlights));
      if (items.length === 0) return null;
      return items.map((p) => (
        <Entry
          key={p.id}
          title={p.name}
          subtitle={[
            p.role ? `${labels.role}: ${p.role}` : '',
            p.entity ? `${labels.client}: ${p.entity}` : '',
          ]
            .filter(Boolean)
            .join(' · ')}
          meta={formatDateRange(p, language)}
          summary={p.description}
          highlights={p.highlights}
          footer={
            nonEmpty(p.keywords).length > 0
              ? `${labels.technologies}: ${nonEmpty(p.keywords).join(', ')}`
              : ''
          }
        />
      ));
    }

    case 'activities': {
      const items = cv.activities.filter((a) => hasText(a.organization, a.position, a.summary));
      if (items.length === 0) return null;
      return items.map((a) => (
        <Entry
          key={a.id}
          title={a.position || a.organization}
          subtitle={a.position ? a.organization : ''}
          meta={formatDateRange(a, language)}
          summary={a.summary}
          highlights={a.highlights}
        />
      ));
    }

    case 'certificates': {
      const items = cv.certificates.filter((c) => hasText(c.name));
      if (items.length === 0) return null;
      return (
        <ul className="space-y-1.5">
          {items.map((c) => (
            <li key={c.id} className="break-inside-avoid">
              <span className="font-medium">
                <T>{c.name}</T>
              </span>
              {hasText(c.issuer, c.date) && (
                <span className="text-neutral-500">
                  {' '}
                  ·{' '}
                  <T>
                    {[c.issuer, formatPartialDate(c.date, language)].filter(Boolean).join(' · ')}
                  </T>
                </span>
              )}
            </li>
          ))}
        </ul>
      );
    }

    case 'awards': {
      const items = cv.awards.filter((a) => hasText(a.title));
      if (items.length === 0) return null;
      return (
        <ul className="space-y-1.5">
          {items.map((a) => (
            <li key={a.id} className="break-inside-avoid">
              <span className="font-medium">
                <T>{a.title}</T>
              </span>
              {hasText(a.awarder, a.date) && (
                <span className="text-neutral-500">
                  {' '}
                  ·{' '}
                  <T>
                    {[a.awarder, formatPartialDate(a.date, language)].filter(Boolean).join(' · ')}
                  </T>
                </span>
              )}
              {a.summary.trim() && (
                <p className="text-neutral-600 whitespace-pre-line">
                  <T>{a.summary.trim()}</T>
                </p>
              )}
            </li>
          ))}
        </ul>
      );
    }

    case 'skills': {
      if (cv.skills.length === 0) return null;
      const groups = SKILL_CATEGORIES.map((category) => ({
        category,
        names: cv.skills.filter((s) => s.category === category).map((s) => s.name),
      })).filter((group) => group.names.length > 0);
      return (
        <div className={cn(compact ? 'space-y-3' : 'space-y-1.5')}>
          {groups.map(({ category, names }) => (
            <div key={category} className="break-inside-avoid">
              {layout.skillChips ? (
                <>
                  <p className="mb-1 text-[12px] font-semibold text-neutral-600">
                    {SKILL_CATEGORY_LABELS[language][category]}
                  </p>
                  <ul className="flex flex-wrap gap-1.5">
                    {names.map((name) => (
                      <li
                        key={name}
                        className="rounded-full bg-white px-2 py-0.5 text-[12px] ring-1 ring-brand/30"
                      >
                        <T>{name}</T>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <p>
                  <span className="font-semibold">
                    {SKILL_CATEGORY_LABELS[language][category]}:
                  </span>{' '}
                  <T>{names.join(', ')}</T>
                </p>
              )}
            </div>
          ))}
        </div>
      );
    }

    case 'languages': {
      const items = cv.languages.filter((l) => hasText(l.language));
      if (items.length === 0) return null;
      return (
        <ul className="space-y-1">
          {items.map((l) => (
            <li key={l.id} className="break-inside-avoid">
              <span className="font-medium">
                <T>{languageDisplayName(l.language, language)}</T>
              </span>
              {l.fluency && <span> – {FLUENCY_LABELS[language][l.fluency]}</span>}
              {l.certificate.trim() && (
                <span className="text-neutral-500">
                  {' '}
                  (<T>{l.certificate.trim()}</T>)
                </span>
              )}
            </li>
          ))}
        </ul>
      );
    }

    case 'interests': {
      if (cv.interests.length === 0) return null;
      return layout.skillChips ? (
        <ul className="flex flex-wrap gap-1.5">
          {cv.interests.map((i) => (
            <li
              key={i.id}
              className="rounded-full bg-white px-2 py-0.5 text-[12px] ring-1 ring-brand/30"
            >
              <T>{i.name}</T>
            </li>
          ))}
        </ul>
      ) : (
        <p>
          <T>{cv.interests.map((i) => i.name).join(', ')}</T>
        </p>
      );
    }
  }
}

function Entry({
  title,
  subtitle,
  meta,
  summary = '',
  highlights = [],
  footer = '',
}: {
  title: string;
  subtitle?: string;
  meta?: string;
  summary?: string;
  highlights?: readonly string[];
  footer?: string;
}) {
  const bullets = nonEmpty(highlights);
  return (
    <div className="break-inside-avoid space-y-1">
      <div className="flex items-baseline justify-between gap-4">
        <p className="font-semibold text-neutral-900">
          <T>{title}</T>
        </p>
        {meta && <p className="shrink-0 text-[12px] text-neutral-500">{meta}</p>}
      </div>
      {subtitle && (
        <p className="text-[12.5px] text-neutral-600">
          <T>{subtitle}</T>
        </p>
      )}
      {summary.trim() && (
        <p className="whitespace-pre-line">
          <T>{summary.trim()}</T>
        </p>
      )}
      {bullets.length > 0 && (
        <ul className="list-disc space-y-0.5 pl-4 marker:text-neutral-400">
          {bullets.map((line, index) => (
            <li key={index}>
              <T>{line}</T>
            </li>
          ))}
        </ul>
      )}
      {footer && (
        <p className="text-[12px] text-neutral-600">
          <T>{footer}</T>
        </p>
      )}
    </div>
  );
}
