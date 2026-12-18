"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export interface TablePaginationProps {
  page: number;
  perPage: number;
  total: number;
  loading?: boolean;
  onPageChange: (page: number) => void;
  /** Tanpa properti ini, pemilih baris/halaman disembunyikan. */
  onPerPageChange?: (perPage: number) => void;
  perPageOptions?: number[];
}

type PageItem = { label: string; value: number | "…left" | "…right"; active?: boolean };

function buildItems(page: number, totalPages: number): PageItem[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => ({
      label: String(i + 1),
      value: i + 1,
      active: i + 1 === page,
    }));
  }
  const items: PageItem[] = [{ label: "1", value: 1, active: page === 1 }];
  const lo = Math.max(2, page - 1);
  const hi = Math.min(totalPages - 1, page + 1);
  if (lo > 2) items.push({ label: "…", value: "…left" });
  for (let p = lo; p <= hi; p++) items.push({ label: String(p), value: p, active: p === page });
  if (hi < totalPages - 1) items.push({ label: "…", value: "…right" });
  items.push({ label: String(totalPages), value: totalPages, active: page === totalPages });
  return items;
}

export function TablePagination({
  page,
  perPage,
  total,
  loading = false,
  onPageChange,
  onPerPageChange,
  perPageOptions = [20, 50, 100],
}: TablePaginationProps) {
  const totalPages = Math.max(1, Math.ceil(total / perPage));
  const [jump, setJump] = useState("");
  const from = total === 0 ? 0 : (page - 1) * perPage + 1;
  const to = Math.min(total, page * perPage);

  const goJump = () => {
    const n = Number(jump);
    if (!Number.isFinite(n) || n < 1) {
      setJump("");
      return;
    }
    onPageChange(Math.min(totalPages, Math.trunc(n)));
    setJump("");
  };

  return (
    <div className="flex flex-col gap-3 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
      <span>
        Menampilkan {from.toLocaleString("id-ID")}–{to.toLocaleString("id-ID")} dari{" "}
        {total.toLocaleString("id-ID")} data
      </span>
      <div className="flex flex-wrap items-center gap-2">
        {onPerPageChange && (
          <Select
            value={String(perPage)}
            onValueChange={(v) => onPerPageChange(Number(v))}
            disabled={loading}
          >
            <SelectTrigger className="h-8 w-[110px]" aria-label="Baris per halaman">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {perPageOptions.map((o) => (
                <SelectItem key={o} value={String(o)}>
                  {o} / halaman
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {totalPages > 1 && (
          <>
            <Button
              variant="outline"
              size="sm"
              disabled={loading || page <= 1}
              onClick={() => onPageChange(page - 1)}
              aria-label="Halaman sebelumnya"
            >
              ‹
            </Button>
            {buildItems(page, totalPages).map((it, i) =>
              it.value === "…left" ? (
                <Button
                  key={`l${i}`}
                  variant="ghost"
                  size="sm"
                  className="px-2"
                  disabled={loading}
                  aria-label="Mundur 5 halaman"
                  onClick={() => onPageChange(Math.max(1, page - 5))}
                >
                  …
                </Button>
              ) : it.value === "…right" ? (
                <Button
                  key={`r${i}`}
                  variant="ghost"
                  size="sm"
                  className="px-2"
                  disabled={loading}
                  aria-label="Maju 5 halaman"
                  onClick={() => onPageChange(Math.min(totalPages, page + 5))}
                >
                  …
                </Button>
              ) : (
                <Button
                  key={String(it.value)}
                  variant={it.active ? "default" : "outline"}
                  size="sm"
                  className="min-w-8 px-2"
                  disabled={loading}
                  onClick={() => !it.active && onPageChange(it.value as number)}
                  aria-label={`Halaman ${it.label}`}
                  aria-current={it.active ? "page" : undefined}
                >
                  {it.label}
                </Button>
              ),
            )}
            <Button
              variant="outline"
              size="sm"
              disabled={loading || page >= totalPages}
              onClick={() => onPageChange(page + 1)}
              aria-label="Halaman berikutnya"
            >
              ›
            </Button>
            <div className="flex items-center gap-1">
              <Input
                className="h-8 w-14 text-center"
                inputMode="numeric"
                placeholder={String(page)}
                value={jump}
                onChange={(e) => setJump(e.target.value.replace(/\D/g, ""))}
                onKeyDown={(e) => e.key === "Enter" && goJump()}
                aria-label="Lompat ke halaman"
                disabled={loading}
              />
              <Button variant="outline" size="sm" disabled={loading} onClick={goJump}>
                Go
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
