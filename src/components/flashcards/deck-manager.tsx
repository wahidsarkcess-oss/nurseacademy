"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Pencil, Plus, RotateCcw, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field, FormAlert, Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import {
  addCardAction,
  deleteCardAction,
  deleteDeckAction,
  importCardsAction,
  resetDeckProgressAction,
  updateCardAction,
} from "@/server/actions/flashcards";
import type { DeckCard } from "@/server/services/flashcards";
import { DeckForm } from "./deck-form";

function CardEditor({
  deckId,
  card,
  onDone,
}: {
  deckId: string;
  card?: DeckCard;
  onDone?: () => void;
}) {
  const [front, setFront] = useState(card?.front ?? "");
  const [back, setBack] = useState(card?.back ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const router = useRouter();
  const toast = useToast();
  const prefix = card ? `card-${card.id}` : "new-card";

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    start(async () => {
      const result = card
        ? await updateCardAction({ deckId, cardId: card.id, front, back })
        : await addCardAction({ deckId, front, back });
      if (!result.ok) {
        setErrors(result.fieldErrors ?? { form: result.error });
        return;
      }
      toast.show(result.message ?? "Saved.", "success");
      if (!card) {
        setFront("");
        setBack("");
      }
      router.refresh();
      onDone?.();
    });
  }

  return (
    <form onSubmit={submit} className="space-y-3" noValidate>
      {errors.form ? <FormAlert>{errors.form}</FormAlert> : null}
      <Field label="Front (question or prompt)" htmlFor={`${prefix}-front`} error={errors.front}>
        <Textarea id={`${prefix}-front`} rows={2} value={front} onChange={(e) => setFront(e.target.value)} maxLength={2000} invalid={!!errors.front} />
      </Field>
      <Field label="Back (answer)" htmlFor={`${prefix}-back`} error={errors.back}>
        <Textarea id={`${prefix}-back`} rows={3} value={back} onChange={(e) => setBack(e.target.value)} maxLength={4000} invalid={!!errors.back} />
      </Field>
      <div className="flex gap-2">
        <Button type="submit" loading={pending} icon={card ? undefined : <Plus className="size-4" />}>{card ? "Save card" : "Add card"}</Button>
        {onDone ? <Button variant="secondary" onClick={onDone} disabled={pending}>Cancel</Button> : null}
      </div>
    </form>
  );
}

export function AddCardsPanel({ deckId }: { deckId: string }) {
  const [mode, setMode] = useState<"one" | "paste">("one");
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const toast = useToast();

  function importCards(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    start(async () => {
      const result = await importCardsAction({ deckId, text });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.show(result.message ?? "Cards added.", "success");
      setText("");
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-2" role="tablist" aria-label="How to add cards">
        <Button role="tab" aria-selected={mode === "one"} variant={mode === "one" ? "primary" : "secondary"} size="sm" onClick={() => setMode("one")}>
          One card
        </Button>
        <Button role="tab" aria-selected={mode === "paste"} variant={mode === "paste" ? "primary" : "secondary"} size="sm" onClick={() => setMode("paste")} icon={<Upload className="size-4" />}>
          Paste many
        </Button>
      </div>
      {mode === "one" ? (
        <CardEditor deckId={deckId} />
      ) : (
        <form onSubmit={importCards} className="space-y-3" noValidate>
          {error ? <FormAlert>{error}</FormAlert> : null}
          <Field
            label="Cards, one per line"
            htmlFor="paste-cards"
            hint="Separate the front and back with a tab (as when copying two spreadsheet columns), ' | ' or ' :: '. Up to 500 cards at a time."
          >
            <Textarea id="paste-cards" rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder={"Define tachycardia :: A heart rate above the normal range for age\nNormal adult respiratory rate | Check your current reference"} />
          </Field>
          <Button type="submit" loading={pending}>Add cards</Button>
        </form>
      )}
    </div>
  );
}

export function OwnCardList({ deckId, cards }: { deckId: string; cards: DeckCard[] }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<DeckCard | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const toast = useToast();

  function confirmDelete() {
    if (!deleting) return;
    start(async () => {
      const result = await deleteCardAction({ deckId, cardId: deleting.id });
      setDeleting(null);
      if (result.ok) {
        toast.show(result.message ?? "Card deleted.", "success");
        router.refresh();
      } else toast.show(result.error, "error");
    });
  }

  return (
    <>
      <ol className="divide-y divide-slate-200">
        {cards.map((card, i) => (
          <li key={card.id} className="py-3">
            {editing === card.id ? (
              <CardEditor deckId={deckId} card={card} onDone={() => setEditing(null)} />
            ) : (
              <div className="flex items-start gap-3">
                <span className="mt-0.5 w-6 shrink-0 text-right text-xs text-slate-400">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="whitespace-pre-wrap font-medium text-navy-900">{card.front}</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{card.back}</p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button variant="ghost" size="sm" onClick={() => setEditing(card.id)} aria-label={`Edit card ${i + 1}`} icon={<Pencil className="size-4" />} />
                  <Button variant="ghost" size="sm" onClick={() => setDeleting(card)} aria-label={`Delete card ${i + 1}`} icon={<Trash2 className="size-4 text-red-600" />} />
                </div>
              </div>
            )}
          </li>
        ))}
      </ol>
      <ConfirmDialog
        open={!!deleting}
        title="Delete this card?"
        description="The card and your review history for it are removed. This cannot be undone."
        confirmLabel="Delete card"
        busy={pending}
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      />
    </>
  );
}

export function DeckSettings({
  deck,
  subjects,
}: {
  deck: { id: string; title: string; description: string; subjectId: string | null };
  subjects: { id: string; title: string }[];
}) {
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();
  const toast = useToast();

  function remove() {
    start(async () => {
      const result = await deleteDeckAction(deck.id);
      setConfirm(false);
      if (result.ok) {
        toast.show(result.message ?? "Deck deleted.", "success");
        router.push("/flashcards");
      } else toast.show(result.error, "error");
    });
  }

  if (editing) {
    return <DeckForm subjects={subjects} initial={{ deckId: deck.id, title: deck.title, description: deck.description, subjectId: deck.subjectId }} onDone={() => setEditing(false)} />;
  }
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" size="sm" icon={<Pencil className="size-4" />} onClick={() => setEditing(true)}>Edit deck details</Button>
      <Button variant="secondary" size="sm" icon={<Trash2 className="size-4 text-red-600" />} onClick={() => setConfirm(true)}>Delete deck</Button>
      <ConfirmDialog
        open={confirm}
        title={`Delete "${deck.title}"?`}
        description="All its cards and your review history for them are removed. This cannot be undone."
        confirmLabel="Delete deck"
        busy={pending}
        onConfirm={remove}
        onCancel={() => setConfirm(false)}
      />
    </div>
  );
}

export function ResetProgressButton({ deckId }: { deckId: string }) {
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();
  const toast = useToast();
  return (
    <>
      <Button variant="ghost" size="sm" icon={<RotateCcw className="size-4" />} onClick={() => setConfirm(true)}>Start this deck afresh</Button>
      <ConfirmDialog
        open={confirm}
        title="Clear your progress on this deck?"
        description="Every card becomes new again. Only your own review history is cleared; the cards stay."
        confirmLabel="Clear progress"
        busy={pending}
        onConfirm={() =>
          start(async () => {
            const result = await resetDeckProgressAction(deckId);
            setConfirm(false);
            if (result.ok) {
              toast.show(result.message ?? "Cleared.", "success");
              router.refresh();
            } else toast.show(result.error, "error");
          })
        }
        onCancel={() => setConfirm(false)}
      />
    </>
  );
}
