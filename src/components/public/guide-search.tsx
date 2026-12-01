"use client";

import { Search, X } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import type { GuideEntry } from "@/content/panduan";

/**
 * "Buang ke mana?": search every example in the sorting guide. A hit in a
 * category's "masuk" list says where it goes; a hit in a "jangan" list warns
 * that it does not belong there (those lines say where it does go).
 */

type Hit = {
  text: string;
  slug: string;
  title: string;
  colorToken: string;
  belongs: boolean;
};

const normalize = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

const SUGGESTIONS = ["botol", "popok", "baterai", "kardus", "sisa makanan"];

export function GuideSearch({ guide }: { guide: GuideEntry[] }) {
  const [query, setQuery] = useState("");

  const all = useMemo<Hit[]>(
    () =>
      guide.flatMap((g) => [
        ...g.masuk.map((text) => ({
          text,
          slug: g.slug,
          title: g.title,
          colorToken: g.colorToken,
          belongs: true,
        })),
        ...g.jangan.map((text) => ({
          text,
          slug: g.slug,
          title: g.title,
          colorToken: g.colorToken,
          belongs: false,
        })),
      ]),
    [guide],
  );

  const words = normalize(query).split(/\s+/).filter(Boolean);
  const hits =
    words.length === 0
      ? []
      : all
          .filter((h) => {
            const hay = normalize(`${h.text} ${h.title}`);
            return words.every((w) => hay.includes(w));
          })
          // Where it goes first, then the warnings.
          .sort((a, b) => Number(b.belongs) - Number(a.belongs))
          .slice(0, 12);

  return (
    <section
      aria-labelledby="cari-h"
      className="rounded-md border-3 border-ink bg-card p-5 shadow-brutal"
    >
      <h2 id="cari-h" className="text-2xl">
        Buang ke mana?
      </h2>
      <label
        htmlFor="guide-search"
        className="mt-1 block text-muted-foreground"
      >
        Ketik nama sampahnya, mis. botol kaca atau popok.
      </label>
      <div className="relative mt-3">
        <Search
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2"
        />
        <input
          id="guide-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari sampah…"
          autoComplete="off"
          className="h-12 w-full rounded-md border-2 border-ink bg-white pr-11 pl-11 text-base outline-none focus-visible:shadow-brutal-sm [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label="Hapus pencarian"
            className="absolute top-1/2 right-2 grid size-8 -translate-y-1/2 place-items-center rounded-md hover:bg-muted"
          >
            <X aria-hidden className="size-5" />
          </button>
        )}
      </div>

      {words.length === 0 ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setQuery(s)}
              className="rounded-md border-2 border-ink bg-muted px-2.5 py-1 text-sm font-bold hover:bg-secondary"
            >
              {s}
            </button>
          ))}
        </div>
      ) : hits.length === 0 ? (
        <p className="mt-4 text-sm" aria-live="polite">
          Belum ada di panduan. Ragu? Masukkan ke{" "}
          <Link href="/panduan/residu" className="font-bold underline">
            residu
          </Link>{" "}
          dan tanyakan ke petugas TPS 3R.
        </p>
      ) : (
        <ul
          aria-live="polite"
          data-testid="guide-hits"
          className="mt-4 flex flex-col gap-2"
        >
          {hits.map((h) => (
            <li key={`${h.slug}-${h.belongs}-${h.text}`}>
              <Link
                href={`/panduan/${h.slug}`}
                className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border-2 border-ink p-3 hover:bg-muted"
              >
                <span
                  className={`rounded-sm border-2 border-ink px-2 py-0.5 text-sm font-bold bg-${h.colorToken}`}
                >
                  {h.belongs ? `Masuk ke ${h.title}` : `Bukan ${h.title}`}
                </span>
                <span className="min-w-0 flex-1">{h.text}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
