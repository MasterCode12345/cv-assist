import { CvSchema, TEMPLATES, createEmptyCv, type Cv, type Template } from '@cv-assist/cv-schema';
import { SAMPLE_CV_EN, SAMPLE_CV_VI } from '@cv-assist/cv-schema/samples';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CvEditor } from '@/components/editor/cv-editor';
import { loadDraft } from '@/lib/server/drafts';

export const metadata: Metadata = { title: 'Trình soạn CV · cv-assist (bản demo)' };

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? '';

/**
 * Dựng CV ban đầu từ lựa chọn ở màn "AI hỗ trợ tạo CV"; tham số sai thì bỏ qua.
 * `?mau=vi|en` mở sẵn CV mẫu (dữ liệu giả), tiện để chia sẻ link demo.
 */
function initialCvFrom(params: Record<string, string | string[] | undefined>): Cv {
  const templateParam = first(params.template);
  const template: Template = (TEMPLATES as readonly string[]).includes(templateParam)
    ? (templateParam as Template)
    : 'modern';
  const sample = { vi: SAMPLE_CV_VI, en: SAMPLE_CV_EN }[first(params.mau)];
  if (sample) return templateParam ? { ...sample, template } : sample;

  const yearsParam = first(params.years);
  const parsed = CvSchema.safeParse({
    template,
    target: {
      industry: first(params.industry),
      specialization: first(params.specialization),
      yearsOfExperience: yearsParam === '' ? null : Number(yearsParam),
    },
  });
  return parsed.success ? parsed.data : createEmptyCv({ template });
}

export default async function EditorPage({
  params,
  searchParams,
}: PageProps<'/tao-cv/soan/[draftId]'>) {
  const { draftId } = await params;
  const query = await searchParams;
  // "demo": bản nháp tạm trong trình duyệt (CV mẫu, ?mau=vi|en); bấm "Lưu bản nháp" sẽ tạo bản nháp thật
  if (draftId === 'demo') return <CvEditor initialCv={initialCvFrom(query)} draftId={null} />;

  const draft = await loadDraft(draftId);
  if (!draft) notFound();
  return (
    <CvEditor
      key={draft.id}
      initialCv={draft.cv}
      draftId={draft.id}
      savedAt={draft.updatedAt}
      // ?goi-y=1: vừa tạo từ "Tiếp tục với AI" → hiện bước gợi ý của AI
      suggest={first(query['goi-y']) === '1'}
    />
  );
}
