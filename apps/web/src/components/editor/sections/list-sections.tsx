'use client';

import {
  LIMITS,
  createListItem,
  type Activity,
  type Award,
  type Certificate,
  type Education,
  type Project,
  type Work,
} from '@cv-assist/cv-schema';
import { AiBulletsAssist } from '@/components/cv-ai/ai-bullets';
import { AiTextareaField } from '@/components/cv-ai/ai-text-field';
import { ChipInput } from '../chip-input';
import { useEditorCv } from '../editor-context';
import {
  DateRangeFields,
  HighlightsField,
  MonthYearField,
  TextAreaField,
  TextField,
} from '../fields';
import { ListEditor } from '../list-editor';

/* Form cho các tab dạng danh sách: Kinh nghiệm, Học vấn, Chứng chỉ, Giải thưởng, Dự án, Hoạt động. */

export function ExperienceForm({
  items,
  onChange,
}: {
  items: readonly Work[];
  onChange: (items: Work[]) => void;
}) {
  const { language } = useEditorCv();
  return (
    <ListEditor
      section="work"
      items={items}
      onChange={onChange}
      create={() => createListItem('work')}
      max={LIMITS.items.work}
      addLabel="Thêm kinh nghiệm"
      emptyText="Chưa có kinh nghiệm nào. Thêm công việc gần nhất trước."
      itemTitle={(w, i) => w.position || w.name || `Kinh nghiệm ${i + 1}`}
      renderItem={(w, update) => (
        <>
          <TextField
            name="position"
            label="Vị trí"
            value={w.position}
            onChange={(position) => update({ position })}
            maxLength={LIMITS.mediumText}
          />
          <TextField
            name="name"
            label="Công ty"
            value={w.name}
            onChange={(name) => update({ name })}
            maxLength={LIMITS.mediumText}
          />
          <TextField
            name="location"
            label="Địa điểm"
            value={w.location}
            onChange={(location) => update({ location })}
            maxLength={LIMITS.city}
            className="sm:col-span-2"
          />
          <DateRangeFields value={w} onChange={update} currentLabel="Tôi đang làm ở đây" />
          <AiTextareaField
            name="summary"
            label="Mô tả công việc"
            value={w.summary}
            onChange={(summary) => update({ summary })}
            maxLength={LIMITS.description}
            className="sm:col-span-2"
            placeholder="Bạn phụ trách việc gì, làm với ai, dùng công cụ gì…"
            language={language}
            item="work.summary"
          />
          <AiBulletsAssist
            section="experience"
            title={w.position}
            organization={w.name}
            description={w.summary}
            highlights={w.highlights}
            onChange={(highlights) => update({ highlights })}
            language={language}
            item="work.highlights"
          >
            {({ button, panel }) => (
              <div className="space-y-2 sm:col-span-2">
                <HighlightsField
                  name="highlights"
                  label="Thành tích nổi bật (gạch đầu dòng)"
                  value={w.highlights}
                  onChange={(highlights) => update({ highlights })}
                  placeholder="Mở đầu bằng động từ và nêu kết quả, ví dụ: Giảm 20% thời gian xử lý đơn hàng…"
                  aside={button}
                />
                {panel}
              </div>
            )}
          </AiBulletsAssist>
        </>
      )}
    />
  );
}

export function EducationForm({
  items,
  onChange,
}: {
  items: readonly Education[];
  onChange: (items: Education[]) => void;
}) {
  return (
    <ListEditor
      section="education"
      items={items}
      onChange={onChange}
      create={() => createListItem('education')}
      max={LIMITS.items.education}
      addLabel="Thêm học vấn"
      emptyText="Chưa có thông tin học vấn."
      itemTitle={(e, i) => e.institution || `Học vấn ${i + 1}`}
      renderItem={(e, update) => (
        <>
          <TextField
            name="institution"
            label="Trường"
            value={e.institution}
            onChange={(institution) => update({ institution })}
            maxLength={LIMITS.mediumText}
            className="sm:col-span-2"
          />
          <TextField
            name="studyType"
            label="Bằng cấp"
            value={e.studyType}
            onChange={(studyType) => update({ studyType })}
            maxLength={LIMITS.shortText}
            placeholder="Cử nhân, Kỹ sư, Thạc sĩ…"
          />
          <TextField
            name="area"
            label="Chuyên ngành"
            value={e.area}
            onChange={(area) => update({ area })}
            maxLength={LIMITS.mediumText}
          />
          <DateRangeFields value={e} onChange={update} currentLabel="Tôi đang học ở đây" />
          <TextField
            name="score"
            label="Điểm trung bình (GPA)"
            value={e.score}
            onChange={(score) => update({ score })}
            maxLength={LIMITS.score}
            placeholder="3.6/4"
          />
          <TextAreaField
            name="summary"
            label="Ghi chú"
            value={e.summary}
            onChange={(summary) => update({ summary })}
            maxLength={LIMITS.description}
            rows={3}
            className="sm:col-span-2"
            placeholder="Học bổng, đề tài tốt nghiệp, môn học liên quan…"
          />
        </>
      )}
    />
  );
}

export function CertificatesForm({
  items,
  onChange,
}: {
  items: readonly Certificate[];
  onChange: (items: Certificate[]) => void;
}) {
  return (
    <ListEditor
      section="certificates"
      items={items}
      onChange={onChange}
      create={() => createListItem('certificates')}
      max={LIMITS.items.certificates}
      addLabel="Thêm chứng chỉ"
      emptyText="Chưa có chứng chỉ nào."
      itemTitle={(c, i) => c.name || `Chứng chỉ ${i + 1}`}
      renderItem={(c, update) => (
        <>
          <TextField
            name="name"
            label="Tên chứng chỉ"
            value={c.name}
            onChange={(name) => update({ name })}
            maxLength={LIMITS.mediumText}
            className="sm:col-span-2"
          />
          <TextField
            name="issuer"
            label="Đơn vị cấp"
            value={c.issuer}
            onChange={(issuer) => update({ issuer })}
            maxLength={LIMITS.mediumText}
          />
          <MonthYearField
            name="date"
            label="Ngày cấp"
            value={c.date}
            onChange={(date) => update({ date })}
          />
          <TextField
            name="credentialId"
            label="Mã chứng chỉ"
            value={c.credentialId}
            onChange={(credentialId) => update({ credentialId })}
            maxLength={LIMITS.credentialId}
          />
          <TextField
            name="url"
            label="Đường dẫn xác minh"
            type="url"
            value={c.url}
            onChange={(url) => update({ url })}
            maxLength={LIMITS.url}
            placeholder="https://"
          />
        </>
      )}
    />
  );
}

export function AwardsForm({
  items,
  onChange,
}: {
  items: readonly Award[];
  onChange: (items: Award[]) => void;
}) {
  return (
    <ListEditor
      section="awards"
      items={items}
      onChange={onChange}
      create={() => createListItem('awards')}
      max={LIMITS.items.awards}
      addLabel="Thêm giải thưởng"
      emptyText="Chưa có giải thưởng nào."
      itemTitle={(a, i) => a.title || `Giải thưởng ${i + 1}`}
      renderItem={(a, update) => (
        <>
          <TextField
            name="title"
            label="Tên giải thưởng"
            value={a.title}
            onChange={(title) => update({ title })}
            maxLength={LIMITS.mediumText}
            className="sm:col-span-2"
          />
          <TextField
            name="awarder"
            label="Đơn vị trao tặng"
            value={a.awarder}
            onChange={(awarder) => update({ awarder })}
            maxLength={LIMITS.mediumText}
          />
          <MonthYearField
            name="date"
            label="Thời gian"
            value={a.date}
            onChange={(date) => update({ date })}
          />
          <TextAreaField
            name="summary"
            label="Mô tả"
            value={a.summary}
            onChange={(summary) => update({ summary })}
            maxLength={LIMITS.description}
            rows={3}
            className="sm:col-span-2"
          />
        </>
      )}
    />
  );
}

export function ProjectsForm({
  items,
  onChange,
}: {
  items: readonly Project[];
  onChange: (items: Project[]) => void;
}) {
  const { language } = useEditorCv();
  return (
    <ListEditor
      section="projects"
      items={items}
      onChange={onChange}
      create={() => createListItem('projects')}
      max={LIMITS.items.projects}
      addLabel="Thêm dự án"
      emptyText="Chưa có dự án nào."
      itemTitle={(p, i) => p.name || `Dự án ${i + 1}`}
      renderItem={(p, update) => (
        <>
          <TextField
            name="name"
            label="Tên dự án"
            value={p.name}
            onChange={(name) => update({ name })}
            maxLength={LIMITS.mediumText}
            className="sm:col-span-2"
          />
          <TextField
            name="role"
            label="Vai trò"
            value={p.role}
            onChange={(role) => update({ role })}
            maxLength={LIMITS.shortText}
          />
          <TextField
            name="entity"
            label="Khách hàng / Tổ chức"
            value={p.entity}
            onChange={(entity) => update({ entity })}
            maxLength={LIMITS.mediumText}
          />
          <DateRangeFields value={p} onChange={update} currentLabel="Dự án đang thực hiện" />
          <AiTextareaField
            name="description"
            label="Mô tả dự án"
            value={p.description}
            onChange={(description) => update({ description })}
            maxLength={LIMITS.description}
            className="sm:col-span-2"
            language={language}
            item="projects.description"
          />
          <AiBulletsAssist
            section="project"
            title={[p.name, p.role].filter(Boolean).join(' – ')}
            organization={p.entity}
            description={p.description}
            highlights={p.highlights}
            onChange={(highlights) => update({ highlights })}
            language={language}
            item="projects.highlights"
          >
            {({ button, panel }) => (
              <div className="space-y-2 sm:col-span-2">
                <HighlightsField
                  name="highlights"
                  label="Đóng góp nổi bật (gạch đầu dòng)"
                  value={p.highlights}
                  onChange={(highlights) => update({ highlights })}
                  aside={button}
                />
                {panel}
              </div>
            )}
          </AiBulletsAssist>
          <ChipInput
            name="keywords"
            label="Công nghệ sử dụng"
            values={p.keywords}
            onAdd={(keyword) => update({ keywords: [...p.keywords, keyword] })}
            onRemove={(index) => update({ keywords: p.keywords.filter((_, i) => i !== index) })}
            max={LIMITS.keywordsPerItem}
            maxLength={LIMITS.keyword}
            placeholder="Ví dụ: React"
            className="sm:col-span-2"
          />
          <TextField
            name="url"
            label="Đường dẫn"
            type="url"
            value={p.url}
            onChange={(url) => update({ url })}
            maxLength={LIMITS.url}
            placeholder="https://"
            className="sm:col-span-2"
          />
        </>
      )}
    />
  );
}

export function ActivitiesForm({
  items,
  onChange,
}: {
  items: readonly Activity[];
  onChange: (items: Activity[]) => void;
}) {
  const { language } = useEditorCv();
  return (
    <ListEditor
      section="activities"
      items={items}
      onChange={onChange}
      create={() => createListItem('activities')}
      max={LIMITS.items.activities}
      addLabel="Thêm hoạt động"
      emptyText="Chưa có hoạt động nào (ngoại khóa, tình nguyện, câu lạc bộ…)."
      itemTitle={(a, i) => a.position || a.organization || `Hoạt động ${i + 1}`}
      renderItem={(a, update) => (
        <>
          <TextField
            name="organization"
            label="Tổ chức"
            value={a.organization}
            onChange={(organization) => update({ organization })}
            maxLength={LIMITS.mediumText}
          />
          <TextField
            name="position"
            label="Vai trò"
            value={a.position}
            onChange={(position) => update({ position })}
            maxLength={LIMITS.mediumText}
          />
          <DateRangeFields value={a} onChange={update} currentLabel="Tôi đang tham gia" />
          <AiTextareaField
            name="summary"
            label="Mô tả"
            value={a.summary}
            onChange={(summary) => update({ summary })}
            maxLength={LIMITS.description}
            rows={3}
            className="sm:col-span-2"
            language={language}
            item="activities.summary"
          />
          <HighlightsField
            name="highlights"
            label="Đóng góp nổi bật (gạch đầu dòng)"
            value={a.highlights}
            onChange={(highlights) => update({ highlights })}
            className="sm:col-span-2"
          />
        </>
      )}
    />
  );
}
