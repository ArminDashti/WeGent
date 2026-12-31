import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, Loader2, MapPin } from "lucide-react";
import { toast } from "sonner";
import { PrecipChance } from "../components/PrecipChance";
import { Badge } from "../components/ui/badge";
import { Card } from "../components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../components/ui/table";
import { api, REFRESH_INTERVAL_MS, type ForecastResponse } from "../lib/api";
import { range } from "../lib/format";
import { weatherGlyph } from "../lib/weatherIcon";

export function ForecastPage() {
  const [data, setData] = useState<ForecastResponse | null>(null);

  useEffect(() => {
    let alive = true;
    const load = async (silent = false) => {
      try {
        const res = await api.forecast();
        if (alive) setData(res);
      } catch (e) {
        console.error(e);
        if (alive && !silent) toast.error("Failed to load forecast");
      }
    };
    void load();
    const id = setInterval(() => void load(true), REFRESH_INTERVAL_MS);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  return (
    <div className="mx-auto w-full max-w-7xl p-4 sm:p-6">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <CalendarDays size={20} aria-hidden className="text-[var(--wx-rain)]" />
            Forecast
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            City grid: today, tomorrow, and the next four weekdays
          </p>
        </div>
        {data ? (
          <Badge variant="outline">{data.rows.length} cities · 6 days</Badge>
        ) : null}
      </header>

      {!data ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 size={16} className="animate-spin text-[var(--wx-rain)]" aria-hidden />
          Loading…
        </p>
      ) : (
        <Card className="overflow-hidden">
          <Table className="min-w-[720px]">
            <TableHeader>
              <TableRow className="bg-background hover:bg-background">
                <TableHead className="sticky left-0 z-10 bg-background px-4">
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin size={14} aria-hidden className="text-[var(--wx-rain)]" />
                    City
                  </span>
                </TableHead>
                {data.columns.map((col) => (
                  <TableHead key={col.key} className="px-3">
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarDays size={12} aria-hidden className="text-[var(--wx-partly)]" />
                      {col.label}
                    </span>
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.rows.map((row) => (
                <TableRow key={row.slug}>
                  <TableCell className="sticky left-0 z-10 bg-card px-4">
                    <Link
                      to={`/cities/${row.slug}`}
                      className="inline-flex items-center gap-1.5 font-medium text-link hover:underline"
                    >
                      <MapPin size={12} aria-hidden className="text-[var(--wx-rain)]" />
                      {row.name_en}
                    </Link>
                    {row.name_fa ? (
                      <div className="fa text-xs text-muted-foreground" dir="rtl">
                        {row.name_fa}
                      </div>
                    ) : null}
                  </TableCell>
                  {data.columns.map((col) => {
                    const cell = row.days[col.key];
                    const { Icon: Weather, className: wxColor } = weatherGlyph(cell?.weather_code);
                    return (
                      <TableCell key={col.key} className="px-3 align-top">
                        <div className="mb-1 flex items-center gap-1.5">
                          <Weather size={16} aria-hidden className={wxColor} />
                          <span className="font-semibold tabular-nums">
                            {range(cell?.temp_max_c, cell?.temp_min_c)}
                          </span>
                        </div>
                        <div className="text-xs text-muted-foreground">{cell?.label_en ?? "—"}</div>
                        <PrecipChance
                          pct={cell?.precip_probability_pct}
                          code={cell?.weather_code}
                          className="mt-0.5 text-xs text-muted-foreground"
                        />
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  );
}
