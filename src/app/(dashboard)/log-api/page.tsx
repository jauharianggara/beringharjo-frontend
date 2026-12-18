"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Activity, ChevronRight, ListFilter } from "lucide-react";
import { TablePagination } from "@/components/table-pagination";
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
  sumber: string;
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

interface EndpointSummary {
  sumber: string;
  module: string;
  fn_name: string;
  method: string;
  cnt: number;
  avg_ms: number;
}

interface UserSummary {
  user_id: string | null;
  user_name: string;
  role: string | null;
  cnt: number;
}

interface RequestLogUser {
  user_id: string;
  user_name: string;
  role: string;
}

interface RequestLogUsersResponse {
  items: RequestLogUser[];
}

interface ModuleItem {
  module: string;
}

interface FunctionItem {
  fn_name: string;
}

interface RequestLogModulesResponse {
  items: ModuleItem[];
}

interface RequestLogFunctionsResponse {
  items: FunctionItem[];
}

interface SummaryResponse {
  counts: {
    total: number;
    c4xx: number;
    c5xx: number;
    avg_ms: number;
    max_ms: number;
    src_mobile: number;
    src_admin: number;
    src_other: number;
  };
  top_slow: PathSummary[];
  top_users: UserSummary[];
  methods: { method: string; cnt: number }[];
  top_endpoints: EndpointSummary[];
}

const DEFAULT_PER_PAGE = 25;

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

function sumberBadgeClass(sumber: string): string {
  if (sumber === "mobile") return "bg-sky-100 text-sky-800 dark:bg-sky-900 dark:text-sky-200";
  if (sumber === "admin") return "bg-violet-100 text-violet-800 dark:bg-violet-900 dark:text-violet-200";
  return "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200";
}

function sumberLabel(sumber: string): string {
  if (sumber === "mobile") return "Mobile";
  if (sumber === "admin") return "Admin";
  return "Lainnya";
}

export default function LogApiPage() {
  const router = useRouter();
  const [dateFrom, setDateFrom] = useState(todayStr());
  const [dateTo, setDateTo] = useState(todayStr());
  const [userId, setUserId] = useState("all");
  const [users, setUsers] = useState<RequestLogUser[]>([]);
  const [pathFilter, setPathFilter] = useState("");
  const [statusClass, setStatusClass] = useState("all");
  const [minDuration, setMinDuration] = useState("");
  const [sumberFilter, setSumberFilter] = useState("all");
  const [moduleFilter, setModuleFilter] = useState("all");
  const [fnFilter, setFnFilter] = useState("all");
  const [modules, setModules] = useState<ModuleItem[]>([]);
  const [functions, setFunctions] = useState<FunctionItem[]>([]);

  const [page, setPage] = useState(() => {
    if (typeof window === "undefined") return 1;
    return Math.max(1, Number(new URLSearchParams(window.location.search).get("page")) || 1);
  });
  const [perPage, setPerPage] = useState(() => {
    if (typeof window === "undefined") return DEFAULT_PER_PAGE;
    const v = Number(new URLSearchParams(window.location.search).get("per_page"));
    return [DEFAULT_PER_PAGE, 50, 100].includes(v) ? v : DEFAULT_PER_PAGE;
  });
  const [data, setData] = useState<RequestLogResponse | null>(null);
  const [summary, setSummary] = useState<SummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const buildQuery = useCallback(
    (targetPage: number, userIdOverride?: string, pathOverride?: string): string => {
      const effectiveUserId = userIdOverride ?? userId;
      const effectivePath = pathOverride ?? pathFilter;
      const p = new URLSearchParams();
      p.set("page", String(targetPage));
      p.set("per_page", String(perPage));
      if (dateFrom) p.set("date_from", dateFrom);
      if (dateTo) p.set("date_to", dateTo);
      if (effectiveUserId !== "all") p.set("user_id", effectiveUserId);
      if (effectivePath.trim()) p.set("path", effectivePath.trim());
      if (statusClass !== "all") p.set("status_class", statusClass);
      if (sumberFilter !== "all") p.set("sumber", sumberFilter);
      if (moduleFilter !== "all") p.set("module", moduleFilter);
      if (fnFilter !== "all") p.set("fn_name", fnFilter);
      const md = parseInt(minDuration, 10);
      if (!isNaN(md) && md > 0) p.set("min_duration", String(md));
      return p.toString();
    },
    [dateFrom, dateTo, userId, pathFilter, statusClass, minDuration, sumberFilter, moduleFilter, fnFilter],
  );

  const load = useCallback(
    async (targetPage: number, userIdOverride?: string, pathOverride?: string) => {
      setLoading(true);
      try {
        const qs = buildQuery(targetPage, userIdOverride, pathOverride);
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
    void load(page);
    void apiGet<RequestLogUsersResponse>("/api/admin/request-log/users")
      .then((res) => setUsers(res.items))
      .catch(() => setUsers([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Daftar modul mengikuti sumber yang dipilih (mobile punya modulnya sendiri, admin juga).
  useEffect(() => {
    const qs = sumberFilter === "all" ? "" : `?sumber=${encodeURIComponent(sumberFilter)}`;
    void apiGet<RequestLogModulesResponse>(`/api/admin/request-log/modules${qs}`)
      .then((res) => setModules(res.items))
      .catch(() => setModules([]));
  }, [sumberFilter]);

  // Daftar fungsi mengikuti modul + sumber yang dipilih.
  useEffect(() => {
    if (moduleFilter === "all") {
      setFunctions([]);
      return;
    }
    const p = new URLSearchParams({ module: moduleFilter });
    if (sumberFilter !== "all") p.set("sumber", sumberFilter);
    void apiGet<RequestLogFunctionsResponse>(`/api/admin/request-log/functions?${p.toString()}`)
      .then((res) => setFunctions(res.items))
      .catch(() => setFunctions([]));
  }, [moduleFilter, sumberFilter]);

  const totalPages = data ? Math.max(1, Math.ceil(data.total / perPage)) : 1;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Log API Server</h1>
          <p className="text-sm text-muted-foreground">
            Klik baris untuk melihat detail lengkap: payload, response, dan metadata request.
          </p>
        </div>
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
            <label className="text-xs text-muted-foreground">User</label>
            <Select value={userId} onValueChange={(v) => setUserId(v ?? "all")}>
              <SelectTrigger className="w-[220px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua user</SelectItem>
                <SelectItem value="none">(tanpa user)</SelectItem>
                {users.map((u) => (
                  <SelectItem key={u.user_id} value={u.user_id}>
                    {u.user_name} ({u.role})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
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
            <label className="text-xs text-muted-foreground">Sumber</label>
            <Select
              value={sumberFilter}
              onValueChange={(v) => {
                setSumberFilter(v ?? "all");
                setModuleFilter("all");
                setFnFilter("all");
              }}
            >
              <SelectTrigger className="w-[130px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua</SelectItem>
                <SelectItem value="mobile">Mobile</SelectItem>
                <SelectItem value="admin">Admin</SelectItem>
                <SelectItem value="other">Lainnya</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">Modul</label>
            <Select
              value={moduleFilter}
              onValueChange={(v) => {
                setModuleFilter(v ?? "all");
                setFnFilter("all");
              }}
            >
              <SelectTrigger className="w-[160px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua modul</SelectItem>
                {modules.map((m) => (
                  <SelectItem key={m.module} value={m.module}>
                    {m.module === "-" ? "(lainnya)" : m.module}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">Fungsi</label>
            <Select
              value={fnFilter}
              onValueChange={(v) => setFnFilter(v ?? "all")}
              disabled={moduleFilter === "all"}
            >
              <SelectTrigger className="w-[170px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua fungsi</SelectItem>
                {functions.map((f) => (
                  <SelectItem key={f.fn_name} value={f.fn_name}>
                    {f.fn_name === "-" ? "(tanpa fungsi)" : f.fn_name}
                  </SelectItem>
                ))}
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
              setUserId("all");
              setPathFilter("");
              setStatusClass("all");
              setMinDuration("");
              setSumberFilter("all");
              setModuleFilter("all");
              setFnFilter("all");
              setDateFrom(todayStr());
              setDateTo(todayStr());
            }}
          >
            Reset
          </Button>
        </CardContent>
      </Card>

      {/* Ringkasan */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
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
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Sumber API</CardTitle>
          </CardHeader>
          <CardContent className="space-y-0.5 text-sm font-medium">
            <div>
              Mobile <span className="font-bold">{summary ? summary.counts.src_mobile.toLocaleString("id-ID") : "-"}</span>
            </div>
            <div>
              Admin <span className="font-bold">{summary ? summary.counts.src_admin.toLocaleString("id-ID") : "-"}</span>
            </div>
            <div>
              Lainnya <span className="font-bold">{summary ? summary.counts.src_other.toLocaleString("id-ID") : "-"}</span>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Metode</CardTitle>
          </CardHeader>
          <CardContent className="space-y-0.5 text-sm font-medium">
            {(summary?.methods ?? []).length === 0 ? (
              <div className="text-muted-foreground">-</div>
            ) : (
              (summary?.methods ?? []).map((m) => (
                <div key={m.method}>
                  <span className="font-mono">{m.method}</span>{" "}
                  <span className="font-bold">{m.cnt.toLocaleString("id-ID")}</span>
                </div>
              ))
            )}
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
                  <TableRow
                    key={`${s.user_id ?? "none"}-${s.user_name}`}
                    className="cursor-pointer"
                    title="Klik untuk memfilter log user ini"
                    onClick={() => {
                      const uid = s.user_id ?? "none";
                      setUserId(uid);
                      void load(1, uid);
                    }}
                  >
                    <TableCell>
                      {s.user_name}
                      <span className="ml-1 text-xs text-muted-foreground">({s.role})</span>
                    </TableCell>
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

      {/* Endpoint per modul */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Endpoint per Modul (12 teratas)</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Sumber</TableHead>
                <TableHead>Modul</TableHead>
                <TableHead>Fungsi</TableHead>
                <TableHead>Method</TableHead>
                <TableHead className="text-right">Jumlah</TableHead>
                <TableHead className="text-right">Rata-rata</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(summary?.top_endpoints ?? []).map((e, i) => {
                const pathLike = e.fn_name && e.fn_name !== "-" ? `${e.module}/${e.fn_name}` : e.module;
                return (
                  <TableRow
                    key={`${e.sumber}-${e.module}-${e.fn_name}-${e.method}-${i}`}
                    className="cursor-pointer"
                    title="Klik untuk memfilter log endpoint ini"
                    onClick={() => {
                      setPathFilter(pathLike);
                      void load(1, undefined, pathLike);
                    }}
                  >
                    <TableCell>
                      <Badge className={sumberBadgeClass(e.sumber)}>{sumberLabel(e.sumber)}</Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{e.module}</TableCell>
                    <TableCell className="font-mono text-xs">{e.fn_name}</TableCell>
                    <TableCell className="font-mono text-xs">{e.method}</TableCell>
                    <TableCell className="text-right">{e.cnt.toLocaleString("id-ID")}</TableCell>
                    <TableCell className="text-right">{Math.round(e.avg_ms)} ms</TableCell>
                  </TableRow>
                );
              })}
              {(!summary || summary.top_endpoints.length === 0) && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground">Tidak ada data</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Tabel utama */}
      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Waktu</TableHead>
              <TableHead>Method</TableHead>
              <TableHead>Endpoint</TableHead>
              <TableHead>Sumber</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Durasi</TableHead>
              <TableHead>User</TableHead>
              <TableHead className="w-[40px]"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell colSpan={8} className="h-10 animate-pulse bg-muted/50" />
                </TableRow>
              ))
            ) : !data || data.items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="py-8 text-center text-muted-foreground">
                  Tidak ada log untuk filter ini
                </TableCell>
              </TableRow>
            ) : (
              data.items.map((item) => (
                <TableRow
                  key={item.id}
                  className="cursor-pointer"
                  onClick={() => router.push(`/log-api/${item.id}`)}
                >
                  <TableCell className="whitespace-nowrap">{fmtDateTime(item.timestamp)}</TableCell>
                  <TableCell className="font-mono text-xs">{item.method}</TableCell>
                  <TableCell className="max-w-[280px] truncate font-mono text-xs" title={item.path + (item.query_string ? `?${item.query_string}` : "")}>
                    {item.path}
                  </TableCell>
                  <TableCell>
                    <Badge className={sumberBadgeClass(item.sumber)}>{sumberLabel(item.sumber)}</Badge>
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
                  <TableCell className="text-muted-foreground">
                    <ChevronRight className="size-4" />
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Paginasi */}
      <TablePagination
        page={page}
        perPage={perPage}
        total={data?.total ?? 0}
        loading={loading}
        perPageOptions={[DEFAULT_PER_PAGE, 50, 100]}
        onPageChange={(p) => {
          void load(p);
          const u = new URLSearchParams(window.location.search);
          u.set("page", String(p));
          u.set("per_page", String(perPage));
          window.history.replaceState(null, "", `/log-api?${u.toString()}`);
        }}
        onPerPageChange={(pp) => {
          setPerPage(pp);
          const u = new URLSearchParams(window.location.search);
          u.set("per_page", String(pp));
          u.set("page", "1");
          window.history.replaceState(null, "", `/log-api?${u.toString()}`);
          void load(1);
        }}
      />
    </div>
  );
}
