'use client';

import {
  EDITOR_TABS,
  LANGUAGES,
  LANGUAGE_LABELS,
  TEMPLATE_OPTIONS,
  applyDraftSelection,
  createListItem,
  fieldPathToSection,
  findPlaceholders,
  reviewCv,
  type Basics,
  type Cv,
  type DraftSelection,
  type EditorTabId,
  type Language,
  type PlaceholderHit,
  type SkillCategory,
  type Template,
} from '@cv-assist/cv-schema';
import { SAMPLE_CV_EN, SAMPLE_CV_VI } from '@cv-assist/cv-schema/samples';
import {
  BriefcaseBusinessIcon,
  ChevronRightIcon,
  ClipboardCheckIcon,
  FileDownIcon,
  FileUpIcon,
  FlaskConicalIcon,
  InfoIcon,
  LanguagesIcon,
  Loader2Icon,
  MoreHorizontalIcon,
  SaveIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react';
import { toast } from 'sonner';
import { CvAiProvider, useCvAi } from '@/components/cv-ai/ai-context';
import { CvReviewPanel, scoreTone, useAiReview } from '@/components/cv-ai/cv-review-panel';
import { DraftSuggestions } from '@/components/cv-ai/draft-suggestions';
import { JobMatchDialog } from '@/components/cv-ai/job-match-dialog';
import { ParseCvDialog } from '@/components/cv-ai/parse-cv-dialog';
import { TranslateCvDialog } from '@/components/cv-ai/translate-cv-dialog';
import { CvPreview } from '@/components/preview/cv-preview';
import { ScaledPreview } from '@/components/preview/scaled-preview';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { yearsLabel } from '@/data/orientation';
import { createDraft, updateDraft } from '@/lib/drafts-client';
import { cn } from '@/lib/utils';
import { EditorCvContext } from './editor-context';
import { focusLocatedField, locateField } from './jump-to-field';
import { PlaceholderCheckDialog } from './placeholder-check-dialog';
import {
  ActivitiesForm,
  AwardsForm,
  CertificatesForm,
  EducationForm,
  ExperienceForm,
  ProjectsForm,
} from './sections/list-sections';
import { PersonalForm } from './sections/personal-form';
import { InterestsForm, LanguagesForm, SkillsForm } from './sections/skills-interests';

const TAB_INTRO: Record<Exclude<EditorTabId, 'preview'>, string> = {
  personal: 'Thông tin liên hệ và mục tiêu nghề nghiệp.',
  experience: 'Liệt kê công việc từ gần nhất đến xa nhất.',
  education: 'Trường, chuyên ngành và bằng cấp.',
  skills: 'Kỹ năng chuyên môn, công cụ, kỹ năng mềm và ngoại ngữ.',
  certificates: 'Chứng chỉ nghề nghiệp, tin học…',
  awards: 'Giải thưởng, danh hiệu, học bổng.',
  projects: 'Dự án tiêu biểu, kể cả dự án cá nhân.',
  activities: 'Hoạt động ngoại khóa, tình nguyện, câu lạc bộ.',
  interests: 'Sở thích cá nhân (không bắt buộc).',
};

const LEAVE_MESSAGE = 'Bạn có thay đổi chưa lưu. Rời trang và bỏ các thay đổi này?';

const SCORE_BADGE = {
  good: 'bg-emerald-100 text-emerald-800',
  fair: 'bg-amber-100 text-amber-900',
  poor: 'bg-red-100 text-red-800',
} as const;

/**
 * Mở hộp thoại từ nút trong toast. Sonner trả focus về ô đang giữ focus trước đó khi toast mất
 * focus; nếu lúc đó hộp thoại đã mở thì ô đó đang nằm trong vùng aria-hidden (Chrome cảnh báo).
 * Nên rời focus khỏi toast trước, mở hộp thoại ở khung hình sau.
 */
function openFromToast(open: () => void) {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  requestAnimationFrame(open);
}

function hasContent(cv: Cv): boolean {
  const { basics } = cv;
  return Boolean(
    basics.name ||
    basics.label ||
    basics.email ||
    basics.phone ||
    basics.summary ||
    cv.work.length ||
    cv.education.length ||
    cv.skills.length ||
    cv.languages.length ||
    cv.certificates.length ||
    cv.awards.length ||
    cv.projects.length ||
    cv.activities.length ||
    cv.interests.length,
  );
}

export interface CvEditorProps {
  initialCv: Cv;
  /** null = bản nháp tạm (chưa lưu lần nào); bấm Lưu sẽ tạo bản nháp mới. */
  draftId: string | null;
  savedAt?: string;
  /** Hiện bước gợi ý của AI (vừa tạo từ "Tiếp tục với AI"). */
  suggest?: boolean;
}

export function CvEditor(props: CvEditorProps) {
  return (
    <CvAiProvider>
      <EditorInner {...props} />
    </CvAiProvider>
  );
}

function EditorInner({
  initialCv,
  draftId,
  savedAt: initialSavedAt,
  suggest = false,
}: CvEditorProps) {
  const router = useRouter();
  const { enabled: aiEnabled, quota } = useCvAi();
  const [cv, setCv] = useState<Cv>(initialCv);
  const [tab, setTab] = useState<EditorTabId>('personal');
  const [savedJson, setSavedJson] = useState(() => JSON.stringify(initialCv));
  const [savedAt, setSavedAt] = useState<string | null>(initialSavedAt ?? null);
  const [saving, setSaving] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(suggest);
  const [parseOpen, setParseOpen] = useState(false);
  const [matchOpen, setMatchOpen] = useState(false);
  const [translateOpen, setTranslateOpen] = useState(false);
  const [placeholderHits, setPlaceholderHits] = useState<PlaceholderHit[] | null>(null);
  /** Panel "Kiểm tra CV": ở khung bên phải (màn rộng) hoặc trong tab Xem trước. */
  const [reviewOpen, setReviewOpen] = useState(false);

  const tabsListRef = useRef<HTMLDivElement>(null);
  const tabsFade = useScrollFade(tabsListRef);

  const json = useMemo(() => JSON.stringify(cv), [cv]);
  const dirty = json !== savedJson;

  // Kiểm tra CV bằng code: chạy lại khi gõ (trễ một nhịp để không làm chậm ô đang gõ)
  const deferredCv = useDeferredValue(cv);
  const review = useMemo(() => reviewCv(deferredCv), [deferredCv]);
  const aiReview = useAiReview(cv, json);

  const patch = useCallback((changes: Partial<Cv>) => setCv((c) => ({ ...c, ...changes })), []);
  const patchBasics = useCallback(
    (changes: Partial<Basics>) => setCv((c) => ({ ...c, basics: { ...c.basics, ...changes } })),
    [],
  );

  // ---- Lưu bản nháp --------------------------------------------------------------------
  const save = useCallback(async () => {
    if (saving) return;
    setSaving(true);
    try {
      if (!draftId) {
        const draft = await createDraft(cv);
        setSavedJson(JSON.stringify(cv));
        toast.success('Đã lưu bản nháp.');
        router.replace(`/tao-cv/soan/${draft.id}`);
      } else {
        const draft = await updateDraft(draftId, cv);
        setSavedJson(JSON.stringify(cv));
        setSavedAt(draft.updatedAt);
        toast.success('Đã lưu bản nháp.');
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Không lưu được bản nháp.');
    } finally {
      setSaving(false);
    }
  }, [cv, draftId, router, saving]);

  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  }, [save]);

  // Ctrl/⌘ + S để lưu
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void saveRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Cảnh báo khi rời trang mà còn thay đổi chưa lưu (tải lại/đóng tab và bấm link trong ứng dụng)
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    const onClick = (event: MouseEvent) => {
      const anchor = (event.target as Element | null)?.closest?.('a[href]');
      const href = anchor?.getAttribute('href');
      if (!anchor || !href || href.startsWith('#') || anchor.getAttribute('target') === '_blank')
        return;
      if (!window.confirm(LEAVE_MESSAGE)) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('click', onClick, true);
    };
  }, [dirty]);

  // ---- CV mẫu (dữ liệu giả) ------------------------------------------------------------
  function loadSample(sample: Cv) {
    if (hasContent(cv) && !window.confirm('Thay toàn bộ nội dung đang soạn bằng CV mẫu?')) return;
    // Giữ mẫu và định hướng người dùng đã chọn; lấy ngôn ngữ của CV mẫu
    setCv({ ...sample, template: cv.template, target: cv.target });
    toast.success(`Đã nạp CV mẫu (${LANGUAGE_LABELS[sample.language]}).`);
  }

  // ---- Gợi ý của AI ----------------------------------------------------------------------
  function closeSuggestions() {
    setShowSuggestions(false);
    // Bỏ ?goi-y=1 để tải lại trang không gọi /draft lần nữa
    window.history.replaceState(null, '', window.location.pathname);
  }

  function applyDraft(selection: DraftSelection) {
    const previous = cv;
    // Chứng chỉ ngoại ngữ (IELTS, TOEIC…) vào mục Ngoại ngữ, chứng chỉ khác vào mục Chứng chỉ
    setCv((c) => applyDraftSelection(c, selection));
    closeSuggestions();
    toast.success('Đã điền các gợi ý bạn chọn vào CV.', {
      action: { label: 'Hoàn tác', onClick: () => setCv(previous) },
    });
  }

  // ---- Up CV có sẵn ------------------------------------------------------------------------
  function applyParsed(next: Cv) {
    const previous = cv;
    setCv(next);
    setParseOpen(false);
    changeTab('personal');
    toast.success('Đã áp dụng dữ liệu từ CV tải lên. Hãy kiểm tra lại từng mục.', {
      action: { label: 'Hoàn tác', onClick: () => setCv(previous) },
    });
  }

  function addSkill(name: string, category: SkillCategory): string {
    const item = createListItem('skills', { name, category });
    setCv((c) => ({ ...c, skills: [...c.skills, item] }));
    return item.id;
  }
  function removeSkill(id: string) {
    setCv((c) => ({ ...c, skills: c.skills.filter((s) => s.id !== id) }));
  }

  function changeTab(value: string) {
    setTab(value as EditorTabId);
    requestAnimationFrame(() =>
      document
        .getElementById(`tab-${value}`)
        ?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }),
    );
  }

  // ---- Xuất PDF: nhắc các placeholder [ ] còn trong CV ---------------------------------------
  function exportPdf() {
    const hits = findPlaceholders(cv);
    if (hits.length > 0) setPlaceholderHits(hits);
    else window.print();
  }

  /**
   * Tới đúng tab và ô theo đường dẫn trường ("work.0.highlights.2"), làm sáng ô đó; `select`:
   * đoạn chữ chọn sẵn để người dùng gõ đè (placeholder).
   */
  function jumpToField(path: string, options: { select?: string } = {}) {
    changeTab(fieldPathToSection(path));
    // Đợi tab mới hiện ra (2 khung hình) rồi mới tìm ô
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const panel = document.querySelector<HTMLElement>('[role="tabpanel"][data-state="active"]');
        if (panel) focusLocatedField(locateField(panel, path), options);
      }),
    );
  }

  function jumpToPlaceholder(hit: PlaceholderHit) {
    jumpToField(hit.field, { select: hit.placeholder });
  }

  /** Màn rộng: panel ở khung bên phải. Màn hẹp (hoặc đang ở tab Xem trước): trong tab Xem trước. */
  function openReview() {
    setReviewOpen(true);
    if (tab === 'preview' || !window.matchMedia('(min-width: 1024px)').matches) {
      changeTab('preview');
      requestAnimationFrame(() =>
        requestAnimationFrame(() =>
          document
            .querySelector('[data-review-inline]')
            ?.scrollIntoView({ block: 'start', behavior: 'smooth' }),
        ),
      );
    }
  }

  function changeLanguage(language: Language) {
    if (language === cv.language) return;
    const previous = cv.language;
    patch({ language });
    const undo = { label: 'Hoàn tác', onClick: () => patch({ language: previous }) };
    // Nội dung vẫn viết bằng ngôn ngữ cũ: mời dịch toàn bộ bằng AI (người dùng duyệt trước khi áp)
    const stillOld = reviewCv({ ...cv, language }).checks.some(
      (c) => c.id === 'text.language' && c.applicable && !c.passed,
    );
    if (stillOld && aiEnabled === true) {
      toast.success(
        `Đã đổi ngôn ngữ CV sang ${LANGUAGE_LABELS[language]}. Tiêu đề các mục đổi theo; nội dung bạn đã viết vẫn bằng ${LANGUAGE_LABELS[previous]}.`,
        {
          duration: 10_000,
          action: {
            label: 'Dịch toàn bộ CV bằng AI',
            onClick: () => openFromToast(() => setTranslateOpen(true)),
          },
          cancel: undo,
        },
      );
      return;
    }
    toast.success(
      `Đã đổi ngôn ngữ CV sang ${LANGUAGE_LABELS[language]}. Tiêu đề các mục đổi theo; nội dung bạn đã viết không tự dịch (dùng “Cải thiện → Dịch” ở từng ô nếu cần).`,
      { action: undo },
    );
  }

  // ---- Dịch toàn bộ CV / So với tin tuyển dụng ---------------------------------------------
  function applyTranslated(next: Cv, applied: number) {
    const previous = cv;
    setCv(next);
    setTranslateOpen(false);
    toast.success(
      `Đã dịch ${applied} ô sang ${LANGUAGE_LABELS[next.language]}. Hãy đọc lại một lượt trước khi gửi CV.`,
      { action: { label: 'Hoàn tác', onClick: () => setCv(previous) } },
    );
  }

  function jumpFromMatch(field: string) {
    jumpToField(field);
    toast('Đã tới chỗ CV thể hiện yêu cầu này.', {
      action: {
        label: 'Xem lại kết quả so khớp',
        onClick: () => openFromToast(() => setMatchOpen(true)),
      },
    });
  }

  const targetSummary = [
    cv.target.industry,
    cv.target.specialization,
    yearsLabel(cv.target.yearsOfExperience),
  ]
    .filter(Boolean)
    .join(' · ');
  const onPreviewTab = tab === 'preview';
  const saveStatus = saving
    ? 'Đang lưu…'
    : dirty
      ? 'Có thay đổi chưa lưu'
      : savedAt
        ? `Đã lưu lúc ${new Date(savedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`
        : draftId
          ? 'Đã lưu'
          : 'Chưa lưu';

  return (
    <EditorCvContext.Provider value={cv}>
      <div className="print:hidden">
        <div className="border-b bg-white">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
            <div className="min-w-0 flex-1 basis-56">
              <h1 className="text-lg font-semibold">Trình soạn CV</h1>
              {/* Màn hẹp: trạng thái lưu xuống dòng riêng, không bị cắt cùng dòng định hướng */}
              <p className="flex flex-wrap items-baseline gap-x-1 text-xs text-muted-foreground">
                <span className="max-w-full min-w-0 truncate max-sm:basis-full">
                  {targetSummary || (
                    <Link href="/tao-cv/ai" className="underline underline-offset-2">
                      Chọn định hướng nghề nghiệp
                    </Link>
                  )}
                </span>
                <span aria-hidden className="max-sm:hidden">
                  ·
                </span>
                <span
                  data-save-status
                  className={cn('shrink-0', dirty && 'font-medium text-amber-700')}
                  suppressHydrationWarning
                >
                  {saveStatus}
                </span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={cv.template}
                onValueChange={(value) => patch({ template: value as Template })}
              >
                <SelectTrigger className="w-40" aria-label="Mẫu CV">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TEMPLATE_OPTIONS.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      Mẫu: {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={cv.language}
                onValueChange={(value) => changeLanguage(value as Language)}
              >
                <SelectTrigger className="w-auto" aria-label="Ngôn ngữ CV">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LANGUAGES.map((language) => (
                    <SelectItem key={language} value={language}>
                      CV: {LANGUAGE_LABELS[language]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {/* modal={false}: không gắn aria-hidden lên phần còn lại của trang khi mở menu */}
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="icon" aria-label="Thêm tùy chọn">
                    <MoreHorizontalIcon />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuLabel className="flex items-center gap-2">
                    <FlaskConicalIcon className="size-4" /> CV mẫu (dữ liệu giả)
                  </DropdownMenuLabel>
                  <DropdownMenuItem onSelect={() => loadSample(SAMPLE_CV_VI)}>
                    CV mẫu tiếng Việt
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => loadSample(SAMPLE_CV_EN)}>
                    CV mẫu tiếng Anh
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    disabled={aiEnabled !== true}
                    onSelect={() => setParseOpen(true)}
                  >
                    <FileUpIcon /> Up CV có sẵn
                    {aiEnabled === false && (
                      <span className="ml-auto text-xs text-muted-foreground">AI đang tắt</span>
                    )}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={aiEnabled !== true}
                    onSelect={() => setMatchOpen(true)}
                    data-menu-match
                  >
                    <BriefcaseBusinessIcon /> So với tin tuyển dụng
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={aiEnabled !== true}
                    onSelect={() => setTranslateOpen(true)}
                    data-menu-translate
                  >
                    <LanguagesIcon /> Dịch toàn bộ CV sang {LANGUAGE_LABELS[cv.language]}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              <Button variant="outline" onClick={openReview} data-review-open>
                <ClipboardCheckIcon /> Kiểm tra CV
                {/* CV gần như trống: chưa hiện điểm (tránh huy hiệu đỏ ngay khi mới mở) */}
                {review.ready && (
                  <span
                    className={cn(
                      'rounded-full px-1.5 text-xs font-semibold tabular-nums',
                      SCORE_BADGE[scoreTone(review.score)],
                    )}
                    aria-label={`${review.score} điểm`}
                  >
                    {review.score}
                  </span>
                )}
              </Button>

              <Button
                variant="outline"
                className="relative"
                onClick={() => void save()}
                disabled={saving || (!dirty && draftId !== null)}
                {...(dirty && !saving ? { title: 'Có thay đổi chưa lưu' } : {})}
              >
                {saving ? <Loader2Icon className="animate-spin" /> : <SaveIcon />}
                {saving ? 'Đang lưu…' : 'Lưu bản nháp'}
                {dirty && !saving && (
                  <span
                    data-unsaved-dot
                    aria-hidden
                    className="absolute -top-1 -right-1 size-2.5 rounded-full bg-orange-500 ring-2 ring-white"
                  />
                )}
              </Button>
              <Button onClick={exportPdf}>
                <FileDownIcon /> Xuất PDF
              </Button>
            </div>
          </div>
        </div>

        <div
          className={cn(
            'mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-6',
            !onPreviewTab &&
              'lg:grid-cols-[minmax(0,1fr)_420px] xl:grid-cols-[minmax(0,1fr)_480px]',
          )}
        >
          <div className="min-w-0 space-y-4">
            {aiEnabled === false && (
              <p className="flex items-center gap-2 rounded-lg border bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
                <InfoIcon className="size-4 shrink-0" />
                Tính năng AI đang tạm tắt. Bạn vẫn soạn và lưu CV bình thường.
              </p>
            )}
            {aiEnabled === true && quota && (
              <p
                className={cn(
                  'text-xs',
                  quota.remaining === 0 ? 'font-medium text-amber-700' : 'text-muted-foreground',
                )}
              >
                {quota.remaining === 0
                  ? 'Bạn đã dùng hết lượt AI hôm nay. Lượt dùng được làm mới lúc 00:00.'
                  : `Còn ${quota.remaining}/${quota.limit} lượt AI hôm nay.`}
              </p>
            )}
            {showSuggestions && (
              <DraftSuggestions cv={cv} onApply={applyDraft} onClose={closeSuggestions} />
            )}

            <Tabs value={tab} onValueChange={changeTab} className="min-w-0">
              {/* Một hàng cuộn ngang trên mọi màn hình; lớp mờ ở mép báo còn tab bị khuất */}
              <div className="relative">
                <TabsList
                  ref={tabsListRef}
                  className="w-full flex-nowrap justify-start overflow-x-auto overflow-y-hidden [scrollbar-width:thin] group-data-horizontal/tabs:h-10"
                >
                  {EDITOR_TABS.map((t) => (
                    <TabsTrigger
                      key={t.id}
                      id={`tab-${t.id}`}
                      value={t.id}
                      className="h-8 flex-none px-3"
                    >
                      {t.label}
                    </TabsTrigger>
                  ))}
                </TabsList>
                <div
                  aria-hidden
                  data-tabs-fade="left"
                  data-visible={tabsFade.left}
                  className="pointer-events-none absolute inset-y-0 left-0 w-8 rounded-l-lg bg-linear-to-r from-muted to-transparent opacity-0 transition-opacity data-[visible=true]:opacity-100"
                />
                <div
                  aria-hidden
                  data-tabs-fade="right"
                  data-visible={tabsFade.right}
                  className="pointer-events-none absolute inset-y-0 right-0 flex w-12 items-center justify-end rounded-r-lg bg-linear-to-l from-muted via-muted/80 to-transparent pr-1 opacity-0 transition-opacity data-[visible=true]:opacity-100"
                >
                  <ChevronRightIcon className="size-4 text-muted-foreground" />
                </div>
              </div>

              {EDITOR_TABS.filter((t) => t.id !== 'preview').map((t) => (
                <TabsContent key={t.id} value={t.id} className="mt-4">
                  <section className="space-y-5 rounded-xl border bg-card p-4 sm:p-5">
                    <div>
                      <h2 className="font-semibold">{t.label}</h2>
                      <p className="text-sm text-muted-foreground">
                        {TAB_INTRO[t.id as Exclude<EditorTabId, 'preview'>]}
                      </p>
                    </div>
                    {t.id === 'personal' && (
                      <PersonalForm basics={cv.basics} onChange={patchBasics} />
                    )}
                    {t.id === 'experience' && (
                      <ExperienceForm items={cv.work} onChange={(work) => patch({ work })} />
                    )}
                    {t.id === 'education' && (
                      <EducationForm
                        items={cv.education}
                        onChange={(education) => patch({ education })}
                      />
                    )}
                    {t.id === 'skills' && (
                      <>
                        <SkillsForm
                          items={cv.skills}
                          onChange={(skills) => patch({ skills })}
                          onSuggestAdd={addSkill}
                          onSuggestRemove={removeSkill}
                        />
                        <LanguagesForm
                          items={cv.languages}
                          onChange={(languages) => patch({ languages })}
                        />
                      </>
                    )}
                    {t.id === 'certificates' && (
                      <CertificatesForm
                        items={cv.certificates}
                        onChange={(certificates) => patch({ certificates })}
                      />
                    )}
                    {t.id === 'awards' && (
                      <AwardsForm items={cv.awards} onChange={(awards) => patch({ awards })} />
                    )}
                    {t.id === 'projects' && (
                      <ProjectsForm
                        items={cv.projects}
                        onChange={(projects) => patch({ projects })}
                      />
                    )}
                    {t.id === 'activities' && (
                      <ActivitiesForm
                        items={cv.activities}
                        onChange={(activities) => patch({ activities })}
                      />
                    )}
                    {t.id === 'interests' && (
                      <InterestsForm
                        items={cv.interests}
                        onChange={(interests) => patch({ interests })}
                      />
                    )}
                  </section>
                </TabsContent>
              ))}

              <TabsContent value="preview" className="mt-4">
                <div
                  className={cn(
                    'mx-auto',
                    reviewOpen
                      ? 'grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start lg:gap-6'
                      : 'max-w-[820px]',
                  )}
                >
                  {reviewOpen && (
                    <div
                      data-review-inline
                      className="min-w-0 scroll-mt-20 lg:sticky lg:top-4 lg:order-2 lg:max-h-[calc(100dvh-2rem)] lg:overflow-auto"
                    >
                      <CvReviewPanel
                        review={review}
                        ai={aiReview}
                        onJump={(field) => jumpToField(field)}
                        onTranslate={() => setTranslateOpen(true)}
                        onClose={() => setReviewOpen(false)}
                      />
                    </div>
                  )}
                  <div className="min-w-0 space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="mr-auto text-sm text-muted-foreground">
                        Bản xem trước khổ A4. Bấm “Xuất PDF” rồi chọn “Lưu thành PDF” trong hộp
                        thoại in.
                      </p>
                      {!reviewOpen && (
                        <Button variant="outline" size="sm" onClick={() => setReviewOpen(true)}>
                          <ClipboardCheckIcon /> Kiểm tra CV
                          {review.ready && ` (${review.score}/100)`}
                        </Button>
                      )}
                    </div>
                    <ScaledPreview cv={cv} />
                  </div>
                </div>
              </TabsContent>
            </Tabs>
          </div>

          {!onPreviewTab && (
            <aside
              className="hidden lg:block"
              aria-label={reviewOpen ? 'Kiểm tra CV' : 'Xem trước trực tiếp'}
            >
              <div className="sticky top-20 max-h-[calc(100dvh-6rem)] space-y-2 overflow-auto pb-4">
                <div className="flex items-center gap-1 rounded-lg bg-muted p-1 text-sm">
                  <button
                    type="button"
                    aria-pressed={!reviewOpen}
                    onClick={() => setReviewOpen(false)}
                    className="flex-1 rounded-md px-3 py-1 font-medium text-muted-foreground aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-sm"
                  >
                    Xem trước trực tiếp
                  </button>
                  <button
                    type="button"
                    aria-pressed={reviewOpen}
                    onClick={() => setReviewOpen(true)}
                    className="flex-1 rounded-md px-3 py-1 font-medium text-muted-foreground aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-sm"
                  >
                    Kiểm tra CV{review.ready && ` (${review.score})`}
                  </button>
                </div>
                {reviewOpen ? (
                  <CvReviewPanel
                    review={review}
                    ai={aiReview}
                    onJump={(field) => jumpToField(field)}
                    onTranslate={() => setTranslateOpen(true)}
                  />
                ) : (
                  <ScaledPreview cv={cv} />
                )}
              </div>
            </aside>
          )}
        </div>
      </div>

      <PlaceholderCheckDialog
        hits={placeholderHits}
        onOpenChange={(open) => !open && setPlaceholderHits(null)}
        onJump={jumpToPlaceholder}
        onExport={() => window.print()}
      />
      <ParseCvDialog
        open={parseOpen}
        onOpenChange={setParseOpen}
        current={cv}
        applyLabel="Áp dụng vào CV"
        onApply={applyParsed}
      />
      <JobMatchDialog
        open={matchOpen}
        onOpenChange={setMatchOpen}
        cv={cv}
        onChange={setCv}
        onJump={jumpFromMatch}
      />
      <TranslateCvDialog
        open={translateOpen}
        onOpenChange={setTranslateOpen}
        cv={cv}
        to={cv.language}
        onApply={applyTranslated}
      />

      {/* Chỉ hiện khi in: trang A4 kích thước thật */}
      <div className="hidden print:block" data-print-preview>
        <CvPreview cv={cv} />
      </div>
    </EditorCvContext.Provider>
  );
}

/** Theo dõi một vùng cuộn ngang: còn nội dung bị khuất ở mép trái / mép phải hay không. */
function useScrollFade(ref: RefObject<HTMLElement | null>) {
  const [fade, setFade] = useState({ left: false, right: false });
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => {
      const max = element.scrollWidth - element.clientWidth;
      const next = { left: element.scrollLeft > 4, right: element.scrollLeft < max - 4 };
      setFade((prev) => (prev.left === next.left && prev.right === next.right ? prev : next));
    };
    // ResizeObserver gọi update ngay lần đầu và mỗi khi đổi kích thước
    const observer = new ResizeObserver(update);
    observer.observe(element);
    element.addEventListener('scroll', update, { passive: true });
    return () => {
      observer.disconnect();
      element.removeEventListener('scroll', update);
    };
  }, [ref]);
  return fade;
}
