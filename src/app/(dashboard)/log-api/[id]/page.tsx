"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Copy } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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

const TRUNCATION_MARKER = "[TRUNCATED";

function prettyBody(s: string): string {
  const t = s.trim();
  if (!t.startsWith("{") && !t.startsWith("[")) return s;
  try {
    return JSON.stringify(JSON.parse(t), null, 2);
  } catch {
    return s;
  }
}

function fmtDateTime(iso: string): string {
  if (!iso) return "-";
  const d = new Date(iso.includes("T") ? iso + (iso.endsWith("Z") ? "" : "Z") : iso.replace(" ", "T") + "Z");
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString("id-ID", { dateStyle: "full", timeStyle: "medium" });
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

function fmtBytes(n: number | null): string {
  if (n == null) return "-";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function PayloadBlock({
  title,
  text,
}: {
  title: string;
  text: string;
}) {
  const truncated = text.includes(TRUNCATION_MARKER);
  const totalMatch = truncated ? text.match(/total=(\d+)/) : null;
  const totalChars = totalMatch ? parseInt(totalMatch[1], 10) : null;

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm">
          {title}
          {truncated && (
            <Badge variant="outline" className="ml-2 font-normal text-muted-foreground">
              Terpotong{totalChars ? ` — total ${totalChars.toLocaleString("id-ID")} karakter` : ""}
            </Badge>
          )}
        </CardTitle>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            void navigator.clipboard.writeText(text);
            toast.success("Disalin ke clipboard");
          }}
        >
          <Copy className="size-3.5" />
          Copy
        </Button>
      </CardHeader>
      <CardContent>
        <pre className="max-h-[420px] overflow-auto whitespace-pre-wrap break-all rounded-md bg-muted p-3 font-mono text-xs leading-relaxed">
          {prettyBody(text)}
        </pre>
        <p className="mt-2 text-xs text-muted-foreground">
          Field sensitif (password/token) otomatis disamarkan.
        </p>
      </CardContent>
    </Card>
  );
}

export default function LogApiDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id;
  const [item, setItem] = useState<RequestLogItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setNotFound(false);
    try {
      const res = await apiGet<{ item: RequestLogItem }>(`/api/admin/request-log/${id}`);
      setItem(res.item);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal memuat detail log";
      if (msg.toLowerCase().includes("tidak ditemukan") || msg.includes("404")) {
        setNotFound(true);
      } else {
        toast.error(msg);
        setNotFound(true);
      }
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-5 w-48 animate-pulse rounded bg-muted" />
        <div className="h-16 animate-pulse rounded-lg bg-muted" />
        <div className="h-40 animate-pulse rounded-lg bg-muted" />
        <div className="h-64 animate-pulse rounded-lg bg-muted" />
      </div>
    );
  }

  if (notFound || !item) {
    return (
      <div className="space-y-4">
        <Link
          href="/log-api"
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Kembali ke Log API
        </Link>
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            Log dengan ID {id} tidak ditemukan. Mungkin data sudah tidak ada atau ID salah.
          </CardContent>
        </Card>
      </div>
    );
  }

  const fullUrl = item.path + (item.query_string ? `?${item.query_string}` : "");
  const hasError = item.status_code != null && item.status_code >= 400;

  return (
    <div className="space-y-4">
      <div>
        <Link
          href="/log-api"
          className="-ml-2 inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Kembali ke Log API
        </Link>
      </div>

      {/* Judul request */}
      <div className="flex flex-wrap items-center gap-3">
        <Badge variant="outline" className="font-mono text-xs">
          {item.method}
        </Badge>
        <Badge className={sumberBadgeClass(item.sumber)}>{sumberLabel(item.sumber)}</Badge>
        <h1 className="min-w-0 break-all font-mono text-lg font-semibold">{fullUrl}</h1>
        <Badge className={statusBadgeClass(item.status_code)}>{item.status_code ?? "-"}</Badge>
        <span className="text-sm text-muted-foreground">
          {item.duration_ms != null ? `${item.duration_ms.toLocaleString("id-ID")} ms` : "-"}
        </span>
      </div>
      <p className="text-sm text-muted-foreground">{fmtDateTime(item.timestamp)}</p>

      {/* Error body untuk status gagal */}
      {hasError && item.error_note && (
        <Card className="border-amber-300 dark:border-amber-800">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-amber-700 dark:text-amber-400">Body Error</CardTitle>
          </CardHeader>
          <CardContent>
            <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded-md bg-amber-50 p-3 font-mono text-xs dark:bg-amber-950/40">
              {item.error_note}
            </pre>
          </CardContent>
        </Card>
      )}

      {/* Metadata request */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Informasi Request</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <dt className="text-xs text-muted-foreground">ID Log</dt>
              <dd className="font-mono">#{item.id}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Waktu</dt>
              <dd>{fmtDateTime(item.timestamp)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">User</dt>
              <dd>
                {item.user_name ? (
                  <>
                    {item.user_name}{" "}
                    <span className="text-xs text-muted-foreground">
                      ({item.role} · id {item.user_id})
                    </span>
                  </>
                ) : (
                  <span className="text-muted-foreground">Tidak terautentikasi</span>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">IP</dt>
              <dd className="font-mono text-xs">{item.remote_addr || "-"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Ukuran Request</dt>
              <dd>{fmtBytes(item.req_bytes)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Ukuran Response</dt>
              <dd>{fmtBytes(item.res_bytes)}</dd>
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <dt className="text-xs text-muted-foreground">User-Agent</dt>
              <dd className="break-all font-mono text-xs">{item.user_agent || "-"}</dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      {/* Payload & Response */}
      {item.request_payload ? (
        <PayloadBlock title="Request Payload" text={item.request_payload} />
      ) : (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Request Payload</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            Tidak ada body request (atau tidak tercatat).
          </CardContent>
        </Card>
      )}

      {item.response_payload ? (
        <PayloadBlock title="Response" text={item.response_payload} />
      ) : (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Response</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            Tidak ada body response (atau tidak tercatat).
          </CardContent>
        </Card>
      )}
    </div>
  );
}
