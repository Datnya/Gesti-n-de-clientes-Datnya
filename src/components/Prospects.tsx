import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  CalendarClock,
  ChevronDown,
  MessageSquare,
  Eye,
  Download,
  Trash2,
  Plus,
  Search,
  UsersRound,
  X,
} from "lucide-react";
import type { ProspectStore } from "./useProspects";
import {
  industries,
  channels,
  services,
  contactInfo,
  encodeContact,
  exportRows,
  prospectMeta,
  prospectAppointment,
  prospectFollowDate,
  encodeProspectMeta,
} from "../lib/prospect-details";
import { downloadExcel } from "../lib/excel";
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

type Draft = Partial<Prospect> & {
  phone?: string;
  email?: string;
  extra?: string;
  meeting_time?: string;
};
type FieldKey = keyof Draft;
function AutoText(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const e = ref.current;
    if (e) {
      e.style.height = "auto";
      e.style.height = e.scrollHeight + 2 + "px";
    }
  }, [props.value]);
  return (
    <textarea
      {...props}
      ref={ref}
      className={"crm-autotext " + (props.className ?? "")}
      rows={props.rows ?? 1}
    />
  );
}
function ChoiceField({
  label,
  property,
  value,
  options,
  change,
  searchable = false,
  empty = "Seleccionar",
}: {
  label: string;
  property: FieldKey;
  value: string;
  options: string[];
  change: (key: FieldKey, value: string) => void;
  searchable?: boolean;
  empty?: string;
}) {
  const [custom, setCustom] = useState(
    Boolean(
      value &&
      !options.includes(value) &&
      value !== "Otros" &&
      value !== "Otro",
    ),
  );
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const selected = custom
    ? "__other__"
    : value === "Otro" || value === "Otros"
      ? "__other__"
      : value;
  const choose = (option: string) => {
    const isOther = option === "__other__";
    setCustom(isOther);
    change(property, isOther ? "" : option);
    setOpen(false);
    setSearch("");
  };
  const matching = options.filter((option) =>
    option
      .toLocaleLowerCase("es")
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .includes(
        search.toLocaleLowerCase("es").normalize("NFD").replace(/\p{M}/gu, ""),
      ),
  );
  return (
    <div className="field crm-choice">
      <span>{label}</span>
      {searchable ? (
        <div className="crm-combo">
          <button
            type="button"
            aria-label={label}
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {selected === "__other__" ? "Otros" : value || empty}
            <ChevronDown size={15} />
          </button>
          {open && (
            <div className="crm-combo-menu">
              <input
                autoFocus
                type="search"
                aria-label={"Buscar " + label.toLowerCase()}
                placeholder="Escribe el rubro…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <div
                className="crm-combo-options"
                role="listbox"
                aria-label={label}
              >
                <button
                  type="button"
                  role="option"
                  aria-selected={!selected}
                  onClick={() => choose("")}
                >
                  {empty}
                </button>
                {matching.map((option) => (
                  <button
                    key={option}
                    type="button"
                    role="option"
                    aria-selected={selected === option}
                    onClick={() => choose(option)}
                  >
                    {option}
                  </button>
                ))}
                <button
                  type="button"
                  role="option"
                  aria-selected={selected === "__other__"}
                  onClick={() => choose("__other__")}
                >
                  Otros
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <select
          name={property}
          aria-label={label}
          value={selected}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">{empty}</option>
          {options.map((option) => (
            <option key={option}>{option}</option>
          ))}
          <option value="__other__">Otros</option>
        </select>
      )}
      {(custom || selected === "__other__") && (
        <AutoText
          aria-label={"Especifica " + label.toLowerCase()}
          data-custom="true"
          required
          value={custom ? value : ""}
          placeholder="Especifica…"
          onChange={(e) => {
            setCustom(true);
            change(property, e.target.value);
          }}
        />
      )}
    </div>
  );
}

function Dialog({
  title,
  busy,
  onClose,
  children,
  headerAction,
}: {
  title: string;
  busy: boolean;
  onClose: () => void;
  children: ReactNode;
  headerAction?: ReactNode;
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
        <div className="crm-dialog-actions">
          {headerAction}
          <button
            type="button"
            className="icon-button"
            aria-label="Cerrar"
            disabled={busy}
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </div>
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
}: {
  label: string;
  property: FieldKey;
  draft: Draft;
  onChange: (key: FieldKey, value: string) => void;
  type?: string;
  required?: boolean;
  placeholder?: string;
}) {
  return (
    <label className="field">
      <span>
        {label}
        {required && <b> *</b>}
      </span>
      {type === "date" || type === "time" ? (
        <input
          name={property}
          type={type}
          value={String(draft[property] ?? "")}
          onChange={(e) => onChange(property, e.target.value)}
          required={required}
        />
      ) : (
        <AutoText
          name={property}
          value={String(draft[property] ?? "")}
          onChange={(e) => onChange(property, e.target.value)}
          placeholder={placeholder}
          required={required}
        />
      )}
    </label>
  );
}

export function Prospects({
  owner,
  store,
  selectedId,
  onOpened,
}: {
  owner?: string;
  store: ProspectStore;
  selectedId?: string | null;
  onOpened?: () => void;
}) {
  const { rows, loading, listError, apply, reload } = store;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [mode, setMode] = useState<"record" | "message" | "view">("record");
  const [error, setError] = useState("");
  const [messageStatus, setMessageStatus] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [stageFilter, setStageFilter] = useState("");
  const [dueOnly, setDueOnly] = useState(false);
  const [messageKind, setMessageKind] = useState<"intro" | "follow">("intro");
  const [messageContext, setMessageContext] = useState("");
  const saving = useRef(false);
  const newId = useRef<string | null>(null);

  useEffect(() => {
    const p = rows.find((row) => row.id === selectedId);
    if (p) {
      openDraft(p, "view");
      onOpened?.();
    }
  }, [selectedId, rows]);

  function openDraft(
    prospect: Draft,
    kind: "record" | "message" | "view" = "record",
  ) {
    setError("");
    setMessageStatus("");
    setMessageContext("");
    setNotice("");
    setMessageKind(prospect.last_contact_on ? "follow" : "intro");
    newId.current = prospect.id ? null : crypto.randomUUID();
    setMode(kind);
    setDraft({
      ...prospect,
      ...contactInfo(prospect.contact),
      meeting_time: prospectAppointment(prospect)?.time ?? "",
    });
  }
  function closeDraft() {
    if (saving.current) return;
    setDraft(null);
    setError("");
    setMessageStatus("");
  }
  function change(key: FieldKey, value: string | boolean) {
    setDraft((current) => (current ? { ...current, [key]: value } : null));
    if (error) setError("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || mode === "view" || saving.current) return;
    if (!owner || !supabase) {
      setError("Inicia sesión para guardar el prospecto.");
      return;
    }
    const name = draft.name?.trim();
    if (mode === "record" && !name) {
      setError("Escribe el nombre del contacto para continuar.");
      event.currentTarget.querySelector<HTMLElement>('[name="name"]')?.focus();
      return;
    }
    const invalidDate = Array.from(
      event.currentTarget.querySelectorAll<HTMLInputElement>(
        'input[type="date"], input[type="time"]',
      ),
    ).find((input) => !input.validity.valid);
    if (invalidDate) {
      setError("Revisa que las fechas estén completas y sean válidas.");
      invalidDate.focus();
      return;
    }
    const missingCustom = Array.from(
      event.currentTarget.querySelectorAll<HTMLTextAreaElement>(
        "[data-custom]",
      ),
    ).find((input) => !input.value.trim());
    if (missingCustom) {
      setError("Completa el campo personalizado de Otros.");
      missingCustom.focus();
      return;
    }
    const editable = [
      "company",
      "segment",
      "role",
      "source",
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
            contact: encodeContact({
              phone: draft.phone ?? "",
              email: draft.email ?? "",
              extra: draft.extra,
            }),
            service: draft.service?.trim() || "Por definir",
            stage: draft.stage || stages[0],
            ...(draft.meeting_time && draft.follow_on
              ? {
                  follow_type: "Reunión",
                  notes: encodeProspectMeta({
                    ...prospectMeta(draft.notes),
                    appointment: {
                      date: draft.follow_on,
                      time: draft.meeting_time,
                      title:
                        prospectAppointment(draft)?.title ??
                        "Reunión con " + name,
                    },
                  }),
                }
              : prospectAppointment(draft) ||
                  prospectMeta(draft.notes).appointment
                ? {
                    notes: encodeProspectMeta({
                      ...prospectMeta(draft.notes),
                      appointment: undefined,
                    }),
                  }
                : {}),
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
      apply(data as Prospect);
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

  async function deleteProspect() {
    if (!draft?.id || !owner || !supabase || saving.current) return;
    if (
      !window.confirm(
        "¿Eliminar este prospecto y sus seguimientos de la lista?",
      )
    )
      return;
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      const { data, error } = await supabase
        .from("prospects")
        .update({
          notes: encodeProspectMeta({
            ...prospectMeta(draft.notes),
            deleted: true,
          }),
        })
        .eq("owner_id", owner)
        .eq("id", draft.id)
        .select("*")
        .single();
      if (error || !data) {
        setError("No se pudo eliminar el prospecto. " + (error?.message ?? ""));
        return;
      }
      apply(data as Prospect);
      setDraft(null);
      setNotice("Prospecto eliminado");
    } catch {
      setError("No se pudo eliminar el prospecto. Vuelve a intentarlo.");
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
        <div className="crm-header-actions">
          <button
            className="button subtle small"
            disabled={loading || !!listError || !rows.length}
            onClick={() =>
              downloadExcel(exportRows(rows), "prospectos-" + today() + ".xlsx")
            }
          >
            <Download size={16} /> Descargar Excel
          </button>
          <button
            className="button primary"
            type="button"
            disabled={loading || !!listError || !owner}
            onClick={() =>
              openDraft({ stage: stages[0], last_contact_on: today() })
            }
          >
            <Plus size={17} /> Nuevo prospecto
          </button>
        </div>
      </header>
      {listError && (
        <div className="crm-error" role="alert">
          {listError}{" "}
          <button
            type="button"
            className="small-add"
            disabled={loading}
            onClick={reload}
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
                    onClick={() => openDraft(row, "view")}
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
                    <strong>{prospectFollowDate(row) ?? "Sin fecha"}</strong>
                    {row.follow_type && <small>{row.follow_type}</small>}
                  </div>
                  <div className="crm-row-actions">
                    <button
                      className="icon-button"
                      aria-label={"Ver ficha de " + row.name}
                      onClick={() => openDraft(row, "view")}
                    >
                      <Eye size={17} />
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
            mode === "view"
              ? "Ficha del prospecto"
              : mode === "message"
                ? "Preparar mensaje"
                : draft.id
                  ? "Editar prospecto"
                  : "Nuevo prospecto"
          }
          busy={busy}
          onClose={closeDraft}
          headerAction={
            mode === "view" ? (
              <button
                type="button"
                className="button primary small"
                onClick={() => {
                  setMode("record");
                  setError("");
                }}
              >
                Editar prospecto
              </button>
            ) : undefined
          }
        >
          <form noValidate onSubmit={submit} className="crm-form">
            <div className="crm-form-body">
              {mode === "view" ? (
                <div className="crm-profile">
                  <div className="crm-profile-title">
                    <span className="crm-avatar">
                      {draft.name?.slice(0, 2).toUpperCase()}
                    </span>
                    <div>
                      <h3>{draft.name}</h3>
                      <span>{draft.company}</span>
                    </div>
                    <span className="crm-phase-pill">{draft.stage}</span>
                  </div>
                  <dl>
                    {[
                      ["Rubro de la empresa", draft.segment],
                      ["Red de contacto", draft.source],
                      ["Teléfono", draft.phone],
                      ["Correo", draft.email],
                      ["Cargo", draft.role],
                      ["País o mercado", draft.market],
                      ["Servicio de interés", draft.service],
                      [
                        "Última interacción",
                        draft.last_contact_on
                          ? prettyDate(draft.last_contact_on)
                          : null,
                      ],
                      ["Próximo seguimiento", prospectFollowDate(draft)],
                      ["Próxima acción", draft.follow_type],
                      ["Otros datos de contacto", draft.extra],
                      ["Calificación", qualificationScore(draft) + " de 4"],
                    ].map(([label, value]) => (
                      <div key={label}>
                        <dt>{label}</dt>
                        <dd>{value || "—"}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ) : mode === "record" ? (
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

                    <ChoiceField
                      key="segment"
                      label="Rubro de la empresa"
                      property="segment"
                      value={draft.segment ?? ""}
                      options={industries}
                      change={change}
                      searchable
                    />
                    <ChoiceField
                      key="source"
                      label="Red de contacto"
                      property="source"
                      value={draft.source ?? ""}
                      options={channels}
                      change={change}
                    />
                    <TextField
                      label="Teléfono del contacto"
                      property="phone"
                      draft={draft}
                      onChange={change}
                      placeholder="Número de teléfono"
                    />
                    <TextField
                      label="Correo"
                      property="email"
                      draft={draft}
                      onChange={change}
                      placeholder="Correo de contacto"
                    />
                    <ChoiceField
                      key="service"
                      label="Servicio de interés"
                      property="service"
                      value={draft.service ?? "Por definir"}
                      options={services}
                      change={change}
                    />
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
                      label="Última interacción"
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
                    {draft.follow_on && (
                      <TextField
                        label="Hora de reunión (Lima)"
                        property="meeting_time"
                        draft={draft}
                        onChange={change}
                        type="time"
                      />
                    )}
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
                    <AutoText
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
                    <AutoText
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
                {mode === "view" ? (
                  <>
                    <button
                      type="button"
                      className="delete-link"
                      disabled={busy}
                      onClick={() => void deleteProspect()}
                    >
                      <Trash2 size={16} /> Eliminar prospecto
                    </button>
                    <button
                      type="button"
                      className="button subtle"
                      onClick={closeDraft}
                    >
                      Cerrar
                    </button>
                  </>
                ) : (
                  <>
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
                  </>
                )}
              </div>
            </footer>
          </form>
        </Dialog>
      )}
    </section>
  );
}
