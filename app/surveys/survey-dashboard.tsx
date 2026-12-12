"use client";
import { useEffect, useState } from "react";
import Brand from "../../components/brand";
import SurveyForm from "../../components/survey-form";
import SurveyBranding from "../../components/survey-branding";
import {
  surveyCsv,
  type Survey,
  type SurveyQuestion,
  type SurveyResult,
} from "../../lib/survey";

type Entry = { id: string; survey: Survey; active: boolean; responses: number; review: {token:string;published:boolean}|null };
const question = (): SurveyQuestion => ({
  prompt: "",
  type: "single",
  required: true,
  options: ["", ""],
  branches: [null, null],
});
const empty = (): Survey => ({
  title: "",
  description: "",
  closingMessage: "Thank you for taking the time to respond.",
  identifierLabel: "",
  questions: [question()],
});
async function api(path: string, init: RequestInit = {}): Promise<any> {
  const r = await fetch(path, init);
  const x: any = await r.json();
  if (!r.ok) throw Error(x.error || "Please try again.");
  return x;
}
export default function SurveyDashboard({ showAdminLink = false }: { showAdminLink?: boolean }) {
  const [list, setList] = useState<Entry[]>([]),
    [draft, setDraft] = useState<Survey>(empty),
    [id, setId] = useState(""),
    [view, setView] = useState<"list" | "edit" | "preview" | "results">("list"),
    [locked, setLocked] = useState(false),
    [results, setResults] = useState<SurveyResult[]>([]),
    [total, setTotal] = useState(0),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [file, setFile] = useState<File | null>(null),
    [topic, setTopic] = useState(""),
    [aiReview, setAiReview] = useState<{reviewNotes:string;sourceNotes:string[]}|null>(null),
    [count, setCount] = useState(5);
  async function load() {
    const x = await api("/api/surveys");
    setList(x.surveys);
  }
  useEffect(() => {
    load().catch((e) => setError(e.message));
    queueMicrotask(() => {
      if (new URLSearchParams(location.search).get("new") === "1")
        setView("edit");
    });
  }, []);
  async function action(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }
  function setQuestion(index: number, changes: Partial<SurveyQuestion>) {
    setDraft((d) => ({
      ...d,
      questions: d.questions.map((q, i) =>
        i === index ? { ...q, ...changes } : q,
      ),
    }));
  }
  function loadDraft(quiz: {
    title: string;
    description: string;
    questions: { prompt: string; options: string[] }[];
  }) {
    setDraft((d) => ({
      ...d,
      title: quiz.title,
      description: quiz.description,
      questions: quiz.questions.map((q) => {
        const options = q.options.filter(Boolean);
        return options.length >= 2
          ? {
              prompt: q.prompt,
              type: "single",
              required: true,
              options,
              branches: options.map(() => null),
            }
          : {
              prompt: q.prompt,
              type: "short",
              required: true,
              options: [],
              branches: [],
            };
      }),
    }));
  }
  async function importFile() {
    if (!file) throw Error("Choose a document.");
    const form = new FormData();
    form.set("file", file);
    const x = await api("/api/quiz-import", { method: "POST", body: form });
    if (
      draft.questions.some((q) => q.prompt) &&
      !confirm("Replace your current questions with the imported questions?")
    )
      return;
    loadDraft(x.quiz);
    const incomplete = x.quiz.questions.filter(
      (q: { options: string[] }) => q.options.filter(Boolean).length < 2,
    ).length;
    setMessage(
      `Imported ${x.quiz.questions.length} questions. ${incomplete ? `${incomplete} had fewer than two options and were imported as short text. ` : ""}Review every question and its options before saving.`,
    );
  }
  async function generate(fromFile = false) {
    if (
      !confirm(
        "Send this source and your instructions to the AI provider? Use only material you have permission to share, and remove personal or confidential information.",
      )
    )
      return;
    const requestId = crypto.randomUUID();
    for (let n = 0; n < 120; n++) {
      const q = await api("/api/ai/queue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId }),
      });
      if (q.ready) break;
      if (n === 119) throw Error("The queue is busy. Please try again.");
      await new Promise((resolve) => setTimeout(resolve, 4000));
    }
    const form = new FormData();
    form.set("requestId", requestId);
    form.set("sourceType", fromFile ? "document" : "topic");
    if (fromFile && file) form.set("file", file);
    else form.set("source", topic);
    if (fromFile) form.set("surveyInstructions", topic);
    form.set("count", String(count));
    form.set("kind", "survey");
    const x = await api("/api/ai/generate", { method: "POST", body: form });
    if (x.surveyDraft) {
      setDraft(x.surveyDraft.survey);
      setAiReview({reviewNotes:x.surveyDraft.reviewNotes,sourceNotes:x.surveyDraft.sourceNotes});
    } else if (x.quiz) { loadDraft(x.quiz); setAiReview(null); }
    else throw Error("Generation is still queued. Please try again.");
    setMessage(
      "AI draft loaded. Review the questions and response options before saving.",
    );
  }
  function exportCsv() {
    const url = URL.createObjectURL(
      new Blob([surveyCsv(draft, results)], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "survey-responses.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <>
      <header className="header">
        <Brand />
        <div className="row">
          <a className="text-link" href="/teacher">
            Quizzes
          </a>
          {showAdminLink && <a className="text-link" href="/admin">Admin</a>}
          <a className="text-link" href="/profile">
            My profile
          </a>
        </div>
      </header>
      <main className="dashboard">
        <div className="page-heading">
          <div>
            <span className="eyebrow">CREATOR SPACE</span>
            <h1>Surveys</h1>
          </div>
          {view === "list" && (
            <button
              className="btn"
              onClick={() => {
                setDraft(empty());
                setAiReview(null);
                setId("");
                setLocked(false);
                setView("edit");
              }}
            >
              Create survey
            </button>
          )}
        </div>
        {error && (
          <p className="alert" role="alert">
            {error}
          </p>
        )}
        {message && (
          <p className="notice" role="status">
            {message}
          </p>
        )}
        {view === "list" && (
          <>
            <p>
              Collect feedback through a shareable link. Respondents do not need
              an account.
            </p>
            {list.map((entry) => (
              <article className="editor-card" key={entry.id}>
                <h2>{entry.survey.title}</h2>
                <p>
                  {entry.responses} responses ·{" "}
                  {entry.review && !entry.review.published ? "Draft · awaiting publication" : entry.active ? "Open" : "Closed"}
                </p>
                <div className="row">
                  {entry.review && <button
                    className="btn small outline"
                    onClick={() => action(async () => {
                      const link=location.origin + "/s/" + entry.id + "#preview=" + entry.review!.token;
                      try { await navigator.clipboard.writeText(link); setMessage("Private review link copied. Preview responses are not saved."); }
                      catch { setMessage("Private review link: " + link); }
                    })}
                  >Copy review link</button>}
                  {entry.review && !entry.review.published && <button className="btn small" disabled={busy} onClick={() => {
                    if (!confirm("Publish this survey and allow participants to submit responses?")) return;
                    action(async () => { await api('/api/surveys/' + entry.id,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({publish:true})}); await load(); setMessage('Survey published. You can now copy its participant link.'); });
                  }}>Publish survey</button>}
                  {(!entry.review || entry.review.published) && <button
                    className="btn small"
                    onClick={() =>
                      action(async () => {
                        const link = location.origin + "/s/" + entry.id;
                        try {
                          await navigator.clipboard.writeText(link);
                          setMessage("Survey link copied.");
                        } catch {
                          setMessage("Survey link: " + link);
                        }
                      })
                    }
                  >
                    Copy participant link
                  </button>}
                  <button
                    className="btn small outline"
                    onClick={() => {
                      setId(entry.id);
                      setDraft(entry.survey);
                      setAiReview(null);
                      setLocked(entry.responses > 0);
                      setView("edit");
                    }}
                  >
                    Edit
                  </button>
                  <button
                    className="btn small outline"
                    onClick={() => {
                      setId("");
                      setAiReview(null);
                      setDraft({
                        ...entry.survey,
                        title: entry.survey.title + " (copy)",
                      });
                      setLocked(false);
                      setView("edit");
                    }}
                  >
                    Duplicate
                  </button>
                  <button
                    className="btn small outline"
                    onClick={() =>
                      action(async () => {
                        const x = await api(
                          "/api/surveys/" + entry.id + "?owner=1",
                        );
                        setDraft(x.survey);
                        setResults(x.responses);
                        setTotal(x.count);
                        setId(entry.id);
                        setView("results");
                      })
                    }
                  >
                    Results
                  </button>
                  {(!entry.review || entry.review.published) && <button
                    className="text-link"
                    onClick={() =>
                      action(async () => {
                        await api("/api/surveys/" + entry.id, {
                          method: "PATCH",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ active: !entry.active }),
                        });
                        await load();
                      })
                    }
                  >
                    {entry.active ? "Close" : "Reopen"}
                  </button>}
                  <button
                    className="text-link danger"
                    onClick={() => {
                      if (
                        confirm(
                          "Delete this survey and all its responses? This cannot be undone.",
                        )
                      )
                        action(async () => {
                          await api("/api/surveys/" + entry.id, {
                            method: "DELETE",
                          });
                          await load();
                        });
                    }}
                  >
                    Delete
                  </button>
                </div>
              </article>
            ))}
          </>
        )}
        {view === "edit" && (
          <>
            <button className="text-link" onClick={() => setView("list")}>
              ← Back to surveys
            </button>
            {locked && (
              <p className="notice">
                Questions and identifier settings are locked because this survey
                has responses. Duplicate it to make changes.
              </p>
            )}
            {!locked && (
              <section className="editor-card">
                <h2>Start with questions</h2>
                <label>
                  Import an existing question document
                  <input
                    type="file"
                    accept=".docx,.xlsx,.pptx,.pdf,.csv,.txt,.md"
                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                  />
                </label>
                <button
                  className="btn small outline"
                  disabled={busy || !file}
                  onClick={() => action(importFile)}
                >
                  Import questions
                </button>
                <p className="fine">
                  Uses the existing QuizMint question layout. Imported questions
                  are single choice; review them before saving.
                </p>
                <button
                  type="button"
                  className="btn small outline"
                  disabled={busy || !file || count < 1 || count > 50}
                  onClick={() => {
                    if (draft.questions.some((q) => q.prompt) && !confirm("Replace current questions with an AI draft?")) return;
                    action(() => generate(true));
                  }}
                >
                  Interpret document with AI
                </button>
                <p className="fine">AI accepts PDF, DOCX, PPTX, TXT, Markdown and CSV up to 8 MB. Review all generated questions before saving. Excel is supported by the separate import option.</p>
                <label>
                  Topic or instructions for AI
                  <textarea
                    value={topic}
                    maxLength={4000}
                    onChange={(e) => setTopic(e.target.value)}
                    placeholder="Describe the feedback you want to collect"
                  />
                </label>
                <label>
                  Number of questions
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={count}
                    onChange={(e) => setCount(Number(e.target.value))}
                  />
                </label>
                <button
                  className="btn small outline"
                  disabled={
                    busy || topic.trim().length < 10 || count < 1 || count > 50
                  }
                  onClick={() => {
                    if (
                      draft.questions.some((q) => q.prompt) &&
                      !confirm("Replace current questions with an AI draft?")
                    )
                      return;
                    action(generate);
                  }}
                >
                  Generate with AI
                </button>
                <p className="fine">
                  One AI question uses one question credit. Your topic is sent
                  to the configured AI provider. Review the generated questions.
                </p>
              </section>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                action(async () => {
                  await api(id ? "/api/surveys/" + id : "/api/surveys", {
                    method: id ? "PATCH" : "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(id ? { survey: draft } : { survey: draft, review: true }),
                  });
                  await load();
                  setView("list");
                  setMessage(id ? "Survey saved." : "Draft saved. Copy its private review link, then publish when ready.");
                });
              }}
            >
              {aiReview && <section className="notice"><strong>AI review notes</strong><p>{aiReview.reviewNotes}</p><p>Source notes are AI suggestions; check them against the document.</p><ol>{aiReview.sourceNotes.map((note,i)=><li key={i}>Question {i+1}: {note}</li>)}</ol></section>}
              <section className="editor-card">
                <label>
                  Survey title
                  <input
                    required
                    maxLength={120}
                    value={draft.title}
                    onChange={(e) =>
                      setDraft({ ...draft, title: e.target.value })
                    }
                  />
                </label>
                <label>
                  Description
                  <textarea
                    maxLength={1000}
                    value={draft.description}
                    onChange={(e) =>
                      setDraft({ ...draft, description: e.target.value })
                    }
                  />
                </label>
                <label>
                  Closing message
                  <textarea
                    maxLength={1000}
                    value={draft.closingMessage}
                    onChange={(e) =>
                      setDraft({ ...draft, closingMessage: e.target.value })
                    }
                  />
                </label>
                <label>
                  Required identifier label (leave blank for anonymous
                  responses)
                  <input
                    disabled={locked}
                    maxLength={100}
                    value={draft.identifierLabel}
                    onChange={(e) =>
                      setDraft({ ...draft, identifierLabel: e.target.value })
                    }
                    placeholder="e.g. Name, email address or student ID"
                  />
                </label>
              </section>
              <SurveyBranding
                survey={draft}
                onChange={(changes) => setDraft((d) => ({ ...d, ...changes }))}
                onError={setError}
              />
              {draft.questions.map((q, i) => (
                <fieldset className="editor-card" key={i} disabled={locked}>
                  <legend>Question {i + 1}</legend>
                  <label>
                    Question
                    <input
                      required
                      maxLength={1500}
                      value={q.prompt}
                      onChange={(e) =>
                        setQuestion(i, { prompt: e.target.value })
                      }
                    />
                  </label>
                  <label>
                    Question type
                    <select
                      value={q.type}
                      onChange={(e) => {
                        const type = e.target.value as SurveyQuestion["type"];
                        setQuestion(i, {
                          type,
                          options:
                            type === "single" || type === "multiple"
                              ? ["", ""]
                              : [],
                          branches: type === "single" ? [null, null] : [],
                        });
                      }}
                    >
                      <option value="single">Single choice</option>
                      <option value="multiple">Checkboxes</option>
                      <option value="short">Short text</option>
                      <option value="long">Long text</option>
                      <option value="rating">Rating 1–5</option>
                    </select>
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={q.required}
                      onChange={(e) =>
                        setQuestion(i, { required: e.target.checked })
                      }
                    />{" "}
                    Required
                  </label>
                  {(q.type === "single" || q.type === "multiple") && (
                    <>
                      {q.options.map((option, j) => (
                        <div key={j}>
                          <label>
                            Option {j + 1}
                            <input
                              required
                              maxLength={600}
                              value={option}
                              onChange={(e) =>
                                setQuestion(i, {
                                  options: q.options.map((v, k) =>
                                    k === j ? e.target.value : v,
                                  ),
                                })
                              }
                            />
                          </label>
                          {q.type === "single" && (
                            <label>
                              After this answer
                              <select
                                value={
                                  q.branches[j] === null
                                    ? "next"
                                    : String(q.branches[j])
                                }
                                onChange={(e) =>
                                  setQuestion(i, {
                                    branches: q.branches.map((v, k) =>
                                      k === j
                                        ? e.target.value === "next"
                                          ? null
                                          : Number(e.target.value)
                                        : v,
                                    ),
                                  })
                                }
                              >
                                <option value="next">Next question</option>
                                <option value="-1">End survey</option>
                                {draft.questions
                                  .slice(i + 1)
                                  .map((other, k) => (
                                    <option key={k} value={i + 1 + k}>
                                      Question {i + 2 + k}:{" "}
                                      {other.prompt || "(untitled)"}
                                    </option>
                                  ))}
                              </select>
                            </label>
                          )}
                        </div>
                      ))}
                      <button
                        type="button"
                        className="text-link"
                        disabled={q.options.length >= 10}
                        onClick={() =>
                          setQuestion(i, {
                            options: [...q.options, ""],
                            branches:
                              q.type === "single" ? [...q.branches, null] : [],
                          })
                        }
                      >
                        Add option
                      </button>
                      {q.options.length > 2 && (
                        <button
                          type="button"
                          className="text-link"
                          onClick={() =>
                            setQuestion(i, {
                              options: q.options.slice(0, -1),
                              branches: q.branches.slice(0, -1),
                            })
                          }
                        >
                          Remove last option
                        </button>
                      )}
                    </>
                  )}
                  <button
                    type="button"
                    className="text-link danger"
                    disabled={draft.questions.length === 1}
                    onClick={() => {
                      if (
                        draft.questions.some((a) =>
                          a.branches.some((b) => b !== null),
                        )
                      )
                        alert(
                          "Removing a question clears all branching rules.",
                        );
                      setDraft((d) => ({
                        ...d,
                        questions: d.questions
                          .filter((_, n) => n !== i)
                          .map((a) => ({
                            ...a,
                            branches: a.branches.map(() => null),
                          })),
                      }));
                    }}
                  >
                    Remove question
                  </button>
                </fieldset>
              ))}
              <div className="row">
                <button
                  type="button"
                  className="btn outline"
                  disabled={locked || draft.questions.length >= 50}
                  onClick={() =>
                    setDraft({
                      ...draft,
                      questions: [...draft.questions, question()],
                    })
                  }
                >
                  Add question
                </button>
                <button
                  type="button"
                  className="btn outline"
                  onClick={() => setView("preview")}
                >
                  Preview
                </button>
                <button className="btn" disabled={busy}>
                  {id ? "Save changes" : "Approve draft & create review link"}
                </button>
              </div>
            </form>
          </>
        )}
        {view === "preview" && (
          <>
            <button className="text-link" onClick={() => setView("edit")}>
              ← Back to editor
            </button>
            <p className="notice">Preview only. No response will be saved.</p>
            <SurveyForm survey={draft} preview />
          </>
        )}
        {view === "results" && (
          <>
            <button className="text-link" onClick={() => setView("list")}>
              ← Back to surveys
            </button>
            <h2>
              {draft.title} · {total} responses
            </h2>
            <p className="fine">
              Showing the latest {results.length} responses.
            </p>
            <button
              className="btn outline"
              disabled={!results.length}
              onClick={exportCsv}
            >
              Export displayed responses as CSV
            </button>
            {draft.questions.map((q, i) => (
              <section className="editor-card" key={i}>
                <h3>
                  {i + 1}. {q.prompt}
                </h3>
                <p className="fine">
                  {results.filter((r) => r.seen.includes(i)).length} shown ·{" "}
                  {
                    results.filter(
                      (r) => r.seen.includes(i) && r.answers[i] === null,
                    ).length
                  }{" "}
                  skipped
                </p>
                {q.type === "single" || q.type === "rating" ? (
                  (q.type === "rating"
                    ? ["1", "2", "3", "4", "5"]
                    : q.options
                  ).map((option, j) => (
                    <p key={j}>
                      {option}:{" "}
                      {
                        results.filter(
                          (r) => r.seen.includes(i) && r.answers[i] === j,
                        ).length
                      }
                    </p>
                  ))
                ) : q.type === "multiple" ? (
                  q.options.map((option) => (
                    <p key={option}>
                      {option}:{" "}
                      {
                        results.filter(
                          (r) =>
                            Array.isArray(r.answers[i]) &&
                            (r.answers[i] as string[]).includes(option),
                        ).length
                      }
                    </p>
                  ))
                ) : (
                  <ul>
                    {results
                      .filter((r) => r.seen.includes(i) && r.answers[i])
                      .map((r, j) => (
                        <li key={j}>{String(r.answers[i])}</li>
                      ))}
                  </ul>
                )}
              </section>
            ))}
            {draft.identifierLabel && (
              <section className="editor-card">
                <h3>Individual responses</h3>
                {results.map((r, i) => (
                  <details key={i}>
                    <summary>
                      {r.identifier} ·{" "}
                      {new Date(r.created).toLocaleString("en-GB")}
                    </summary>
                    {draft.questions.map((q, j) => (
                      <p key={j}>
                        {q.prompt}:{" "}
                        {!r.seen.includes(j)
                          ? "Not shown"
                          : r.answers[j] === null
                            ? "Skipped"
                            : Array.isArray(r.answers[j])
                              ? (r.answers[j] as string[]).join(", ")
                              : q.type === "single"
                                ? q.options[r.answers[j] as number]
                                : q.type === "rating"
                                  ? Number(r.answers[j]) + 1
                                  : String(r.answers[j])}
                      </p>
                    ))}
                  </details>
                ))}
              </section>
            )}
          </>
        )}
        {view === "results" &&
          draft.questions.map((q, i) => {
            if (!["single", "multiple", "rating"].includes(q.type)) return null;
            const options =
              q.type === "rating" ? ["1", "2", "3", "4", "5"] : q.options;
            const shown = results.filter((r) => r.seen.includes(i)).length;
            return (
              <section className="editor-card" key={"chart-" + i}>
                <h3>Response chart: {q.prompt}</h3>
                {options.map((option, j) => {
                  const n = results.filter((r) =>
                    q.type === "multiple"
                      ? Array.isArray(r.answers[i]) &&
                        (r.answers[i] as string[]).includes(option)
                      : r.answers[i] === j,
                  ).length;
                  return (
                    <label key={j}>
                      {option}: {n}
                      <progress value={n} max={Math.max(1, shown)} />
                    </label>
                  );
                })}
              </section>
            );
          })}
        {view === "results" && !draft.identifierLabel && (
          <section className="editor-card">
            <h3>Individual anonymous responses</h3>
            {results.map((r, i) => (
              <details key={i}>
                <summary>
                  Anonymous response ·{" "}
                  {new Date(r.created).toLocaleString("en-GB")}
                </summary>
                {draft.questions.map((q, j) => (
                  <p key={j}>
                    {q.prompt}:{" "}
                    {!r.seen.includes(j)
                      ? "Not shown"
                      : r.answers[j] === null
                        ? "Skipped"
                        : Array.isArray(r.answers[j])
                          ? (r.answers[j] as string[]).join(", ")
                          : q.type === "single"
                            ? q.options[r.answers[j] as number]
                            : q.type === "rating"
                              ? Number(r.answers[j]) + 1
                              : String(r.answers[j])}
                  </p>
                ))}
              </details>
            ))}
          </section>
        )}
      </main>
    </>
  );
}
