import { CvSchema, TEMPLATES, createEmptyCv, type Cv, type Template } from '@cv-assist/cv-schema';
import { SAMPLE_CV_EN, SAMPLE_CV_VI } from '@cv-assist/cv-schema/samples';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CvEditor } from '@/components/editor/cv-editor';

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
  // Phase 0 chỉ có bản nháp tạm "demo" (dữ liệu nằm trong trình duyệt); Phase 1 lưu vào database
  if (draftId !== 'demo') notFound();
  return <CvEditor initialCv={initialCvFrom(await searchParams)} />;
}
