"use client";

import { Fragment, useCallback, useEffect, useState } from "react";
function prettyBody(s: string): string {
  const t = s.trim();
  if (!t.startsWith("{") && !t.startsWith("[")) return s;
  try {
    return JSON.stringify(JSON.parse(t), null, 2);
  } catch {
    return s;
  }
}

const TRUNCATION_MARKER = "[TRUNCATED";

import { Activity, ChevronDown, ChevronRight, ListFilter } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { apiGet } from "@/lib/api";

interface RequestLogItem {
  id: number;
  timestamp: string;
  method: string;
  path: string;
  query_string: string | null;
  status_code: number | null;
  duration_ms: number | null;
  user_agent: string | null;
  remote_addr: string | null;
  role: string | null;
  user_id: string | null;
  user_name: string | null;
  req_bytes: number | null;
  res_bytes: number | null;
  error_note: string | null;
  request_payload: string | null;
  response_payload: string | null;
}

interface RequestLogResponse {
  items: RequestLogItem[];
  total: number;
  page: number;
  per_page: number;
}

interface PathSummary {
  path: string;
  avg_ms: number;
  max_ms: number;
  cnt: number;
}

interface UserSummary {
  user_name: string;
  cnt: number;
}

interface SummaryResponse {
  counts: { total: number; c4xx: number; c5xx: number; avg_ms: number; max_ms: number };
  top_slow: PathSummary[];
  top_users: UserSummary[];
}

const PER_PAGE = 25;

function todayStr(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

function fmtDateTime(iso: string): string {
  if (!iso) return "-";
  const d = new Date(iso.includes("T") ? iso + (iso.endsWith("Z") ? "" : "Z") : iso.replace(" ", "T") + "Z");
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString("id-ID", { dateStyle: "short", timeStyle: "medium" });
}

function statusBadgeClass(status: number | null): string {
  if (status == null) return "";
  if (status >= 500) return "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200";
  if (status >= 400) return "bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200";
  if (status >= 200 && status < 300) return "bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200";
  return "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200";
}

export default function LogApiPage() {
  const [dateFrom, setDateFrom] = useState(todayStr());
  const [dateTo, setDateTo] = useState(todayStr());
  const [userId, setUserId] = useState("");
  const [pathFilter, setPathFilter] = useState("");
  const [statusClass, setStatusClass] = useState("all");
  const [minDuration, setMinDuration] = useState("");

  const [page, setPage] = useState(1);
  const [data, setData] = useState<RequestLogResponse | null>(null);
  const [summary, setSummary] = useState<SummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const buildQuery = useCallback(
    (targetPage: number): string => {
      const p = new URLSearchParams();
      p.set("page", String(targetPage));
      p.set("per_page", String(PER_PAGE));
      if (dateFrom) p.set("date_from", dateFrom);
      if (dateTo) p.set("date_to", dateTo);
      if (userId.trim()) p.set("user_id", userId.trim());
      if (pathFilter.trim()) p.set("path", pathFilter.trim());
      if (statusClass !== "all") p.set("status_class", statusClass);
      const md = parseInt(minDuration, 10);
      if (!isNaN(md) && md > 0) p.set("min_duration", String(md));
      return p.toString();
    },
    [dateFrom, dateTo, userId, pathFilter, statusClass, minDuration],
  );

  const load = useCallback(
    async (targetPage: number) => {
      setLoading(true);
      try {
        const qs = buildQuery(targetPage);
        const [listRes, sumRes] = await Promise.all([
          apiGet<RequestLogResponse>(`/api/admin/request-log?${qs}`),
          apiGet<SummaryResponse>(`/api/admin/request-log/summary?${qs}`),
        ]);
        setData(listRes);
        setSummary(sumRes);
        setPage(targetPage);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Gagal memuat log API");
      } finally {
        setLoading(false);
      }
    },
    [buildQuery],
  );

  useEffect(() => {
    void load(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const totalPages = data ? Math.max(1, Math.ceil(data.total / PER_PAGE)) : 1;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold tracking-tight">Log API Server</h1>
        <Button variant="outline" onClick={() => void load(page)}>
          <ListFilter className="size-4" />
          Terapkan Filter
        </Button>
      </div>

      {/* Filter */}
      <Card>
        <CardContent className="flex flex-wrap items-end gap-3 pt-4">
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">Dari Tanggal</label>
            <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="w-[150px]" />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">Sampai Tanggal</label>
            <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="w-[150px]" />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">User ID</label>
            <Input placeholder="mis. 10037" value={userId} onChange={(e) => setUserId(e.target.value)} className="w-[120px]" />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">Endpoint mengandung</label>
            <Input placeholder="mis. rekening/search" value={pathFilter} onChange={(e) => setPathFilter(e.target.value)} className="w-[220px]" />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">Status</label>
            <Select value={statusClass} onValueChange={(v) => setStatusClass(v ?? "all")}>
              <SelectTrigger className="w-[110px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua</SelectItem>
                <SelectItem value="2xx">2xx Sukses</SelectItem>
                <SelectItem value="4xx">4xx Gagal</SelectItem>
                <SelectItem value="5xx">5xx Error</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">Durasi min (ms)</label>
            <Input type="number" placeholder="mis. 1000" value={minDuration} onChange={(e) => setMinDuration(e.target.value)} className="w-[130px]" />
          </div>
          <Button
            variant="ghost"
            onClick={() => {
              setUserId("");
              setPathFilter("");
              setStatusClass("all");
              setMinDuration("");
              setDateFrom(todayStr());
              setDateTo(todayStr());
            }}
          >
            Reset
          </Button>
        </CardContent>
      </Card>

      {/* Ringkasan */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Total Request</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold">{summary ? summary.counts.total.toLocaleString("id-ID") : "-"}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Gagal 4xx</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold text-amber-600">{summary ? summary.counts.c4xx.toLocaleString("id-ID") : "-"}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Error 5xx</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold text-red-600">{summary ? summary.counts.c5xx.toLocaleString("id-ID") : "-"}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Rata-rata / Maks Durasi</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold">
            {summary ? `${Math.round(summary.counts.avg_ms)} ms` : "-"}
            <span className="ml-2 text-sm font-normal text-muted-foreground">/ {summary ? `${summary.counts.max_ms.toLocaleString("id-ID")} ms` : "-"}</span>
          </CardContent>
        </Card>
      </div>

      {/* Analisa ringkas */}
      <div className="grid gap-3 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Activity className="size-4" /> Endpoint Paling Lambat
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Endpoint</TableHead>
                  <TableHead className="text-right">Rata-rata</TableHead>
                  <TableHead className="text-right">Maks</TableHead>
                  <TableHead className="text-right">Jumlah</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(summary?.top_slow ?? []).map((s) => (
                  <TableRow key={s.path}>
                    <TableCell className="font-mono text-xs">{s.path}</TableCell>
                    <TableCell className="text-right">{Math.round(s.avg_ms)} ms</TableCell>
                    <TableCell className="text-right">{s.max_ms.toLocaleString("id-ID")} ms</TableCell>
                    <TableCell className="text-right">{s.cnt.toLocaleString("id-ID")}</TableCell>
                  </TableRow>
                ))}
                {(!summary || summary.top_slow.length === 0) && (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center text-muted-foreground">Tidak ada data</TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Petugas Paling Aktif</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nama</TableHead>
                  <TableHead className="text-right">Jumlah Request</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(summary?.top_users ?? []).map((s) => (
                  <TableRow key={s.user_name}>
                    <TableCell>{s.user_name}</TableCell>
                    <TableCell className="text-right">{s.cnt.toLocaleString("id-ID")}</TableCell>
                  </TableRow>
                ))}
                {(!summary || summary.top_users.length === 0) && (
                  <TableRow>
                    <TableCell colSpan={2} className="text-center text-muted-foreground">Tidak ada data</TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      {/* Tabel utama */}
      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[40px]"></TableHead>
              <TableHead>Waktu</TableHead>
              <TableHead>Method</TableHead>
              <TableHead>Endpoint</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Durasi</TableHead>
              <TableHead>User</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell colSpan={7} className="h-10 animate-pulse bg-muted/50" />
                </TableRow>
              ))
            ) : !data || data.items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                  Tidak ada log untuk filter ini
                </TableCell>
              </TableRow>
            ) : (
              data.items.map((item) => {
                const expanded = expandedId === item.id;
                return (
                  <Fragment key={item.id}>
                    <TableRow
                      className="cursor-pointer"
                      onClick={() => setExpandedId(expanded ? null : item.id)}
                    >
                      <TableCell>
                        {expanded ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">{fmtDateTime(item.timestamp)}</TableCell>
                      <TableCell className="font-mono text-xs">{item.method}</TableCell>
                      <TableCell className="max-w-[280px] truncate font-mono text-xs" title={item.path + (item.query_string ? `?${item.query_string}` : "")}>
                        {item.path}
                      </TableCell>
                      <TableCell>
                        <Badge className={statusBadgeClass(item.status_code)}>{item.status_code ?? "-"}</Badge>
                      </TableCell>
                      <TableCell className="text-right">{item.duration_ms != null ? `${item.duration_ms.toLocaleString("id-ID")} ms` : "-"}</TableCell>
                      <TableCell className="whitespace-nowrap text-sm">
                        {item.user_name ? (
                          <span>
                            {item.user_name}
                            <span className="ml-1 text-xs text-muted-foreground">({item.role})</span>
                          </span>
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </TableCell>
                    </TableRow>
                    {expanded && (
                      <TableRow key={`${item.id}-detail`}>
                        <TableCell colSpan={7} className="bg-muted/40 p-4">
                          <div className="space-y-2 text-sm">
                            <div className="grid gap-2 sm:grid-cols-3">
                              <div><span className="text-muted-foreground">ID:</span> {item.id}</div>
                              <div><span className="text-muted-foreground">Role:</span> {item.role ?? "-"}</div>
                              <div><span className="text-muted-foreground">User ID:</span> {item.user_id ?? "-"}</div>
                              <div><span className="text-muted-foreground">IP:</span> {item.remote_addr || "-"}</div>
                              <div><span className="text-muted-foreground">Request:</span> {item.req_bytes != null ? `${item.req_bytes.toLocaleString("id-ID")} B` : "-"}</div>
                              <div><span className="text-muted-foreground">Response:</span> {item.res_bytes != null ? `${item.res_bytes.toLocaleString("id-ID")} B` : "-"}</div>
                            </div>
                            <div>
                              <span className="text-muted-foreground">Path lengkap:</span>{" "}
                              <span className="font-mono text-xs">{item.path}{item.query_string ? `?${item.query_string}` : ""}</span>
                            </div>
                            <div>
                              <span className="text-muted-foreground">User-Agent:</span>{" "}
                              <span className="font-mono text-xs">{item.user_agent || "-"}</span>
                            </div>
                            {item.error_note && (
                              <div>
                                <span className="text-muted-foreground">Body error:</span>
                                <pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap rounded bg-muted p-2 font-mono text-xs">{item.error_note}</pre>
                              </div>
                            )}
                            {(item.request_payload || item.response_payload) && (
                              <div className="space-y-2">
                                {item.request_payload && (
                                  <div>
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-muted-foreground">
                                        Request Payload{item.request_payload.includes(TRUNCATION_MARKER) ? " (Terpotong)" : ""}:
                                      </span>
                                      <button type="button" className="text-xs underline" onClick={() => navigator.clipboard.writeText(item.request_payload ?? "")}>Copy</button>
                                    </div>
                                    <pre className="mt-1 max-h-64 overflow-auto whitespace-pre-wrap rounded bg-muted p-2 font-mono text-xs">{prettyBody(item.request_payload)}</pre>
                                  </div>
                                )}
                                {item.response_payload && (
                                  <div>
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-muted-foreground">
                                        Response{item.response_payload.includes(TRUNCATION_MARKER) ? " (Terpotong)" : ""}:
                                      </span>
                                      <button type="button" className="text-xs underline" onClick={() => navigator.clipboard.writeText(item.response_payload ?? "")}>Copy</button>
                                    </div>
                                    <pre className="mt-1 max-h-64 overflow-auto whitespace-pre-wrap rounded bg-muted p-2 font-mono text-xs">{prettyBody(item.response_payload)}</pre>
                                  </div>
                                )}
                                <p className="text-[10px] text-muted-foreground">Field sensitif (password/token) otomatis disamarkan.</p>
                              </div>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    )}
                  </Fragment>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between">
        <div className="text-sm text-muted-foreground">
          Halaman {page} dari {totalPages} — total {data ? data.total.toLocaleString("id-ID") : 0} baris
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => void load(page - 1)}>
            Sebelumnya
          </Button>
          <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => void load(page + 1)}>
            Berikutnya
          </Button>
        </div>
      </div>
    </div>
  );
}
