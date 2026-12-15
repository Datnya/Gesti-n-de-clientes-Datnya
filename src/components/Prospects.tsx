import { useEffect, useState, type FormEvent } from "react";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import { prettyDate, today } from "../lib/dates";
import {
  draftTemplate, isFollowUpDue, normalizeLinkedIn, prospectFields, qualification,
  qualificationScore, stages, type Prospect,
} from "../lib/prospects";

const fields = [
  ["name", "Nombre o empresa"], ["company", "Organización"], ["role", "Cargo"],
  ["service", "Servicio de interés"], ["linkedin_url", "Perfil o empresa en LinkedIn"],
  ["contact", "Datos de contacto"], ["market", "País o mercado"], ["source", "Origen"],
  ["last_contact_on", "Último contacto"], ["meeting_on", "Fecha de reunión"],
  ["follow_on", "Próximo seguimiento"], ["follow_type", "Próxima acción"],
] as const;

const segments = ["Consultora", "Pyme con varias áreas", "Agencia", "Otro"] as const;

export function Prospects({ owner }: { owner?: string }) {
  const [rows, setRows] = useState<Prospect[]>([]);
  const [draft, setDraft] = useState<Partial<Prospect> | null>(null);
  const [error, setError] = useState("");
  const [messageStatus, setMessageStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [loading, setLoading] = useState(Boolean(owner));
  const [loadFailed, setLoadFailed] = useState(false);
  const [search, setSearch] = useState("");
  const [dueOnly, setDueOnly] = useState(false);
  const [messageKind, setMessageKind] = useState<"intro" | "follow">("intro");
  const [messageContext, setMessageContext] = useState("");

  useEffect(() => {
    let active = true;
    if (owner && supabase) {
      supabase.from("prospects").select("*").eq("owner_id", owner).order("name").then(({data, error}) => {
        if (!active) return;
        if (error) {
          setLoadFailed(true);
          setError("No se pudo cargar el CRM. " + error.message);
        } else {
          setRows(data as Prospect[]);
        }
        setLoading(false);
      });
    }
    return () => { active = false; };
  }, [owner]);

  function openDraft(prospect: Partial<Prospect>) {
    setError("");
    setMessageStatus("");
    setMessageContext("");
    setMessageKind(prospect.last_contact_on ? "follow" : "intro");
    setDraft(prospect);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || !owner || !supabase || busy || generating) return;
    const values = Object.fromEntries(prospectFields.map(key => [key, draft[key]?.trim() || null]));
    if (!values.name || !values.service) {
      setError("Ingresa el nombre y el servicio de interés.");
      return;
    }
    try {
      values.linkedin_url = normalizeLinkedIn(values.linkedin_url ?? "");
    } catch {
      setError("Escribe una URL de LinkedIn válida que apunte a un perfil o a una empresa.");
      return;
    }
    const criteria = Object.fromEntries(qualification.map(([key]) => [key, Boolean(draft[key])]));
    const record = { ...values, ...criteria };
    setBusy(true);
    setError("");
    try {
      const query = draft.id
        ? supabase.from("prospects").update(record).eq("id", draft.id).eq("owner_id", owner)
        : supabase.from("prospects").insert({ ...record, owner_id: owner });
      const { data, error } = await query.select("*").single();
      if (error) {
        setError(error.code === "23505" ? "Ya tienes un prospecto con ese enlace de LinkedIn." :
          "No se pudo guardar el prospecto. " + error.message);
        return;
      }
      setRows(current => [...current.filter(row => row.id !== data.id), data as Prospect]);
      setDraft(null);
    } catch {
      setError("No se pudo guardar el prospecto. Vuelve a intentarlo.");
    } finally {
      setBusy(false);
    }
  }

  async function generateMessage() {
    if (!draft || !supabase || !owner || generating || busy) return;
    if (!messageContext.trim()) {
      setMessageStatus("Escribe un contexto breve para personalizar el mensaje.");
      return;
    }
    setGenerating(true);
    setMessageStatus("Preparando borrador…");
    try {
      const { data, error } = await supabase.functions.invoke<{ draft: string }>("prospect-draft", {
        body: { kind: messageKind, agency: draft.segment === "Agencia", context: messageContext.trim() },
      });
      if (error instanceof FunctionsHttpError) {
        const details = await error.context.json().catch(() => null);
        setMessageStatus(details?.error ?? "La IA no está disponible. Puedes usar la plantilla.");
      } else if (error || !data?.draft) {
        setMessageStatus("La IA no está disponible. Puedes usar la plantilla.");
      } else {
        const message = data.draft;
        setDraft(current => current && { ...current, message_draft: message });
        setMessageStatus("Borrador listo para revisar y guardar.");
      }
    } catch {
      setMessageStatus("La IA no está disponible. Puedes usar la plantilla.");
    } finally {
      setGenerating(false);
    }
  }

  const date = today();
  const dueCount = rows.filter(row => isFollowUpDue(row, date)).length;
  const searchTerm = search.trim().toLocaleLowerCase();
  const visible = rows.filter(row =>
    (!dueOnly || isFollowUpDue(row, date)) && [row.name, row.company, row.service, row.market, row.segment, row.source,
      row.linkedin_url, row.role, row.signal].some(value => value?.toLocaleLowerCase().includes(searchTerm)))
    .sort((a, b) => Number(isFollowUpDue(b, date)) - Number(isFollowUpDue(a, date)) ||
      qualificationScore(b) - qualificationScore(a) || (a.follow_on ?? "9999").localeCompare(b.follow_on ?? "9999") ||
      (a.name ?? "").localeCompare(b.name ?? "", "es"));

  return <section className="panel prospect-panel">
    <div className="page-head"><h2>CRM de prospectos</h2>
      <button className="button primary" type="button" disabled={loading || loadFailed || !owner || !!draft}
        onClick={() => openDraft({ stage: stages[0] })}>Nuevo prospecto</button>
    </div>
    {error && <p role="alert">{error}</p>}
    {draft && <form className="form-grid prospect-form" onSubmit={submit}>
      {fields.map(([key, label]) =>
        <label key={key} className="field"><span>{label}</span>
          <input value={draft[key] ?? ""} onChange={event => setDraft({ ...draft, [key]: event.currentTarget.value })}
            required={key === "name" || key === "service"} type={key.endsWith("_on") ? "date" : "text"} />
        </label>
      )}
      <label className="field"><span>Tipo de empresa</span>
        <select value={draft.segment ?? ""} onChange={event => setDraft({ ...draft, segment: event.currentTarget.value })}>
          <option value="">Seleccionar</option>
          {segments.map(segment => <option key={segment}>{segment}</option>)}
        </select>
      </label>
      <label className="field"><span>Fase</span>
        <select value={draft.stage ?? stages[0]} onChange={event => setDraft({ ...draft, stage: event.currentTarget.value })}>
          {stages.map(stage => <option key={stage}>{stage}</option>)}
        </select>
      </label>
      {(["signal", "notes"] as const).map(key =>
        <label className="field" key={key}><span>{key === "signal" ? "Señal observada" : "Notas privadas"}</span>
          <textarea value={draft[key] ?? ""} onChange={event => setDraft({ ...draft, [key]: event.currentTarget.value })} />
        </label>
      )}
      <fieldset className="prospect-box">
        <legend>Calificación · {qualificationScore(draft)} de 4</legend>
        {qualification.map(([key, label]) =>
          <label key={key}><input type="checkbox" checked={Boolean(draft[key])}
            onChange={event => setDraft({ ...draft, [key]: event.currentTarget.checked })} /> {label}</label>
        )}
      </fieldset>
      <fieldset className="prospect-box">
        <legend>Mensaje de LinkedIn</legend>
        <label className="field"><span>Tipo de mensaje</span>
          <select value={messageKind} onChange={event => setMessageKind(event.currentTarget.value === "follow" ? "follow" : "intro")}>
            <option value="intro">Primer contacto</option><option value="follow">Seguimiento</option>
          </select>
        </label>
        <label className="field"><span>Contexto para OpenAI</span>
          <textarea maxLength={700} value={messageContext} placeholder="Ej. Consultora en expansión que publicó sobre la coordinación entre ventas y operaciones."
            onChange={event => setMessageContext(event.currentTarget.value)} />
        </label>
        <small>Incluye datos generales de la empresa. El botón de IA comparte este contexto y el tipo de mensaje con OpenAI.</small>
        <div className="agenda-actions">
          <button type="button" className="button" disabled={generating || busy} onClick={generateMessage}>Redactar con IA</button>
          <button type="button" className="button" disabled={generating || busy} onClick={() => {
            setDraft({ ...draft, message_draft: draftTemplate(messageKind, draft.segment === "Agencia") });
            setMessageStatus("Plantilla lista para personalizar.");
          }}>Usar plantilla</button>
        </div>
        {messageStatus && <small role="status">{messageStatus}</small>}
        <label className="field"><span>Borrador editable</span>
          <textarea rows={5} value={draft.message_draft ?? ""} disabled={generating}
            onChange={event => setDraft({ ...draft, message_draft: event.currentTarget.value })} />
        </label>
        <button type="button" className="button" disabled={generating || !draft.message_draft?.trim()} onClick={async () => {
          try {
            await navigator.clipboard.writeText(draft.message_draft ?? "");
            setMessageStatus("Borrador copiado.");
          } catch {
            setMessageStatus("Selecciona el texto del borrador para copiarlo.");
          }
        }}>Copiar borrador</button>
      </fieldset>
      <div className="agenda-actions prospect-form-actions">
        <button className="button primary" disabled={busy || generating}>Guardar prospecto</button>
        <button type="button" className="button" disabled={busy || generating}
          onClick={() => { setDraft(null); setError(""); }}>Cancelar</button>
      </div>
    </form>}
    {!loading && !loadFailed && <div className="prospect-filters">
      <label className="field"><span>Buscar prospectos</span>
        <input type="search" value={search} onChange={event => setSearch(event.currentTarget.value)}
          placeholder="Nombre, empresa, servicio o mercado" />
      </label>
      <button type="button" className="button" aria-pressed={dueOnly} onClick={() => setDueOnly(!dueOnly)}>
        Seguimientos al día de hoy · {dueCount}
      </button>
    </div>}
    {loading && <p>Cargando prospectos…</p>}
    {!loading && !loadFailed && <div className="prospect-stages">{stages.map(stage => <section key={stage}><h3>{stage}</h3>
      {visible.filter(row => row.stage === stage).map(row =>
        <button type="button" className="task-row" key={row.id} disabled={!!draft} onClick={() => openDraft(row)}>
          <span>{row.name}<small>{[row.company, row.service].filter(Boolean).join(" · ")}</small>
            <small>Calificación · {qualificationScore(row)} de 4</small>
            {row.meeting_on && <small>Reunión · {prettyDate(row.meeting_on)}</small>}
            {row.follow_on && <small className={isFollowUpDue(row, date) ? "prospect-due" : undefined}>
              {row.follow_type || "Seguimiento"} · {prettyDate(row.follow_on)}
            </small>}
          </span>
        </button>
      )}
      {!visible.some(row => row.stage === stage) && <p className="muted-small">Sin prospectos</p>}
    </section>)}</div>}
  </section>;
}
