'use client';

import {
  EDITOR_TABS,
  LANGUAGE_LABELS,
  TEMPLATE_OPTIONS,
  type Basics,
  type Cv,
  type EditorTabId,
  type Template,
} from '@cv-assist/cv-schema';
import { SAMPLE_CV_EN, SAMPLE_CV_VI } from '@cv-assist/cv-schema/samples';
import {
  ChevronDownIcon,
  FileDownIcon,
  FileUpIcon,
  FlaskConicalIcon,
  SaveIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { CvPreview } from '@/components/preview/cv-preview';
import { ScaledPreview } from '@/components/preview/scaled-preview';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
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
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { yearsLabel } from '@/data/orientation';
import { cn } from '@/lib/utils';
import {
  ActivitiesForm,
  AwardsForm,
  CertificatesForm,
  EducationForm,
  ExperienceForm,
  ProjectsForm,
} from './sections/list-sections';
import { PersonalForm } from './sections/personal-form';
import { InterestsForm, SkillsForm } from './sections/skills-interests';

const TAB_INTRO: Record<Exclude<EditorTabId, 'preview'>, string> = {
  personal: 'Thông tin liên hệ và mục tiêu nghề nghiệp.',
  experience: 'Liệt kê công việc từ gần nhất đến xa nhất.',
  education: 'Trường, chuyên ngành và bằng cấp.',
  skills: 'Kỹ năng chuyên môn, công cụ và kỹ năng mềm.',
  certificates: 'Chứng chỉ nghề nghiệp, ngoại ngữ, tin học…',
  awards: 'Giải thưởng, danh hiệu, học bổng.',
  projects: 'Dự án tiêu biểu, kể cả dự án cá nhân.',
  activities: 'Hoạt động ngoại khóa, tình nguyện, câu lạc bộ.',
  interests: 'Sở thích cá nhân (không bắt buộc).',
};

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
    cv.certificates.length ||
    cv.awards.length ||
    cv.projects.length ||
    cv.activities.length ||
    cv.interests.length,
  );
}

/** Nút tạm tắt kèm chú thích "Sắp có" (nút disabled không nhận hover nên bọc trong span). */
function ComingSoon({ children, note }: { children: ReactNode; note: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0} className="inline-flex rounded-lg">
          {children}
        </span>
      </TooltipTrigger>
      <TooltipContent>{note}</TooltipContent>
    </Tooltip>
  );
}

export function CvEditor({ initialCv }: { initialCv: Cv }) {
  const [cv, setCv] = useState<Cv>(initialCv);
  const [tab, setTab] = useState<EditorTabId>('personal');

  const patch = useCallback((changes: Partial<Cv>) => setCv((c) => ({ ...c, ...changes })), []);
  const patchBasics = useCallback(
    (changes: Partial<Basics>) => setCv((c) => ({ ...c, basics: { ...c.basics, ...changes } })),
    [],
  );

  function loadSample(sample: Cv) {
    if (hasContent(cv) && !window.confirm('Thay toàn bộ nội dung đang soạn bằng CV mẫu?')) return;
    // Giữ mẫu và định hướng người dùng đã chọn; lấy ngôn ngữ của CV mẫu
    setCv({ ...sample, template: cv.template, target: cv.target });
    toast.success(`Đã nạp CV mẫu (${LANGUAGE_LABELS[sample.language]}).`);
  }

  const targetSummary = [
    cv.target.industry,
    cv.target.specialization,
    yearsLabel(cv.target.yearsOfExperience),
  ]
    .filter(Boolean)
    .join(' · ');
  const onPreviewTab = tab === 'preview';

  return (
    <>
      <div className="print:hidden">
        <div className="border-b bg-white">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 px-4 py-3">
            <div className="mr-auto min-w-0">
              <h1 className="text-lg font-semibold">Trình soạn CV</h1>
              <p className="truncate text-xs text-muted-foreground">
                {targetSummary || (
                  <Link href="/tao-cv/ai" className="underline underline-offset-2">
                    Chọn định hướng nghề nghiệp
                  </Link>
                )}
              </p>
            </div>

            <Select
              value={cv.template}
              onValueChange={(value) => patch({ template: value as Template })}
            >
              <SelectTrigger className="w-44" aria-label="Mẫu CV">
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

            <Badge variant="outline" className="h-8 px-3">
              Ngôn ngữ CV: {LANGUAGE_LABELS[cv.language]}
            </Badge>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline">
                  <FlaskConicalIcon /> Nạp CV mẫu <ChevronDownIcon />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>Dữ liệu giả để thử giao diện</DropdownMenuLabel>
                <DropdownMenuItem onSelect={() => loadSample(SAMPLE_CV_VI)}>
                  CV mẫu tiếng Việt
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => loadSample(SAMPLE_CV_EN)}>
                  CV mẫu tiếng Anh
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <ComingSoon note="Sắp có: tải CV lên để tự điền thông tin">
              <Button variant="outline" disabled>
                <FileUpIcon /> Up CV có sẵn
              </Button>
            </ComingSoon>
            <ComingSoon note="Sắp có: lưu bản nháp vào hệ thống">
              <Button variant="outline" disabled>
                <SaveIcon /> Lưu bản nháp
              </Button>
            </ComingSoon>
            <Button onClick={() => window.print()}>
              <FileDownIcon /> Xuất PDF
            </Button>
          </div>
        </div>

        <div
          className={cn(
            'mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-6',
            !onPreviewTab &&
              'lg:grid-cols-[minmax(0,1fr)_420px] xl:grid-cols-[minmax(0,1fr)_480px]',
          )}
        >
          <Tabs
            value={tab}
            onValueChange={(value) => setTab(value as EditorTabId)}
            className="min-w-0"
          >
            {/* 10 tab: cho xuống dòng; ghi đè chiều cao cố định (h-8) của TabsList mặc định */}
            <TabsList className="w-full flex-wrap justify-start gap-0.5 group-data-horizontal/tabs:h-auto">
              {EDITOR_TABS.map((t) => (
                <TabsTrigger key={t.id} value={t.id} className="h-8 flex-none px-2.5">
                  {t.label}
                </TabsTrigger>
              ))}
            </TabsList>

            {EDITOR_TABS.filter((t) => t.id !== 'preview').map((t) => (
              <TabsContent key={t.id} value={t.id} className="mt-4">
                <section className="space-y-5 rounded-xl border bg-card p-5">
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
                    <SkillsForm items={cv.skills} onChange={(skills) => patch({ skills })} />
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
              <div className="mx-auto max-w-[820px] space-y-3">
                <p className="text-sm text-muted-foreground">
                  Bản xem trước khổ A4. Bấm “Xuất PDF” rồi chọn “Lưu thành PDF” trong hộp thoại in.
                </p>
                <ScaledPreview cv={cv} />
              </div>
            </TabsContent>
          </Tabs>

          {!onPreviewTab && (
            <aside className="hidden lg:block" aria-label="Xem trước trực tiếp">
              <div className="sticky top-20 max-h-[calc(100dvh-6rem)] space-y-2 overflow-auto pb-4">
                <p className="text-sm font-medium">Xem trước trực tiếp</p>
                <ScaledPreview cv={cv} />
              </div>
            </aside>
          )}
        </div>
      </div>

      {/* Chỉ hiện khi in: trang A4 kích thước thật */}
      <div className="hidden print:block">
        <CvPreview cv={cv} />
      </div>
    </>
  );
}
