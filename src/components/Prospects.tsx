import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  CalendarClock,
  ChevronDown,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  UsersRound,
  X,
} from "lucide-react";
import { supabase } from "../lib/supabase";
import { prettyDate, today } from "../lib/dates";
import {
  draftTemplate,
  isFollowUpDue,
  qualification,
  qualificationScore,
  stages,
  type Prospect,
} from "../lib/prospects";

const segments = ["Consultora", "Pyme con varias áreas", "Agencia", "Otro"];
const services = [
  "Desarrollo de software a medida",
  "Plataforma de gestión",
  "Página web",
  "Automatización de procesos",
  "Soporte y mantenimiento",
  "Aplicativo",
];

type Draft = Partial<Prospect>;
function Dialog({
  title,
  busy,
  onClose,
  children,
}: {
  title: string;
  busy: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="crm-dialog"
      aria-labelledby="crm-modal-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <header className="crm-dialog-header">
        <h2 id="crm-modal-title">{title}</h2>
        <button
          type="button"
          className="icon-button"
          aria-label="Cerrar"
          disabled={busy}
          onClick={onClose}
        >
          <X size={20} />
        </button>
      </header>
      {children}
    </dialog>
  );
}

function TextField({
  label,
  property,
  draft,
  onChange,
  type = "text",
  required = false,
  placeholder,
  list,
}: {
  label: string;
  property: keyof Prospect;
  draft: Draft;
  onChange: (key: keyof Prospect, value: string) => void;
  type?: string;
  required?: boolean;
  placeholder?: string;
  list?: string;
}) {
  return (
    <label className="field">
      <span>
        {label}
        {required && <b> *</b>}
      </span>
      <input
        name={property}
        type={type}
        value={String(draft[property] ?? "")}
        onChange={(e) => onChange(property, e.target.value)}
        placeholder={placeholder}
        list={list}
        required={required}
      />
    </label>
  );
}

export function Prospects({ owner }: { owner?: string }) {
  const [rows, setRows] = useState<Prospect[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [mode, setMode] = useState<"record" | "message">("record");
  const [error, setError] = useState("");
  const [listError, setListError] = useState("");
  const [messageStatus, setMessageStatus] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(Boolean(owner));
  const [reload, setReload] = useState(0);
  const [search, setSearch] = useState("");
  const [stageFilter, setStageFilter] = useState("");
  const [dueOnly, setDueOnly] = useState(false);
  const [messageKind, setMessageKind] = useState<"intro" | "follow">("intro");
  const [messageContext, setMessageContext] = useState("");
  const saving = useRef(false);
  const newId = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    if (owner && supabase) {
      setLoading(true);
      supabase
        .from("prospects")
        .select("*")
        .eq("owner_id", owner)
        .order("name")
        .abortSignal(AbortSignal.timeout(20000))
        .then(({ data, error }) => {
          if (!active) return;
          if (error) setListError("No se pudo cargar el CRM. " + error.message);
          else {
            setRows((data ?? []) as Prospect[]);
            setListError("");
          }
          setLoading(false);
        });
    }
    return () => {
      active = false;
    };
  }, [owner, reload]);

  function openDraft(prospect: Draft, kind: "record" | "message" = "record") {
    setError("");
    setMessageStatus("");
    setMessageContext("");
    setNotice("");
    setMessageKind(prospect.last_contact_on ? "follow" : "intro");
    newId.current = prospect.id ? null : crypto.randomUUID();
    setMode(kind);
    setDraft(prospect);
  }
  function closeDraft() {
    if (saving.current) return;
    setDraft(null);
    setError("");
    setMessageStatus("");
  }
  function change(key: keyof Prospect, value: string | boolean) {
    setDraft((current) => (current ? { ...current, [key]: value } : null));
    if (error) setError("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || saving.current) return;
    if (!owner || !supabase) {
      setError("Inicia sesión para guardar el prospecto.");
      return;
    }
    const name = draft.name?.trim();
    if (mode === "record" && !name) {
      setError("Escribe el nombre del contacto para continuar.");
      event.currentTarget
        .querySelector<HTMLInputElement>('[name="name"]')
        ?.focus();
      return;
    }
    const invalidDate = Array.from(
      event.currentTarget.querySelectorAll<HTMLInputElement>(
        'input[type="date"]',
      ),
    ).find((input) => !input.validity.valid);
    if (invalidDate) {
      setError("Revisa que las fechas estén completas y sean válidas.");
      invalidDate.focus();
      return;
    }
    const editable = [
      "company",
      "segment",
      "role",
      "contact",
      "market",
      "last_contact_on",
      "follow_on",
      "follow_type",
    ] as const;
    const record =
      mode === "message"
        ? { message_draft: draft.message_draft?.trim() || null }
        : {
            ...Object.fromEntries(
              editable.map((key) => [key, draft[key]?.trim() || null]),
            ),
            name,
            service: draft.service?.trim() || "Por definir",
            stage: draft.stage || stages[0],
            ...Object.fromEntries(
              qualification.map(([key]) => [key, Boolean(draft[key])]),
            ),
          };
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      const query = draft.id
        ? supabase
            .from("prospects")
            .update(record)
            .eq("id", draft.id)
            .eq("owner_id", owner)
        : supabase
            .from("prospects")
            .upsert(
              { ...record, id: newId.current, owner_id: owner },
              { onConflict: "id" },
            );
      const { data, error } = await query
        .select("*")
        .abortSignal(AbortSignal.timeout(20000))
        .single();
      if (error || !data) {
        setError(
          "No se pudo guardar. " +
            (error?.message ?? "El sistema no confirmó el registro."),
        );
        return;
      }
      setRows((current) => [
        ...current.filter((row) => row.id !== data.id),
        data as Prospect,
      ]);
      if (!draft.id) {
        setSearch("");
        setStageFilter("");
        setDueOnly(false);
      }
      setNotice(
        mode === "message"
          ? "Borrador guardado"
          : "Prospecto guardado correctamente",
      );
      setDraft(null);
    } catch {
      setError(
        "No se pudo guardar el prospecto. Comprueba la conexión y vuelve a intentarlo.",
      );
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  const date = today();
  const dueCount = rows.filter((row) => isFollowUpDue(row, date)).length;
  const activeCount = rows.filter(
    (row) => row.stage !== "Servicio cerrado" && row.stage !== "Descartado",
  ).length;
  const searchTerm = search.trim().toLocaleLowerCase();
  const visible = rows
    .filter(
      (row) =>
        (!stageFilter || row.stage === stageFilter) &&
        (!dueOnly || isFollowUpDue(row, date)) &&
        [
          row.name,
          row.company,
          row.service,
          row.market,
          row.segment,
          row.role,
          row.contact,
        ].some((value) => value?.toLocaleLowerCase().includes(searchTerm)),
    )
    .sort(
      (a, b) =>
        Number(isFollowUpDue(b, date)) - Number(isFollowUpDue(a, date)) ||
        qualificationScore(b) - qualificationScore(a) ||
        (a.follow_on ?? "9999").localeCompare(b.follow_on ?? "9999") ||
        (a.name ?? "").localeCompare(b.name ?? "", "es"),
    );

  return (
    <section className="panel prospect-panel">
      <header className="crm-header">
        <div>
          <h2>CRM de prospectos</h2>
          <p>
            {rows.length}{" "}
            {rows.length === 1
              ? "contacto registrado"
              : "contactos registrados"}
          </p>
        </div>
        <button
          className="button primary"
          type="button"
          disabled={loading || !!listError || !owner}
          onClick={() => openDraft({ stage: stages[0] })}
        >
          <Plus size={17} /> Nuevo prospecto
        </button>
      </header>
      {listError && (
        <div className="crm-error" role="alert">
          {listError}{" "}
          <button
            type="button"
            className="small-add"
            disabled={loading}
            onClick={() => setReload((x) => x + 1)}
          >
            Reintentar
          </button>
        </div>
      )}
      {notice && (
        <p className="crm-notice" role="status">
          {notice}
        </p>
      )}
      {!loading && !listError && (
        <>
          <div className="crm-stats">
            <div>
              <span>
                <UsersRound size={15} /> Prospectos activos
              </span>
              <strong>{activeCount}</strong>
            </div>
            <button
              className="crm-stat-due"
              aria-label={"Seguimientos al día de hoy · " + dueCount}
              aria-pressed={dueOnly}
              onClick={() => {
                setDueOnly(!dueOnly);
                setStageFilter("");
              }}
            >
              <span>
                <CalendarClock size={15} /> Seguimientos de hoy o vencidos
              </span>
              <strong>{dueCount}</strong>
            </button>
            <div>
              <span>Servicios cerrados</span>
              <strong>
                {rows.filter((row) => row.stage === "Servicio cerrado").length}
              </strong>
            </div>
          </div>
          <div className="crm-filters">
            <label className="search-field">
              <Search size={16} />
              <input
                aria-label="Buscar prospectos"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar contacto, empresa o servicio…"
              />
            </label>
            <select
              aria-label="Filtrar por fase"
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value)}
            >
              <option value="">Todas las fases</option>
              {stages.map((stage) => (
                <option key={stage}>{stage}</option>
              ))}
            </select>
          </div>
          <div className="crm-list">
            {!!visible.length && (
              <div className="crm-list-head">
                <span>Contacto</span>
                <span>Servicio</span>
                <span>Fase</span>
                <span>Próximo seguimiento</span>
                <span />
              </div>
            )}
            {visible.map((row) => {
              const due = isFollowUpDue(row, date);
              const initials = (row.name ?? "?")
                .split(/\s+/)
                .map((word) => word.charAt(0))
                .filter(Boolean)
                .slice(0, 2)
                .join("")
                .toUpperCase();
              return (
                <article className="crm-row" key={row.id}>
                  <button
                    className="crm-contact"
                    onClick={() => openDraft(row)}
                  >
                    <span className="crm-avatar">{initials}</span>
                    <span>
                      <strong>{row.name}</strong>
                      <small>
                        {[row.company, row.segment].filter(Boolean).join(" · ")}
                      </small>
                    </span>
                  </button>
                  <span className="crm-service">
                    {row.service || "Por definir"}
                  </span>
                  <div className="crm-phase">
                    <span
                      className={
                        "crm-phase-pill " +
                        (row.stage === "Servicio cerrado"
                          ? "won"
                          : row.stage === "Descartado"
                            ? "inactive"
                            : "")
                      }
                    >
                      {row.stage}
                    </span>
                    <small>Calificación {qualificationScore(row)}/4</small>
                  </div>
                  <div className={"crm-follow" + (due ? " due" : "")}>
                    <strong>
                      {row.follow_on ? prettyDate(row.follow_on) : "Sin fecha"}
                    </strong>
                    {row.follow_type && <small>{row.follow_type}</small>}
                  </div>
                  <div className="crm-row-actions">
                    <button
                      className="icon-button"
                      aria-label={"Editar " + row.name}
                      onClick={() => openDraft(row)}
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      className="icon-button"
                      aria-label={"Preparar mensaje para " + row.name}
                      onClick={() => openDraft(row, "message")}
                    >
                      <MessageSquare size={17} />
                    </button>
                  </div>
                </article>
              );
            })}
            {!visible.length && (
              <div className="crm-empty">
                <UsersRound size={29} />
                <strong>
                  {rows.length ? "Sin resultados" : "Todavía no hay prospectos"}
                </strong>
                <span>
                  {rows.length
                    ? "Prueba con otro filtro."
                    : "Registra tu primer contacto comercial."}
                </span>
              </div>
            )}
          </div>
        </>
      )}
      {loading && <p className="muted-small">Cargando prospectos…</p>}
      {draft && (
        <Dialog
          title={
            mode === "message"
              ? "Preparar mensaje"
              : draft.id
                ? "Editar prospecto"
                : "Nuevo prospecto"
          }
          busy={busy}
          onClose={closeDraft}
        >
          <form noValidate onSubmit={submit} className="crm-form">
            <div className="crm-form-body">
              {mode === "record" ? (
                <>
                  <div className="form-grid crm-main-fields">
                    <TextField
                      label="Nombre del contacto"
                      property="name"
                      draft={draft}
                      onChange={change}
                      required
                      placeholder="Nombre y apellido"
                    />
                    <TextField
                      label="Nombre de la empresa"
                      property="company"
                      draft={draft}
                      onChange={change}
                      placeholder="Empresa"
                    />
                    <label className="field">
                      <span>Tipo de empresa</span>
                      <select
                        name="segment"
                        value={draft.segment ?? ""}
                        onChange={(e) => change("segment", e.target.value)}
                      >
                        <option value="">Seleccionar</option>
                        {segments.map((segment) => (
                          <option key={segment}>{segment}</option>
                        ))}
                        {draft.segment && !segments.includes(draft.segment) && (
                          <option>{draft.segment}</option>
                        )}
                      </select>
                    </label>
                    <TextField
                      label="Datos de contacto"
                      property="contact"
                      draft={draft}
                      onChange={change}
                      placeholder="Teléfono o correo"
                    />
                    <TextField
                      label="Servicio de interés"
                      property="service"
                      draft={draft}
                      onChange={change}
                      placeholder="Por definir"
                      list="crm-service-options"
                    />
                    <datalist id="crm-service-options">
                      {services.map((service) => (
                        <option key={service} value={service} />
                      ))}
                    </datalist>
                    <label className="field">
                      <span>Fase</span>
                      <select
                        name="stage"
                        value={draft.stage ?? stages[0]}
                        onChange={(e) => change("stage", e.target.value)}
                      >
                        {stages.map((stage) => (
                          <option key={stage}>{stage}</option>
                        ))}
                      </select>
                    </label>
                    <TextField
                      label="Último contacto"
                      property="last_contact_on"
                      draft={draft}
                      onChange={change}
                      type="date"
                    />
                    <TextField
                      label="Próximo seguimiento"
                      property="follow_on"
                      draft={draft}
                      onChange={change}
                      type="date"
                    />
                    <div className="crm-field-wide">
                      <TextField
                        label="Próxima acción"
                        property="follow_type"
                        draft={draft}
                        onChange={change}
                        placeholder="Ej. Retomar conversación en enero"
                      />
                    </div>
                  </div>
                  <details className="crm-extra">
                    <summary>
                      Información comercial <ChevronDown size={15} />
                    </summary>
                    <div className="form-grid">
                      <TextField
                        label="Cargo"
                        property="role"
                        draft={draft}
                        onChange={change}
                      />
                      <TextField
                        label="País o mercado"
                        property="market"
                        draft={draft}
                        onChange={change}
                      />
                    </div>
                    <strong className="crm-score">
                      Calificación · {qualificationScore(draft)} de 4
                    </strong>
                    <div className="crm-criteria">
                      {qualification.map(([key, label]) => (
                        <label key={key}>
                          <input
                            type="checkbox"
                            checked={Boolean(draft[key])}
                            onChange={(e) => change(key, e.target.checked)}
                          />{" "}
                          {label}
                        </label>
                      ))}
                    </div>
                  </details>
                </>
              ) : (
                <>
                  <div className="crm-message-name">
                    <strong>{draft.name}</strong>
                    <span>{draft.company}</span>
                  </div>
                  <label className="field">
                    <span>Tipo de mensaje</span>
                    <select
                      value={messageKind}
                      onChange={(e) =>
                        setMessageKind(
                          e.target.value === "follow" ? "follow" : "intro",
                        )
                      }
                    >
                      <option value="intro">Primer contacto</option>
                      <option value="follow">Seguimiento</option>
                    </select>
                  </label>
                  <label className="field">
                    <span>Detalle público para mencionar</span>
                    <textarea
                      rows={2}
                      maxLength={150}
                      value={messageContext}
                      placeholder="Un detalle relevante de la empresa"
                      onChange={(e) => setMessageContext(e.target.value)}
                    />
                  </label>
                  <button
                    type="button"
                    className="button subtle"
                    onClick={() => {
                      change(
                        "message_draft",
                        draftTemplate(messageKind, draft, messageContext),
                      );
                      setMessageStatus("Borrador listo");
                    }}
                  >
                    Generar borrador
                  </button>
                  <label className="field">
                    <span>Borrador editable</span>
                    <textarea
                      rows={5}
                      value={draft.message_draft ?? ""}
                      onChange={(e) => change("message_draft", e.target.value)}
                    />
                  </label>
                  <button
                    type="button"
                    className="button subtle"
                    disabled={!draft.message_draft?.trim()}
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(
                          draft.message_draft ?? "",
                        );
                        setMessageStatus("Borrador copiado.");
                      } catch {
                        setMessageStatus("Selecciona el texto para copiarlo.");
                      }
                    }}
                  >
                    Copiar borrador
                  </button>
                  {messageStatus && (
                    <p role="status" className="crm-notice">
                      {messageStatus}
                    </p>
                  )}
                </>
              )}
            </div>
            <footer className="crm-form-footer">
              {error && (
                <p role="alert" className="crm-error">
                  {error}
                </p>
              )}
              <div>
                <button
                  type="button"
                  className="button subtle"
                  disabled={busy}
                  onClick={closeDraft}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="button primary"
                  disabled={busy}
                >
                  {busy
                    ? "Guardando…"
                    : mode === "record"
                      ? "Guardar prospecto"
                      : "Guardar borrador"}
                </button>
              </div>
            </footer>
          </form>
        </Dialog>
      )}
    </section>
  );
}
