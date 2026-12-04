import {
  AI_FEATURES,
  AI_FEATURE_LABELS,
  type AdminStatsResponse,
  type AiFeature,
} from '@cv-assist/cv-schema';
import { AlertCircleIcon, LogOutIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { AdminStatsResult } from '@/lib/server/admin';
import { cn } from '@/lib/utils';

/*
 * Bảng thống kê của /admin/ai (server component, không cần JS trên trình duyệt).
 * Biểu đồ cột một màu cho tổng request mỗi ngày (chi tiết theo tính năng ở bảng bên dưới và
 * trong tooltip khi rê chuột / focus vào cột).
 */

const integer = new Intl.NumberFormat('vi-VN');
const percentFormat = new Intl.NumberFormat('vi-VN', {
  style: 'percent',
  maximumFractionDigits: 1,
});
const decimal = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });

const num = (value: number) => integer.format(value);
const percent = (value: number | null) => (value === null ? '–' : percentFormat.format(value));
const duration = (ms: number | null) =>
  ms === null ? '–' : ms < 1000 ? `${num(ms)} ms` : `${decimal.format(ms / 1000)} giây`;
const usd = (value: number) =>
  new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: value === 0 ? 0 : 2,
    maximumFractionDigits: value === 0 ? 0 : value < 1 ? 4 : 2,
  }).format(value);
const shortDay = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;
const fullDay = (day: string) => `${shortDay(day)}/${day.slice(0, 4)}`;
const featureLabel = (feature: AiFeature) => AI_FEATURE_LABELS[feature];

export function AiStatsDashboard({
  filters,
  result,
}: {
  filters: { from: string; to: string; feature: string; includeTest: boolean };
  result: AdminStatsResult;
}) {
  const data = result.ok ? result.data : null;
  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-8" data-admin-stats>
      <header className="flex flex-wrap items-start gap-3">
        <div className="mr-auto min-w-0">
          <h1 className="text-2xl font-bold">Thống kê AI</h1>
          <p className="text-sm text-muted-foreground">
            Chỉ số liệu meta (không có nội dung CV hay id người dùng). Ngày tính theo giờ Việt Nam.
          </p>
        </div>
        <form method="post" action="/admin/ai/dang-xuat">
          <Button type="submit" variant="outline" size="sm">
            <LogOutIcon /> Đăng xuất
          </Button>
        </form>
      </header>

      <Filters
        from={data?.range.from ?? filters.from}
        to={data?.range.to ?? filters.to}
        feature={data?.range.feature ?? (filters.feature || '')}
        includeTest={data?.testData.included ?? filters.includeTest}
      />

      {!result.ok && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm"
        >
          <AlertCircleIcon className="mt-0.5 size-4 shrink-0 text-destructive" />
          {result.message}
        </p>
      )}

      {data && <StatsBody data={data} />}
    </main>
  );
}

function Filters({
  from,
  to,
  feature,
  includeTest,
}: {
  from: string;
  to: string;
  feature: string;
  includeTest: boolean;
}) {
  return (
    <form
      method="get"
      action="/admin/ai"
      className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-3"
      aria-label="Bộ lọc"
      data-admin-filters
    >
      <label className="space-y-1 text-sm">
        <span className="block font-medium">Từ ngày</span>
        <Input type="date" name="from" defaultValue={from} className="w-40" />
      </label>
      <label className="space-y-1 text-sm">
        <span className="block font-medium">Đến ngày</span>
        <Input type="date" name="to" defaultValue={to} className="w-40" />
      </label>
      <label className="space-y-1 text-sm">
        <span className="block font-medium">Tính năng</span>
        <select
          name="feature"
          defaultValue={feature}
          className="h-8 w-48 rounded-lg border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <option value="">Tất cả tính năng</option>
          {AI_FEATURES.map((f) => (
            <option key={f} value={f}>
              {featureLabel(f)}
            </option>
          ))}
        </select>
      </label>
      <label className="flex h-8 items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="includeTest"
          value="true"
          defaultChecked={includeTest}
          className="size-4 accent-brand"
          data-admin-include-test
        />
        Gồm cả dữ liệu thử nghiệm
      </label>
      <Button type="submit">Xem</Button>
    </form>
  );
}

function StatsBody({ data }: { data: AdminStatsResponse }) {
  const { totals } = data;
  const shownFeatures = AI_FEATURES.filter((f) => data.features.some((row) => row.feature === f));
  return (
    <>
      <p className="text-sm text-muted-foreground" data-admin-range>
        Từ {fullDay(data.range.from)} đến {fullDay(data.range.to)}
        {data.range.feature ? ` · ${featureLabel(data.range.feature)}` : ' · tất cả tính năng'}
        <span data-admin-test-data={data.testData.requests}>
          {data.testData.included
            ? ` · gồm cả ${num(data.testData.requests)} request thử nghiệm`
            : data.testData.requests > 0
              ? ` · đã loại ${num(data.testData.requests)} request thử nghiệm`
              : ''}
        </span>
      </p>

      <section aria-label="Số liệu chính" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tile label="Request" value={num(totals.requests)} id="requests" />
        <Tile label="Người dùng khác nhau" value={num(totals.users)} id="users" />
        <Tile
          label="Tỉ lệ lỗi"
          value={percent(totals.errorRate)}
          note={`${num(totals.errors)} lỗi`}
          id="error-rate"
        />
        <Tile
          label="Chuyển model dự phòng"
          value={percent(totals.fallbackRate)}
          note={`${num(totals.fallbacks)}/${num(totals.modelCalls)} lần gọi model`}
          id="fallback-rate"
        />
        <Tile
          label="Bị chặn vì hết lượt"
          value={num(totals.rateLimited)}
          note="RATE_LIMITED"
          id="rate-limited"
        />
        <Tile
          label="Độ trễ p50 / p95"
          value={`${duration(totals.latencyP50Ms)} / ${duration(totals.latencyP95Ms)}`}
          note="request gọi model thành công"
          id="latency"
        />
        <Tile
          label="Token vào / ra"
          value={`${num(totals.inputTokens)} / ${num(totals.outputTokens)}`}
          id="tokens"
        />
        <Tile
          label="Chi phí ước tính"
          value={usd(data.cost.estimatedUsd)}
          note="ước tính, giá có thể thay đổi"
          id="cost"
        />
        <Tile
          label="Cache /skills"
          value={percent(data.skillsCache.hitRate)}
          note={`${num(data.skillsCache.hits)} trúng / ${num(data.skillsCache.misses)} gọi model`}
          id="skills-cache"
        />
        <Tile
          label="Tỉ lệ bấm “Dùng”"
          value={percent(totals.feedback.acceptRate)}
          note={`${num(totals.feedback.accepted)}/${num(totals.feedback.total)} lần bấm`}
          id="accept-rate"
        />
      </section>

      <DailyChart daily={data.daily} />

      <Panel title="Theo ngày" id="daily">
        <Table
          head={['Ngày', 'Request', 'Người dùng', ...shownFeatures.map(featureLabel)]}
          rows={data.daily.map((d) => [
            fullDay(d.day),
            num(d.requests),
            num(d.users),
            ...shownFeatures.map((f) => num(d.byFeature[f] ?? 0)),
          ])}
        />
      </Panel>

      <Panel title="Theo tính năng" id="features">
        {data.features.length === 0 ? (
          <Empty />
        ) : (
          <Table
            head={[
              'Tính năng',
              'Request',
              'Người dùng',
              'Lỗi',
              'Chuyển model',
              'Hết lượt',
              'p50',
              'p95',
              'Token vào',
              'Token ra',
              'Chi phí ước tính',
              'Bấm “Dùng”',
            ]}
            rows={data.features.map((f) => [
              featureLabel(f.feature),
              num(f.requests),
              num(f.users),
              `${percent(f.errorRate)} (${num(f.errors)})`,
              `${percent(f.fallbackRate)} (${num(f.fallbacks)})`,
              num(f.rateLimited),
              duration(f.latencyP50Ms),
              duration(f.latencyP95Ms),
              num(f.inputTokens),
              num(f.outputTokens),
              usd(f.estimatedCostUsd),
              f.feedback.total
                ? `${percent(f.feedback.acceptRate)} (${num(f.feedback.accepted)}/${num(f.feedback.total)})`
                : '–',
            ])}
            rowIds={data.features.map((f) => f.feature)}
          />
        )}
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Lỗi theo mã" id="errors">
          {data.errors.length === 0 ? (
            <Empty text="Không có lỗi." />
          ) : (
            <Table
              head={['Mã lỗi', 'Số lần', 'Trên tổng request']}
              rows={data.errors.map((e) => [e.code, num(e.count), percent(e.share)])}
            />
          )}
        </Panel>
        <Panel title="Theo model" id="models">
          {data.models.length === 0 ? (
            <Empty />
          ) : (
            <Table
              head={['Model', 'Request', 'Token vào', 'Token ra', 'Chi phí ước tính']}
              rows={data.models.map((m) => [
                m.model,
                num(m.requests),
                num(m.inputTokens),
                num(m.outputTokens),
                m.estimatedCostUsd === null ? 'chưa có giá' : usd(m.estimatedCostUsd),
              ])}
            />
          )}
        </Panel>
      </div>

      <section
        aria-label="Ghi chú"
        className="space-y-1.5 rounded-xl border bg-muted/40 p-4 text-xs text-muted-foreground"
        data-admin-notes
      >
        <p>
          <strong className="text-foreground">Chi phí là ước tính</strong> theo bảng giá trong
          config của api (<code>config/model-prices.ts</code>, đối chiếu ngày{' '}
          {fullDay(data.cost.pricesCheckedAt)}). Giá có thể thay đổi; số chính xác xem ở hóa đơn của
          provider.
          {data.cost.unpricedModels.length > 0 &&
            ` Chưa có giá, không tính vào tổng: ${data.cost.unpricedModels.join(', ')}.`}
        </p>
        <p>
          Lỗi: mọi request kết thúc bằng lỗi (kể cả dữ liệu sai, AI đang tắt), không tính hết lượt.
          Chuyển model dự phòng: trên số lần đã gọi model. Độ trễ: chỉ request gọi model thành công.
          Cache /skills: trúng cache / (trúng + gọi model thành công). Bấm “Dùng”: số lần bấm Dùng
          trên tổng số lần bấm Dùng hoặc Bỏ qua.
        </p>
        <p>
          Dữ liệu thử nghiệm: request khi api chạy provider giả (mock) và request có id người dùng
          bắt đầu bằng <code>smoke-</code>, <code>eval-</code>, <code>e2e-</code>. Mặc định không
          tính vào mọi số liệu trên (kể cả tỉ lệ bấm “Dùng”); tick “Gồm cả dữ liệu thử nghiệm” để
          xem cả.
        </p>
      </section>
    </>
  );
}

function Tile({
  label,
  value,
  note,
  id,
}: {
  label: string;
  value: string;
  note?: string;
  id: string;
}) {
  return (
    <div className="min-w-0 rounded-xl border bg-card p-3" data-admin-tile={id}>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-lg font-semibold break-words tabular-nums sm:text-xl" data-value>
        {value}
      </p>
      {note && <p className="mt-0.5 text-xs break-words text-muted-foreground">{note}</p>}
    </div>
  );
}

function Panel({ title, id, children }: { title: string; id: string; children: ReactNode }) {
  return (
    <section
      aria-labelledby={`admin-${id}`}
      className="min-w-0 space-y-3 rounded-xl border bg-card p-4"
      data-admin-panel={id}
    >
      <h2 id={`admin-${id}`} className="font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

const Empty = ({ text = 'Chưa có request nào trong khoảng này.' }: { text?: string }) => (
  <p className="text-sm text-muted-foreground">{text}</p>
);

function Table({ head, rows, rowIds }: { head: string[]; rows: string[][]; rowIds?: string[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm tabular-nums">
        <thead>
          <tr className="border-b text-left text-xs text-muted-foreground">
            {head.map((h, i) => (
              <th
                key={h}
                scope="col"
                className={cn('px-2 py-1.5 font-medium whitespace-nowrap', i > 0 && 'text-right')}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => (
            <tr key={rowIds?.[r] ?? r} className="border-b last:border-0" data-row={rowIds?.[r]}>
              {row.map((cell, i) =>
                i === 0 ? (
                  <th
                    key={i}
                    scope="row"
                    className="px-2 py-1.5 text-left font-medium whitespace-nowrap"
                  >
                    {cell}
                  </th>
                ) : (
                  <td key={i} className="px-2 py-1.5 text-right whitespace-nowrap">
                    {cell}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Làm tròn lên số "đẹp" cho đỉnh trục, nửa của nó vẫn là số nguyên: 208 → 300, 7 → 8. */
function niceCeil(value: number): number {
  if (value <= 10) return Math.max(2, Math.ceil(value / 2) * 2);
  const power = 10 ** Math.floor(Math.log10(value));
  const step = [1, 1.2, 1.6, 2, 3, 4, 5, 6, 8, 10].find((m) => m * power >= value) ?? 10;
  return Math.round(step * power);
}

/** Cột tổng request mỗi ngày (một màu, không cần chú giải); rê chuột/focus để xem chi tiết. */
function DailyChart({ daily }: { daily: AdminStatsResponse['daily'] }) {
  const top = niceCeil(Math.max(0, ...daily.map((d) => d.requests)));
  const labelEvery = Math.ceil(daily.length / 10);
  return (
    <Panel title="Request mỗi ngày" id="chart">
      <div className="flex gap-2">
        <div
          aria-hidden
          className="flex h-40 w-8 shrink-0 flex-col justify-between text-right text-xs text-muted-foreground tabular-nums"
        >
          <span className="-translate-y-1/2">{num(top)}</span>
          <span className="-translate-y-1/2">{num(top / 2)}</span>
          <span className="translate-y-1/2">0</span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative h-40 border-b border-border">
            <div aria-hidden className="absolute inset-x-0 top-0 border-t border-border/70" />
            <div aria-hidden className="absolute inset-x-0 top-1/2 border-t border-border/70" />
            <ol className="absolute inset-0 flex items-end justify-around gap-0.5" data-admin-chart>
              {daily.map((d) => {
                const features = AI_FEATURES.filter((f) => (d.byFeature[f] ?? 0) > 0);
                const summary = `${fullDay(d.day)}: ${num(d.requests)} request, ${num(d.users)} người dùng`;
                return (
                  <li
                    key={d.day}
                    tabIndex={0}
                    aria-label={summary}
                    className="group relative flex h-full max-w-6 min-w-0 flex-1 items-end justify-center rounded-t outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  >
                    <span
                      className="block w-full rounded-t bg-brand group-hover:bg-brand-strong group-focus-visible:bg-brand-strong"
                      style={{
                        height: d.requests ? `max(2px, ${(d.requests / top) * 100}%)` : 0,
                      }}
                    />
                    <span
                      role="tooltip"
                      className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden w-max max-w-52 -translate-x-1/2 rounded-lg border bg-popover px-2.5 py-1.5 text-xs shadow-md group-hover:block group-focus-visible:block"
                    >
                      <span className="block font-medium">{fullDay(d.day)}</span>
                      <span className="block tabular-nums">
                        {num(d.requests)} request · {num(d.users)} người dùng
                      </span>
                      {features.map((f) => (
                        <span key={f} className="block text-muted-foreground tabular-nums">
                          {featureLabel(f)}: {num(d.byFeature[f] ?? 0)}
                        </span>
                      ))}
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>
          <div
            aria-hidden
            className="mt-1 flex justify-around gap-0.5 text-xs text-muted-foreground"
          >
            {daily.map((d, i) => (
              <span key={d.day} className="max-w-6 min-w-0 flex-1 text-center whitespace-nowrap">
                {i % labelEvery === 0 ? shortDay(d.day) : ''}
              </span>
            ))}
          </div>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Rê chuột hoặc dùng phím Tab vào từng cột để xem chi tiết theo tính năng; số liệu đầy đủ ở
        bảng “Theo ngày”.
      </p>
    </Panel>
  );
}
