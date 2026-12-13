"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { DeckCard } from "@/server/services/flashcards";

/** Read-only list of a platform deck's cards, with answers hidden until asked. */
export function CardPreview({ cards }: { cards: DeckCard[] }) {
  const [show, setShow] = useState(false);
  return (
    <div className="space-y-3">
      <Button variant="secondary" size="sm" onClick={() => setShow((s) => !s)} icon={show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}>
        {show ? "Hide answers" : "Show answers"}
      </Button>
      <ol className="divide-y divide-slate-200">
        {cards.map((card, i) => (
          <li key={card.id} className="flex gap-3 py-3">
            <span className="mt-0.5 w-6 shrink-0 text-right text-xs text-slate-400">{i + 1}</span>
            <div className="min-w-0">
              <p className="whitespace-pre-wrap font-medium text-navy-900">{card.front}</p>
              {show ? <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{card.back}</p> : null}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
