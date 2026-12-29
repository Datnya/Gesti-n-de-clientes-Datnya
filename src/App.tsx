import { useProspects } from "./components/useProspects";
import { MobileReminders } from "./components/MobileReminders";
import { disablePush } from "./lib/push";
import "./components/mobile-reminders.css";
import {
  followUps,
  completedFollowUp,
  followUpTitle,
  type FollowUp,
} from "./lib/prospect-details";
import {
  agendaEvents,
  agendaKey,
  goalUpdate,
  frequencyLabels,
  weekdays,
  type Frequency,
  type GoalRule,
  type AgendaEvent,
} from "./lib/goals";
import {
  CollectionFields,
  ReceivableFields,
  Receivables,
} from "./components/Receivables";
import {
  encodeReceivable,
  listReceivables,
  type PendingReceivable,
  pendingCategory,
  readReceivable,
  collectAmount,
} from "./lib/receivables";
import { ClientReceiptForm } from "./components/ClientReceiptForm";
import {
  clientReceipts,
  movementTitle,
  receiptDescription,
  receiptDetails,
} from "./lib/receipts";
import {
  historicalReceipt,
  running,
  firstDue,
  presetFor,
  readService,
  renewalSetup,
  serviceNotes,
} from "./lib/services";
import { FinanceChart } from "./components/FinanceChart";
import { financeRows, periodTotals, categories } from "./lib/finance";
import type { PaymentRule } from "./lib/workspace";
import { trustDevice, restoreDevice, forgetDevice } from "./lib/device";
import { serviceCosts } from "./lib/annual";
import { credentialText, credentialHtml } from "./lib/credentials";
import { DayList } from "./components/DayList";
import {
  readNotes,
  encodeNotes,
  activeClient,
  matches,
  monthlyNet,
  toggleValues,
  type Activity,
} from "./lib/workspace";
import { InvitationManager } from "./invitations/InvitationManager";
import BrandingLibrary from "./components/BrandingLibrary";
import { Prospects } from "./components/Prospects";
import "./components/agenda-crm.css";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from "react";
import type { Session } from "@supabase/supabase-js";
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Bell,
  BriefcaseBusiness,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  FolderOpen,
  Globe2,
  LayoutDashboard,
  LockKeyhole,
  LogOut,
  Menu,
  Pencil,
  ImagePlus,
  Plus,
  QrCode,
  Search,
  ShieldCheck,
  Trash2,
  UsersRound,
  Wallet,
  X,
} from "lucide-react";
import { configured, passwordLinkPending, supabase } from "./lib/supabase";
import {
  daysUntil,
  money,
  monthLabel,
  parseDay,
  prettyDate,
  today,
} from "./lib/dates";
import { decryptSecret, encryptSecret } from "./lib/vault";
import type {
  AnnualBilling,
  AnnualCostBreakdown,
  AnnualProviderCost,
  CalendarEvent,
  Client,
  Credential,
  Currency,
  Data,
  EventKind,
  Renewal,
  RenewalKind,
  RenewalPayment,
  Transaction,
} from "./lib/types";
import { ReceiptHistory } from "./components/AnnualLedger";
import {
  annualBreakdown,
  billingServices,
  calculateSupport,
  itemizedCharge,
  type BillingService,
} from "./lib/annual";
import { credentialPriority } from "./lib/credentials";

type View =
  "overview" | "clients" | "calendar" | "finances" | "others" | "qr-card";
const LOGIN_ALIAS = "datnya.monzon";
const LOGIN_EMAIL = "datnyamonzon1@gmail.com";
type Editor = {
  kind:
    | "client"
    | "renewal"
    | "credential"
    | "transaction"
    | "event"
    | "paid"
    | "annualBilling"
    | "clientReceipt"
    | "receivable"
    | "collectReceivable";
  item?:
    Client | Renewal | Credential | Transaction | CalendarEvent | AnnualBilling;
  clientId?: string;
  schedule?: CalendarEvent;
  historical?: boolean;
  billingYear?: number;
} | null;

const emptyData: Data = {
  clients: [],
  renewals: [],
  renewalPayments: [],
  annualBilling: [],
  credentials: [],
  transactions: [],
  events: [],
};
function BrandMark() {
  return (
    <img
      className="brand-mark"
      src="/favicon.svg?v=dm"
      alt="Logotipo DM de Datnya Monzón"
    />
  );
}
function LoginVisual() {
  return <div className="login-intro" aria-hidden="true" />;
}
const offsetDate = (days: number) => {
  const d = parseDay(today());
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const demoOwner = "vista-previa";
const demoData: Data = {
  clients: [
    {
      id: "demo-1",
      owner_id: demoOwner,
      company_name: "Estudio Aurora",
      legal_name: "Estudio Aurora S.A.C.",
      tax_id: "—",
      contact_name: "María Torres",
      phone: "+51 999 000 000",
      email: "contacto@ejemplo.com",
      website: "https://example.com",
      industry: "Diseño y creatividad",
      notes: "Datos de ejemplo para explorar la interfaz.",
      created_at: today(),
    },
    {
      id: "demo-2",
      owner_id: demoOwner,
      company_name: "Norte Digital",
      legal_name: "Norte Digital S.A.C.",
      tax_id: "—",
      contact_name: "Luis Ramírez",
      phone: "+51 988 000 000",
      email: "hola@ejemplo.org",
      website: "https://example.org",
      industry: "Tecnología",
      notes: null,
      created_at: today(),
    },
  ],
  renewals: [
    {
      id: "r1",
      owner_id: demoOwner,
      client_id: "demo-1",
      kind: "hosting",
      label: "Hosting principal",
      due_date: offsetDate(18),
      first_purchased_on: offsetDate(-347),
      provider_cost: 280,
      client_price: 450,
      currency: "PEN",
      billing_months: 12,
      notes:
        "Renovación con el proveedor de hosting; confirmar precio antes de avisar al cliente.",
      created_at: today(),
    },
    {
      id: "r2",
      owner_id: demoOwner,
      client_id: "demo-1",
      kind: "domain",
      label: "Dominio .com",
      due_date: offsetDate(47),
      first_purchased_on: offsetDate(-318),
      provider_cost: 65,
      client_price: 100,
      currency: "PEN",
      billing_months: 12,
      notes: null,
      created_at: today(),
    },
    {
      id: "r3",
      owner_id: demoOwner,
      client_id: "demo-2",
      kind: "support",
      label: "Soporte anual",
      due_date: offsetDate(94),
      first_purchased_on: null,
      provider_cost: 0,
      client_price: 600,
      currency: "PEN",
      billing_months: 12,
      notes: null,
      created_at: today(),
    },
  ],
  renewalPayments: [
    {
      id: "payment-demo-1",
      owner_id: demoOwner,
      renewal_id: "r1",
      paid_on: offsetDate(-347),
      renewal_due_on: offsetDate(-347),
      billing_year: parseDay(today()).getFullYear() - 1,
      provider_cost: 120,
      quoted_provider_cost: null,
      client_price: null,
      currency: "PEN",
      notes: "Precio promocional del primer año.",
      created_at: today(),
    },
    {
      id: "payment-demo-2",
      owner_id: demoOwner,
      renewal_id: "r2",
      paid_on: offsetDate(-318),
      renewal_due_on: offsetDate(-318),
      billing_year: parseDay(today()).getFullYear() - 1,
      provider_cost: 30,
      quoted_provider_cost: null,
      client_price: null,
      currency: "PEN",
      notes: null,
      created_at: today(),
    },
  ],
  annualBilling: [
    {
      id: "annual-demo-1",
      owner_id: demoOwner,
      client_id: "demo-1",
      billing_year: parseDay(today()).getFullYear() - 1,
      currency: "PEN",
      quoted_total: 200,
      charged_total: 200,
      quoted_hosting: 120,
      quoted_domain: 30,
      quoted_support: 50,
      charged_hosting: 120,
      charged_domain: 30,
      charged_support: 50,
      cost_breakdown: {
        version: 2,
        hosting: {
          currency: "PEN",
          estimated: 120,
          paid: 120,
          estimated_client_currency: null,
          paid_client_currency: null,
        },
        domain: {
          currency: "PEN",
          estimated: 30,
          paid: 30,
          estimated_client_currency: null,
          paid_client_currency: null,
        },
        support: true,
      },
      charged_on: offsetDate(-347),
      notes: "Primer año con precios promocionales.",
      created_at: today(),
    },
  ],
  credentials: [
    {
      id: "c1",
      owner_id: demoOwner,
      client_id: "demo-1",
      service: "cPanel",
      login_email: null,
      username: "usuario-ejemplo",
      login_url: "https://example.com/cpanel",
      encrypted_password: null,
      notes: "Ejemplo sin contraseña",
      created_at: today(),
    },
  ],
  transactions: [
    {
      id: "t1",
      owner_id: demoOwner,
      client_id: "demo-1",
      kind: "income",
      category: "Página web",
      description: "Diseño web corporativo",
      amount: 1800,
      currency: "PEN",
      occurred_on: offsetDate(-6),
      created_at: today(),
    },
    {
      id: "t2",
      owner_id: demoOwner,
      client_id: null,
      kind: "expense",
      category: "Herramientas",
      description: "Suscripción de diseño",
      amount: 75,
      currency: "PEN",
      occurred_on: offsetDate(-9),
      created_at: today(),
    },
  ],
  events: [
    {
      id: "e1",
      owner_id: demoOwner,
      client_id: "demo-2",
      kind: "deadline",
      title: "Entrega de propuesta",
      event_date: offsetDate(6),
      remind_days: 7,
      notes: "Revisar y enviar versión final.",
      completed: false,
      created_at: today(),
    },
  ],
};

const nav: { id: View; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "overview", label: "Resumen", icon: LayoutDashboard },
  { id: "clients", label: "Clientes", icon: UsersRound },
  { id: "calendar", label: "Calendario", icon: CalendarDays },
  { id: "finances", label: "Finanzas", icon: Wallet },
  { id: "others", label: "Otros", icon: FolderOpen },
  { id: "qr-card", label: "Tarjeta QR", icon: QrCode },
];

const kindLabel: Record<RenewalKind, string> = {
  hosting: "Hosting",
  domain: "Dominio",
  support: "Soporte",
  other: "Otro servicio",
};
const eventLabel: Record<EventKind, string> = {
  task: "Tarea",
  deadline: "Entrega",
  meeting: "Reunión",
};
const fromForm = (form: HTMLFormElement, name: string) =>
  String(new FormData(form).get(name) ?? "").trim();
const rawFromForm = (form: HTMLFormElement, name: string) =>
  String(new FormData(form).get(name) ?? "");
const optional = (value: string) => value || null;
const isUrl = (value: string) => !value || /^(https?:\/\/|www\.)/i.test(value);
const hrefFor = (value: string) =>
  /^www\./i.test(value) ? `https://${value}` : value;
const industries = [
  "Tecnología",
  "Comercio",
  "Gastronomía",
  "Salud",
  "Educación",
  "Construcción",
  "Inmobiliaria",
  "Turismo",
  "Servicios profesionales",
  "Finanzas",
  "Transporte y logística",
  "Manufactura",
  "Agricultura",
  "Belleza y bienestar",
  "Diseño y creatividad",
  "Entretenimiento",
  "Organización sin fines de lucro",
];
const getClient = (data: Data, id: string | null) =>
  data.clients.find((client) => client.id === id);

function Empty({
  icon: Icon,
  title,
  text,
  action,
}: {
  icon: typeof UsersRound;
  title: string;
  text: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <Icon size={24} />
      </div>
      <h3>{title}</h3>
      <p>{text}</p>
      {action}
    </div>
  );
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const crm = useProspects(session?.user.id);
  const [prospectToOpen, setProspectToOpen] = useState<string | null>(null);
  const [settingPassword, setSettingPassword] = useState(passwordLinkPending);
  const [authReady, setAuthReady] = useState(!configured);
  const [data, setData] = useState<Data>(configured ? emptyData : demoData);
  const [view, setView] = useState<View>("overview");
  const [otherView, setOtherView] = useState<
    "menu" | "branding" | "invitations"
  >("menu");
  const [editor, setEditor] = useState<Editor>(null);
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [period, setPeriod] = useState<string | null>(null);
  const [year, setYear] = useState(new Date().getFullYear());
  const [month, setMonth] = useState(new Date().getMonth());
  const [clientView, setClientView] = useState<"menu" | "registered" | "crm">(
    "menu",
  );
  const [industryFilter, setIndustryFilter] = useState("");
  const [onlyActive, setOnlyActive] = useState(false);
  const [day, setDay] = useState(today);
  const [agenda, setAgenda] = useState(today);
  const [showAlerts, setShowAlerts] = useState(false);
  const [mobileSettings, setMobileSettings] = useState(false);
  useEffect(() => {
    const refresh = () => setDay(today());
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  const pendingReceivables = useMemo(
    () => listReceivables(data.transactions),
    [data.transactions],
  );
  const prospectFollowUps = useMemo(
    () => followUps(crm.rows, day),
    [crm.rows, day],
  );
  const visibleEvents = useMemo(
    () => agendaEvents(data.events, year, month, day),
    [year, month, data.events, day],
  );
  const currentEvents = useMemo(
    () =>
      agendaEvents(
        data.events,
        parseDay(day).getFullYear(),
        parseDay(day).getMonth(),
        day,
      ),
    [data.events, day],
  );
  const activeIds = new Set(
    data.clients.filter((c) => activeClient(c, data, day)).map((c) => c.id),
  );
  const selectedPeriod = period ?? day.slice(0, 7);
  const financeYear = Number(selectedPeriod.slice(0, 4));
  const financeMonth = selectedPeriod.slice(5);
  const periodName = financeMonth
    ? monthLabel(Number(financeMonth) - 1, financeYear)
    : String(financeYear);
  const annualRecords = useMemo(
    () => financeRows(data, String(financeYear), day),
    [data, financeYear, day],
  );
  const records = annualRecords.filter((t) =>
    t.occurred_on.startsWith(selectedPeriod),
  );
  const movements: import("./lib/finance").FinanceRow[] = [
    ...records,
    ...data.transactions.filter(
      (t) =>
        !readReceivable(t) &&
        t.occurred_on > day &&
        t.occurred_on.startsWith(selectedPeriod),
    ),
  ].sort((a, b) => b.occurred_on.localeCompare(a.occurred_on));
  const schedules = data.events.filter((e) => readNotes(e.notes).months);
  function editSchedule(e: CalendarEvent) {
    const schedule = data.events.find((s) => s.id === e.id);
    if (schedule) setEditor({ kind: "transaction", schedule });
  }
  const net = monthlyNet(data, day);
  const filtered = data.clients.filter(
    (c) =>
      (!onlyActive || activeIds.has(c.id)) &&
      (!industryFilter || (c.industry || "Sin rubro") === industryFilter) &&
      matches(c, query),
  );
  const rubros = [
    ...new Set(data.clients.map((c) => c.industry || "Sin rubro")),
  ].sort((a, b) => a.localeCompare(b, "es"));
  function selectDate(date: string) {
    const d = parseDay(date);
    setYear(d.getFullYear());
    setMonth(d.getMonth());
    setAgenda(date);
    setCalendarMode("month");
  }
  function dayList(date: string, events: AgendaEvent[]) {
    return (
      <DayList
        date={date}
        followUps={prospectFollowUps.filter((item) => item.date === date)}
        openProspect={(id) => {
          openView("clients");
          setClientView("crm");
          setProspectToOpen(id);
        }}
        completeFollowUp={(item) => void completeProspectFollowUp(item)}
        receivables={pendingReceivables.filter(
          ({ item }) => item.occurred_on === date,
        )}
        collect={(item) => setEditor({ kind: "collectReceivable", item })}
        data={data}
        events={events}
        busy={busy}
        add={() =>
          setEditor({
            kind: "event",
            item: { event_date: date } as CalendarEvent,
          })
        }
        edit={(e) =>
          readNotes(e.notes).months
            ? editSchedule(e)
            : setEditor({
                kind: "event",
                item: data.events.find((item) => item.id === e.id),
              })
        }
        pay={markPaid}
        open={(r) => {
          openView("clients");
          setClientView("registered");
          setSelectedClientId(r.client_id);
        }}
        toggle={toggleEvent}
      />
    );
  }
  const [calendarMode, setCalendarMode] = useState<"month" | "year">("month");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [toast, setToast] = useState("");
  const [busy, setBusy] = useState(false);
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [recoverySent, setRecoverySent] = useState(false);
  const [vaultVerifier, setVaultVerifier] = useState<string | null>(null);
  const [passphrase, setPassphrase] = useState("");
  const [remembered, setRemembered] = useState(false);
  const owner = session?.user.id;
  useEffect(() => {
    let live = true;

    if (owner && vaultVerifier) {
      restoreDevice(owner, vaultVerifier)
        .then((value) => {
          if (live && value) {
            setPassphrase(value);
            setRemembered(true);
          }
        })
        .catch(() => {
          /* Allow manual setup if device storage was cleared. */
        });
    }
    return () => {
      live = false;
    };
  }, [owner, vaultVerifier]);
  async function removeTrust() {
    if (!owner) return;
    try {
      await forgetDevice(owner);
      setRemembered(false);
      setPassphrase("");
      setRevealed({});
      setToast("Se eliminó el acceso rápido en este navegador.");
    } catch {
      setToast("No se pudo eliminar el acceso rápido.");
    }
  }
  const [revealed, setRevealed] = useState<Record<string, string>>({});
  const [avatar, setAvatar] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const avatarInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data: result }) => {
      setSession(result.session);
      setAuthReady(true);
    });
    const { data: listener } = supabase.auth.onAuthStateChange(
      (event, nextSession) => {
        setSession(nextSession);
        if (event === "PASSWORD_RECOVERY") setSettingPassword(true);
        if (!nextSession) {
          setData(emptyData);
          setVaultVerifier(null);
          setRemembered(false);
          setPassphrase("");
          setRevealed({});
          setAvatar(null);
          setProfileOpen(false);
          setAgenda(today());
          setView("overview");
          setSelectedClientId(null);
          setEditor(null);
        }
      },
    );
    return () => listener.subscription.unsubscribe();
  }, []);

  async function loadData() {
    if (!supabase || !session) return;
    const [
      clients,
      renewals,
      renewalPayments,
      annualBilling,
      credentials,
      transactions,
      events,
      vault,
      profile,
    ] = await Promise.all([
      supabase.from("clients").select("*").order("company_name"),
      supabase.from("renewals").select("*").order("due_date"),
      supabase
        .from("renewal_payments")
        .select("*")
        .order("paid_on", { ascending: false }),
      supabase
        .from("client_annual_billing")
        .select("*")
        .order("billing_year", { ascending: false }),
      supabase.from("credentials").select("*").order("service"),
      supabase
        .from("transactions")
        .select("*")
        .order("occurred_on", { ascending: false }),
      supabase.from("calendar_events").select("*").order("event_date"),
      supabase.from("vault_settings").select("verifier").maybeSingle(),
      supabase.from("user_profiles").select("avatar_data").maybeSingle(),
    ]);
    const error = [
      clients,
      renewals,
      renewalPayments,
      annualBilling,
      credentials,
      transactions,
      events,
      vault,
      profile,
    ].find((result) => result.error)?.error;
    if (error) {
      setToast(`No se pudieron cargar los datos: ${error.message}`);
      return;
    }
    setData({
      clients: clients.data as Client[],
      renewals: renewals.data as Renewal[],
      renewalPayments: renewalPayments.data as RenewalPayment[],
      annualBilling: annualBilling.data as AnnualBilling[],
      credentials: credentials.data as Credential[],
      transactions: transactions.data as Transaction[],
      events: events.data as CalendarEvent[],
    });
    setVaultVerifier(vault.data?.verifier ?? null);
    setAvatar(profile.data?.avatar_data ?? null);
  }

  async function saveAvatar(value: string | null) {
    if (!supabase || !session) {
      setAvatar(value);
      setProfileOpen(false);
      setToast(
        value
          ? "Foto actualizada en la vista previa."
          : "Foto eliminada de la vista previa.",
      );
      return;
    }
    setBusy(true);
    const { error } = await supabase.from("user_profiles").upsert({
      owner_id: session.user.id,
      avatar_data: value,
    });
    setBusy(false);
    if (error) {
      setToast(`No se pudo guardar la foto: ${error.message}`);
      return;
    }
    setAvatar(value);
    setProfileOpen(false);
    setToast(
      value ? "Foto de perfil actualizada." : "Foto de perfil eliminada.",
    );
  }

  async function chooseAvatar(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 10 * 1024 * 1024) {
      setToast("Elige una imagen de hasta 10 MB.");
      return;
    }
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 256;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas no disponible");
      const side = Math.min(bitmap.width, bitmap.height);
      context.drawImage(
        bitmap,
        (bitmap.width - side) / 2,
        (bitmap.height - side) / 2,
        side,
        side,
        0,
        0,
        256,
        256,
      );
      bitmap.close();
      await saveAvatar(canvas.toDataURL("image/webp", 0.85));
    } catch {
      setToast("No se pudo abrir esa imagen. Prueba con JPG, PNG o WebP.");
    }
  }

  async function copyText(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      setToast(`Copiado al portapapeles: ${label}.`);
    } catch {
      setToast("No se pudo copiar. Revisa el permiso del portapapeles.");
    }
  }

  async function copyCredential(credential: Credential, all = false) {
    let password = "";
    if (!configured) password = "clave-de-ejemplo";
    else if (credential.encrypted_password) {
      if (!passphrase) {
        setToast("Configura el acceso rápido en esta ficha.");
        return;
      }
      try {
        password = await decryptSecret(
          credential.encrypted_password,
          passphrase,
        );
      } catch {
        setToast("No se pudo leer la contraseña. No se copió el acceso.");
        return;
      }
    }
    if (!all) {
      if (password) await copyText(password, "Contraseña");
      return;
    }
    const text = credentialText(credential, password);
    if (!text) {
      setToast("No hay datos para copiar.");
      return;
    }
    try {
      const html = credentialHtml(credential, password);
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/plain": new Blob([text], { type: "text/plain" }),
          "text/html": new Blob([html], { type: "text/html" }),
        }),
      ]);
      setToast("Acceso completo copiado");
    } catch {
      await copyText(text, "Acceso completo");
    }
  }

  async function signOut() {
    if (!supabase || !session) return;
    setBusy(true);
    await disablePush().catch(() => {});
    const { error } = await supabase.auth.signOut({ scope: "global" });
    setBusy(false);
    if (error) {
      setToast(`No se pudo cerrar sesión: ${error.message}`);
      return;
    }
    setSession(null);
    setData(emptyData);
    setPassphrase("");
    setRevealed({});
    setAvatar(null);
    setProfileOpen(false);
    setSelectedClientId(null);
    setEditor(null);
  }

  useEffect(() => {
    if (!session) return;
    void loadData();
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") void loadData();
    };
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () =>
      document.removeEventListener("visibilitychange", refreshWhenVisible);
  }, [session?.user.id]);
  useEffect(() => {
    if (!session) return;
    const openAgenda = (date: unknown) => {
      if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
      setView("calendar");
      selectDate(date);
      setMobileOpen(false);
      setShowAlerts(false);
    };
    const params = new URLSearchParams(location.search);
    if (params.has("agenda")) {
      openAgenda(params.get("agenda"));
      params.delete("agenda");
      history.replaceState(
        null,
        "",
        location.pathname + (params.size ? "?" + params : "") + location.hash,
      );
    }
    const message = (event: MessageEvent) => {
      if (event.data?.type === "OPEN_AGENDA") {
        crm.reload();
        void loadData();
        openAgenda(event.data.date);
      }
    };
    navigator.serviceWorker?.addEventListener("message", message);
    return () =>
      navigator.serviceWorker?.removeEventListener("message", message);
  }, [session?.user.id]);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 5500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const renewalsSorted = useMemo(
    () =>
      [...data.renewals].sort((a, b) => a.due_date.localeCompare(b.due_date)),
    [data.renewals],
  );
  const alerts = useMemo(
    () =>
      [
        ...prospectFollowUps
          .filter((f) => !f.completed && f.date <= day)
          .map((f) => ({
            id: f.id,
            date: f.date,
            title: followUpTitle(f),
            type: "prospect" as const,
            days: 0,
          })),
        ...pendingReceivables
          .filter(({ item }) => item.occurred_on <= day)
          .map(({ item, details }) => ({
            id: item.id,
            date: item.occurred_on,
            title: "Cobrar a " + details.debtor,
            type: "receivable" as const,
            days: daysUntil(item.occurred_on, day),
          })),
        ...data.renewals
          .filter((r) => daysUntil(r.due_date) <= 30)
          .map((r) => ({
            id: r.id,
            date: r.due_date,
            title: `${kindLabel[r.kind]} · ${getClient(data, r.client_id)?.company_name ?? "Cliente"}`,
            type: "renewal" as const,
            days: daysUntil(r.due_date),
          })),
        ...Array.from(
          {
            length:
              2 +
              Math.ceil(
                Math.max(1, ...data.events.map((e) => e.remind_days)) / 28,
              ),
          },
          (_, i) => i - 1,
        )
          .flatMap((offset) => {
            const d = new Date(
              parseDay(day).getFullYear(),
              parseDay(day).getMonth() + offset,
              1,
            );
            return agendaEvents(
              data.events,
              d.getFullYear(),
              d.getMonth(),
              day,
            );
          })
          .filter(
            (e) =>
              !e.completed && daysUntil(e.event_date, day) <= e.remind_days,
          )
          .map((e) => ({
            id: agendaKey(e),
            date: e.event_date,
            title: e.title,
            type: "event" as const,
            days: daysUntil(e.event_date),
          })),
      ].sort((a, b) => a.date.localeCompare(b.date)),
    [data, day, pendingReceivables, prospectFollowUps],
  );

  const selectedClient = getClient(data, selectedClientId);
  const selectedRenewals = data.renewals.filter(
    (renewal) => renewal.client_id === selectedClientId,
  );

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    const form = event.currentTarget;
    const identity = fromForm(form, "identity").toLowerCase();
    if (identity !== LOGIN_ALIAS && identity !== LOGIN_EMAIL) {
      setToast("Revisa el usuario o correo y la contraseña.");
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: LOGIN_EMAIL,
      password: rawFromForm(form, "password"),
    });
    setBusy(false);
    if (error)
      setToast("No se pudo iniciar sesión. Revisa el correo y la contraseña.");
  }

  async function sendPasswordLink() {
    if (!supabase) return;
    const form = document.querySelector<HTMLFormElement>("#login-form");
    if (!form) return;
    const identity = fromForm(form, "identity").toLowerCase();
    if (identity !== LOGIN_ALIAS && identity !== LOGIN_EMAIL) {
      setToast("Escribe primero tu usuario o correo para recibir el enlace.");
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(LOGIN_EMAIL);
    setBusy(false);
    if (error) {
      setToast(
        "No pudimos enviar el enlace. Espera unos minutos e inténtalo de nuevo.",
      );
      return;
    }
    setRecoverySent(true);
  }

  async function setAccountPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    const form = event.currentTarget;
    const password = rawFromForm(form, "password");
    const confirmation = rawFromForm(form, "confirmation");
    if (password.length < 8) {
      setToast("Usa una contraseña de al menos 8 caracteres.");
      return;
    }
    if (password !== confirmation) {
      setToast("Las contraseñas no coinciden.");
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) {
      setToast("No se pudo guardar la contraseña. Prueba de nuevo.");
      return;
    }
    setSettingPassword(false);
    setToast("Contraseña configurada. Ya puedes usar tu panel.");
    window.history.replaceState({}, "", window.location.pathname);
  }

  async function save(
    table:
      | "clients"
      | "renewals"
      | "credentials"
      | "transactions"
      | "calendar_events"
      | "renewal_payments"
      | "client_annual_billing",
    values: Record<string, unknown>,
    id?: string,
  ) {
    if (!supabase || !session) {
      setToast("Vista previa: conecta Supabase para guardar tus datos.");
      return false;
    }
    setBusy(true);
    const payload = { ...values, owner_id: session.user.id };
    const result = id
      ? await supabase.from(table).update(payload).eq("id", id)
      : await supabase.from(table).insert(payload);
    if (result.error) {
      setBusy(false);
      setToast(`No se pudo guardar: ${result.error.message}`);
      return false;
    }
    await loadData();
    setEditor(null);
    setBusy(false);
    setToast("Guardado correctamente");
    return true;
  }

  async function remove(
    table:
      | "clients"
      | "renewals"
      | "credentials"
      | "transactions"
      | "calendar_events"
      | "client_annual_billing",
    id: string,
    label: string,
  ) {
    if (!supabase || !session) {
      setToast("Vista previa: conecta Supabase para editar.");
      return false;
    }
    if (
      !window.confirm(`¿Eliminar ${label}? Esta acción no se puede deshacer.`)
    )
      return false;
    const { error } = await supabase.from(table).delete().eq("id", id);
    if (error) {
      setToast(`No se pudo eliminar: ${error.message}`);
      return false;
    }
    if (table === "clients") setSelectedClientId(null);
    await loadData();
    setToast("Eliminado");
    return true;
  }

  async function completeProspectFollowUp(follow: FollowUp) {
    if (
      !session ||
      !supabase ||
      busy ||
      follow.completed ||
      !follow.prospect.follow_on
    )
      return;
    if (!window.confirm("¿Marcar el seguimiento como realizado hoy?")) return;
    setBusy(true);
    try {
      const p = follow.prospect;
      const query = supabase
        .from("prospects")
        .update(completedFollowUp(p, today()))
        .eq("id", p.id)
        .eq("owner_id", session.user.id)
        .eq("follow_on", p.follow_on);
      const { data: row, error } = await (
        p.notes == null ? query.is("notes", null) : query.eq("notes", p.notes)
      )
        .select("*")
        .maybeSingle();
      if (error || !row) {
        setToast("No se pudo completar el seguimiento. Actualiza la ficha.");
        crm.reload();
        return;
      }
      crm.apply(row);
      setToast("Seguimiento realizado");
    } finally {
      setBusy(false);
    }
  }
  async function changePending(
    item: Transaction,
    values: Record<string, unknown> | null,
  ) {
    if (!supabase || !session || busy || !readReceivable(item)) return false;
    setBusy(true);
    try {
      const table = supabase.from("transactions");
      const change = values ? table.update(values) : table.delete();
      const query = change
        .eq("id", item.id)
        .eq("owner_id", session.user.id)
        .eq("category", item.category)
        .eq("description", item.description)
        .eq("amount", item.amount)
        .eq("currency", item.currency)
        .eq("occurred_on", item.occurred_on);
      const { data: updated, error } = await (
        item.client_id
          ? query.eq("client_id", item.client_id)
          : query.is("client_id", null)
      )
        .select("id")
        .maybeSingle();
      if (error) {
        setToast(`No se pudo actualizar el pendiente: ${error.message}`);
        return false;
      }
      await loadData();
      setEditor(null);
      if (!updated) {
        setToast("El pendiente ya cambió. Se actualizó la lista.");
        return false;
      }
      return true;
    } finally {
      setBusy(false);
    }
  }

  async function deleteReceiptYear(
    year: number,
    items: Transaction[],
    legacy: AnnualBilling[],
  ) {
    if (!supabase || !session || busy) return;
    if (
      !window.confirm(
        "¿Eliminar los " +
          (items.length + legacy.length) +
          " registros de cobro de " +
          year +
          "? Los movimientos correspondientes se quitarán de Finanzas y del resumen de ingresos.",
      )
    )
      return;
    setBusy(true);
    try {
      if (items.length) {
        const { error } = await supabase
          .from("transactions")
          .delete()
          .eq("owner_id", session.user.id)
          .in(
            "id",
            items.map((t) => t.id),
          );
        if (error) throw error;
      }
      if (legacy.length) {
        const { error } = await supabase
          .from("client_annual_billing")
          .delete()
          .eq("owner_id", session.user.id)
          .in(
            "id",
            legacy.map((t) => t.id),
          );
        if (error) throw error;
      }
      setToast("Cobros eliminados");
    } catch {
      setToast(
        "No se pudieron eliminar todos los registros. Revisa los que siguen en la ficha.",
      );
    } finally {
      await loadData();
      setBusy(false);
    }
  }

  function markPaid(renewal: Renewal) {
    setEditor({ kind: "paid", item: renewal });
  }

  async function unlockVault(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !session) {
      setToast("Conecta Supabase para usar los accesos.");
      return;
    }
    const form = event.currentTarget;
    const entered = rawFromForm(form, "passphrase");
    const remember = fromForm(form, "remember") === "on";
    if (!vaultVerifier && entered !== rawFromForm(form, "confirm")) {
      setToast("Las claves no coinciden.");
      return;
    }
    if (entered.length < 12) {
      setToast("Usa una clave maestra de al menos 12 caracteres.");
      return;
    }
    setBusy(true);
    try {
      let current = vaultVerifier;
      if (vaultVerifier) {
        if ((await decryptSecret(vaultVerifier, entered)) !== "gestor-vault-v1")
          throw new Error("Clave incorrecta");
      } else {
        const verifier = await encryptSecret("gestor-vault-v1", entered);
        const { error } = await supabase
          .from("vault_settings")
          .insert({ owner_id: session.user.id, verifier });
        if (error) throw error;
        current = verifier;
        setVaultVerifier(verifier);
      }
      if (!current) throw new Error();
      if (remember) {
        try {
          await trustDevice(session.user.id, current, entered);
          setRemembered(true);
        } catch {
          setPassphrase(entered);
          setToast(
            "Solo se habilitó esta sesión. El navegador no permite recordar el dispositivo.",
          );
          return;
        }
      }
      setPassphrase(entered);
      setToast(
        remember
          ? "Acceso rápido activado en este navegador"
          : "Accesos disponibles durante esta sesión",
      );
    } catch {
      setToast("Revisa tu clave maestra e inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  async function reveal(credential: Credential) {
    if (revealed[credential.id]) {
      setRevealed((current) => {
        const next = { ...current };
        delete next[credential.id];
        return next;
      });
      return;
    }
    if (!configured) {
      setRevealed((current) => ({
        ...current,
        [credential.id]: "clave-de-ejemplo",
      }));
      return;
    }
    if (!passphrase) return;
    if (!credential.encrypted_password) {
      setToast("No hay una contraseña guardada.");
      return;
    }
    try {
      const plaintext = await decryptSecret(
        credential.encrypted_password,
        passphrase,
      );
      setRevealed((current) => ({ ...current, [credential.id]: plaintext }));
    } catch {
      setToast("No se pudo leer esta contraseña.");
    }
  }

  async function submitEditor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor) return;
    const form = event.currentTarget;
    const id = editor.item?.id;
    const clientId = fromForm(form, "client_id");
    if (editor.kind === "client") {
      const website = fromForm(form, "website");
      if (!isUrl(website)) {
        setToast("El sitio web debe comenzar con www., https:// o http://");
        return;
      }
      if (!fromForm(form, "company_name")) {
        setToast("Escribe el nombre de la empresa.");
        return;
      }
      const industry = fromForm(form, "industry");
      const customIndustry = fromForm(form, "industry_other");
      if (industry === "other" && !customIndustry) {
        setToast("Escribe el rubro de la empresa.");
        return;
      }
      await save(
        "clients",
        {
          company_name: fromForm(form, "company_name"),
          legal_name: optional(fromForm(form, "legal_name")),
          tax_id: optional(fromForm(form, "tax_id")),
          contact_name: optional(fromForm(form, "contact_name")),
          phone: optional(fromForm(form, "phone")),
          email: optional(fromForm(form, "email")),
          website: optional(website),
          industry: optional(industry === "other" ? customIndustry : industry),
          notes: encodeNotes(optional(fromForm(form, "notes")), {
            activity: fromForm(form, "activity") as Activity,
          }),
        },
        id,
      );
    } else if (editor.kind === "renewal") {
      const setup = renewalSetup(new FormData(form));
      const first = fromForm(form, "first_purchased_on");
      const due = fromForm(form, "due_date");
      if (first && due <= first) {
        setToast("El vencimiento debe ser posterior a la primera compra.");
        return;
      }
      if (setup.initialPaid && (!first || first > today())) {
        setToast(
          "Indica la fecha original de compra para guardar el pago al proveedor.",
        );
        return;
      }
      if (!fromForm(form, "label")) {
        setToast("Escribe el nombre del servicio.");
        return;
      }
      await save(
        "renewals",
        {
          client_id: clientId,
          kind: fromForm(form, "kind"),
          label: fromForm(form, "label"),
          due_date: fromForm(form, "due_date"),
          first_purchased_on: optional(fromForm(form, "first_purchased_on")),
          provider_cost: fromForm(form, "provider_cost")
            ? Number(fromForm(form, "provider_cost"))
            : null,
          client_price: (editor.item as Renewal | undefined)?.client_price ?? 0,
          currency: fromForm(form, "currency"),
          billing_months: Number(fromForm(form, "billing_months")),
          notes: serviceNotes(optional(fromForm(form, "notes")), setup),
        },
        id,
      );
    } else if (editor.kind === "paid") {
      if (!supabase || !session) {
        setToast("Conecta Supabase para registrar pagos.");
        return;
      }
      const renewal = editor.item as Renewal;
      if (fromForm(form, "paid_on") > today()) {
        setToast("El pago no puede tener una fecha futura.");
        return;
      }
      setBusy(true);
      const { error } = await supabase.rpc("record_renewal_payment", {
        p_renewal_id: renewal.id,
        p_expected_due_on: renewal.due_date,
        p_paid_on: fromForm(form, "paid_on"),
        p_provider_cost: Number(fromForm(form, "provider_cost")),
        p_client_price: null,
        p_next_provider_cost: fromForm(form, "next_provider_cost")
          ? Number(fromForm(form, "next_provider_cost"))
          : null,
        p_notes: optional(fromForm(form, "notes")),
      });
      setBusy(false);
      if (error) {
        setToast(`No se pudo registrar el pago: ${error.message}`);
        return;
      }
      await loadData();
      setEditor(null);
      setToast(
        "Pago registrado en Finanzas y próximo vencimiento actualizado.",
      );
    } else if (editor.kind === "receivable") {
      const item = editor.item as Transaction | undefined;
      const client = getClient(data, clientId);
      const debtor = fromForm(form, "debtor") || client?.company_name;
      const amount = Number(fromForm(form, "amount"));
      const due = fromForm(form, "due_on");
      if (!debtor || !due || !Number.isFinite(amount) || amount <= 0) {
        setToast("Completa el nombre, el monto y la fecha acordada.");
        return;
      }
      const values = {
        kind: "income",
        category: pendingCategory,
        description: encodeReceivable({
          type:
            fromForm(form, "receivable_type") === "client" ? "client" : "loan",
          debtor,
          concept: fromForm(form, "concept"),
          payments: item ? readReceivable(item)?.payments : undefined,
        }),
        client_id: client?.id ?? null,
        amount,
        currency: fromForm(form, "currency"),
        occurred_on: due,
      };
      if (item) {
        if (await changePending(item, values))
          setToast("Pendiente actualizado");
      } else await save("transactions", values);
    } else if (editor.kind === "collectReceivable") {
      const item = editor.item as Transaction;
      const details = readReceivable(item);
      const date = fromForm(form, "received_on");
      if (!details || !date || date > today()) {
        setToast("Indica la fecha real en que recibiste el pago.");
        return;
      }
      const payment = collectAmount(
        item,
        date,
        Number(fromForm(form, "received_amount")),
        crypto.randomUUID(),
      );
      if (!payment) {
        setToast("El abono debe ser mayor a cero y no superar el saldo.");
        return;
      }
      if (await changePending(item, payment)) {
        setPeriod(date.slice(0, 7));
        setToast("Abono registrado como ingreso");
      }
    } else if (editor.kind === "clientReceipt") {
      const previous = editor.item as Transaction | undefined;
      const date = fromForm(form, "occurred_on");
      const title = fromForm(form, "receipt_title");
      const number = (field: string) =>
        fromForm(form, field) === "" ? null : Number(fromForm(form, field));
      const development = number("development") ?? 0;
      const packagePrice = number("package_price") ?? 0;
      const billedHosting = number("billed_hosting");
      const billedDomain = number("billed_domain");
      const billed =
        packagePrice && (billedHosting !== null || billedDomain !== null)
          ? { hosting: billedHosting ?? 0, domain: billedDomain ?? 0 }
          : undefined;
      if (
        billed &&
        Math.round((billed.hosting + billed.domain) * 100) >
          Math.round(packagePrice * 100)
      ) {
        setToast(
          "El cobro de hosting y dominio debe caber en el importe del paquete.",
        );
        return;
      }
      const amount = Math.round((development + packagePrice) * 100) / 100;
      const client = editor.clientId ?? previous?.client_id;
      if (!client || !title || amount <= 0 || !date || date > today()) {
        setToast("Completa el servicio, un importe y la fecha real del cobro.");
        return;
      }
      await save(
        "transactions",
        {
          client_id: client,
          kind: "income",
          category: "Cobro de cliente",
          occurred_on: date,
          amount,
          currency: fromForm(form, "currency"),
          description: receiptDescription({
            title,
            development,
            packagePrice,
            billed,
            hosting: packagePrice ? number("hosting_cost") : null,
            domain: packagePrice ? number("domain_cost") : null,
          }),
        },
        id,
      );
    } else if (editor.kind === "annualBilling") {
      const year = Number(fromForm(form, "billing_year"));
      const formData = new FormData(form);
      const selected = billingServices.filter((service) =>
        formData.has(`include_${service}`),
      );
      if (!selected.length) {
        const previous = editor.item as AnnualBilling | undefined;
        if (!previous || previous.cost_breakdown || itemizedCharge(previous)) {
          setToast(
            "Selecciona al menos un servicio: hosting, dominio o soporte.",
          );
          return;
        }
        await save(
          "client_annual_billing",
          {
            billing_year: year,
            currency: fromForm(form, "currency"),
            charged_on: optional(fromForm(form, "charged_on")),
            notes: optional(fromForm(form, "notes")),
          },
          previous.id,
        );
        return;
      }
      const inputAmount = (name: string) => {
        const raw = fromForm(form, name);
        return raw === "" ? null : Number(raw);
      };
      const chargedTotal = inputAmount("charged_total");
      if (chargedTotal === null) {
        setToast("Ingresa el total que te pagó el cliente.");
        return;
      }
      const clientCurrency = fromForm(form, "currency") as Currency;
      const providerCost = (
        service: "hosting" | "domain",
      ): AnnualProviderCost | null => {
        if (!selected.includes(service)) return null;
        const providerCurrency = fromForm(
          form,
          `${service}_currency`,
        ) as Currency;
        const previous = (editor.item as AnnualBilling | undefined)
          ?.cost_breakdown?.[service];
        const keepPreviousEstimate = previous?.currency === providerCurrency;
        return {
          currency: providerCurrency,
          estimated: keepPreviousEstimate ? previous.estimated : null,
          paid: inputAmount(`${service}_paid`),
          estimated_client_currency: keepPreviousEstimate
            ? previous.estimated_client_currency
            : null,
          paid_client_currency:
            providerCurrency === clientCurrency
              ? null
              : inputAmount(`${service}_paid_client_currency`),
        };
      };
      const breakdown: AnnualCostBreakdown = {
        version: 2,
        hosting: providerCost("hosting"),
        domain: providerCost("domain"),
        support: selected.includes("support"),
      };
      for (const service of ["hosting", "domain"] as const) {
        const cost = breakdown[service];
        if (!cost || cost.currency === clientCurrency) continue;
        if (cost.paid_client_currency !== null && cost.paid === null) {
          setToast(
            `En ${service === "hosting" ? "hosting" : "dominio"}, ingresa el costo original antes de su equivalente en ${clientCurrency}.`,
          );
          return;
        }
      }
      await save(
        "client_annual_billing",
        {
          client_id:
            editor.clientId ?? (editor.item as AnnualBilling).client_id,
          billing_year: year,
          currency: clientCurrency,
          charged_total: chargedTotal,
          cost_breakdown: breakdown,
          charged_on: optional(fromForm(form, "charged_on")),
          notes: optional(fromForm(form, "notes")),
        },
        id,
      );
    } else if (editor.kind === "credential") {
      const loginUrl = fromForm(form, "login_url");
      if (!isUrl(loginUrl)) {
        setToast(
          "El enlace de acceso debe comenzar con www., http:// o https://",
        );
        return;
      }
      const password = rawFromForm(form, "password");
      if (password && !passphrase) {
        setToast("Configura primero el acceso rápido en la ficha del cliente.");
        return;
      }
      setRevealed({});
      const encrypted = password
        ? await encryptSecret(password, passphrase)
        : ((editor.item as Credential | undefined)?.encrypted_password ?? null);
      const service = fromForm(form, "service");
      const customService = fromForm(form, "service_other");
      if (service === "other" && !customService) {
        setToast("Escribe el nombre del otro tipo de acceso.");
        return;
      }
      await save(
        "credentials",
        {
          client_id: clientId,
          service: service === "other" ? customService : service,
          login_email: optional(fromForm(form, "login_email")),
          username: optional(fromForm(form, "username")),
          login_url: optional(loginUrl),
          encrypted_password: encrypted,
          notes: optional(fromForm(form, "notes")),
        },

        id,
      );
    } else if (editor.kind === "transaction") {
      const category =
        fromForm(form, "category") === "other"
          ? fromForm(form, "customCategory")
          : fromForm(form, "category");
      const description = fromForm(form, "description");
      if (!category || !description) {
        setToast("Completa la categoría y la descripción.");
        return;
      }
      const date = fromForm(form, "occurred_on");
      const kind = fromForm(form, "kind");
      const currency = fromForm(form, "currency") as Currency;
      const amount = Number(fromForm(form, "amount"));
      const frequency = fromForm(form, "frequency");
      if (
        kind === "expense" &&
        (frequency === "monthly" || frequency === "yearly")
      ) {
        const source = editor.schedule;
        const meta = readNotes(source?.notes ?? null);
        const end = fromForm(form, "end");
        const paid = meta.rule?.paid ?? {};
        if (
          end &&
          (end < date || Object.values(paid).some((p) => p.date > end))
        ) {
          setToast(
            "La fecha final debe incluir el primer vencimiento y los pagos registrados.",
          );
          return;
        }
        const rule: PaymentRule = {
          amount,
          category,
          currency,
          frequency,
          end: end || undefined,
          paid,
        };
        let notes = encodeNotes(meta.notes, {
          months: meta.months ?? [],
          rule,
        });
        const payment = {
          title: description,
          kind: "task",
          client_id: optional(clientId),
          event_date: date,
          remind_days: source?.remind_days ?? 3,
          completed: false,
        };
        if (!source && fromForm(form, "first_paid") === "on") {
          const changed = toggleValues({ ...payment, notes } as CalendarEvent);
          if (changed.notes) notes = changed.notes;
        }
        const ok = await save(
          "calendar_events",
          { ...payment, notes },
          source?.id,
        );
        if (ok && !source) {
          setPeriod(date.slice(0, 7));
          setToast("Pago recurrente guardado en Finanzas y Calendario.");
        }
      } else {
        if (editor.schedule) return;
        const ok = await save(
          "transactions",
          {
            client_id: optional(clientId),
            kind,
            category,
            description,
            amount,
            currency,
            occurred_on: date,
          },
          id,
        );
        if (ok && !date.startsWith(selectedPeriod)) setPeriod(date.slice(0, 7));
      }
    } else if (editor.kind === "event") {
      if (!fromForm(form, "title")) {
        setToast("Escribe el objetivo.");
        return;
      }

      const date = fromForm(form, "event_date");
      const previous = editor.item as CalendarEvent | undefined;
      const meta = readNotes(previous?.notes ?? null);
      const frequency = fromForm(form, "frequency") as Frequency;
      const completed =
        frequency === "once" &&
        (form.elements.namedItem("completed") as HTMLInputElement)?.checked ===
          true;
      const rule: GoalRule = {
        frequency,
        weekday:
          frequency === "weekly"
            ? Number(fromForm(form, "weekday"))
            : parseDay(date).getDay(),
        completedOn: completed
          ? previous?.completed
            ? (meta.goal?.completedOn ?? previous.event_date)
            : today()
          : undefined,
        completions: { ...meta.goal?.completions },
      };
      if (
        frequency !== "once" &&
        previous?.completed &&
        (meta.goal?.frequency ?? "once") === "once"
      ) {
        rule.completions[previous.event_date] = {
          date: meta.goal?.completedOn ?? previous.event_date,
          title: previous.title,
        };
      }
      const saved = await save(
        "calendar_events",
        {
          client_id: optional(clientId),
          kind: fromForm(form, "kind"),
          title: fromForm(form, "title"),
          event_date: fromForm(form, "event_date"),
          remind_days: Number(fromForm(form, "remind_days")),
          notes: encodeNotes(optional(fromForm(form, "notes")), {
            goal: rule,
            eventTime: optional(fromForm(form, "event_time")) ?? undefined,
          }),
          completed,
        },
        id,
      );
      if (
        saved &&
        view === "calendar" &&
        (!id || date !== (editor.item as CalendarEvent).event_date)
      )
        selectDate(completed || date < today() ? today() : date);
    }
  }
  async function toggleEvent(event: AgendaEvent) {
    const source = data.events.find((item) => item.id === event.id);
    if (source)
      await save(
        "calendar_events",
        goalUpdate(source, event, today()),
        event.id,
      );
  }

  async function deleteEditorItem() {
    if (
      !editor ||
      editor.kind === "paid" ||
      editor.kind === "collectReceivable" ||
      !editor.item?.id
    )
      return;
    if (editor.kind === "receivable") {
      if (
        window.confirm("¿Quitar este pendiente a cobrar?") &&
        (await changePending(
          editor.item as Transaction,
          readReceivable(editor.item as Transaction)?.payments?.length
            ? { amount: 0 }
            : null,
        ))
      )
        setToast("Pendiente eliminado");
      return;
    }
    const tables = {
      client: "clients",
      renewal: "renewals",
      credential: "credentials",
      transaction: "transactions",
      event: "calendar_events",
      annualBilling: "client_annual_billing",
      clientReceipt: "transactions",
    } as const;
    if (
      await remove(
        tables[editor.kind],
        editor.item.id,
        editor.kind === "event" &&
          (readNotes((editor.item as CalendarEvent).notes).months ||
            (readNotes((editor.item as CalendarEvent).notes).goal?.frequency ??
              "once") !== "once")
          ? "toda la serie y su historial"
          : editor.kind === "credential"
            ? "este acceso"
            : "este registro",
      )
    )
      setEditor(null);
  }

  function openView(next: View) {
    if (next === "others") setOtherView("menu");
    setClientView("menu");
    setProspectToOpen(null);
    setIndustryFilter("");
    setQuery("");
    setOnlyActive(false);
    setShowAlerts(false);

    setRevealed({});
    if (next === "calendar") selectDate(today());
    if (next === "finances") setPeriod(null);
    window.scrollTo(0, 0);
    setView(next);
    setMobileOpen(false);
    setProfileOpen(false);
    setSelectedClientId(null);
  }
  function shiftMonth(direction: number) {
    const d = new Date(year, month + direction, 1);
    selectDate(
      d.getMonth() === new Date().getMonth() &&
        d.getFullYear() === new Date().getFullYear()
        ? today()
        : d.getFullYear() +
            "-" +
            String(d.getMonth() + 1).padStart(2, "0") +
            "-01",
    );
  }

  if (!configured && !import.meta.env.DEV)
    return (
      <div className="loading-screen">
        <BrandMark />
        <p>La aplicación aún no está configurada.</p>
      </div>
    );
  if (!authReady)
    return (
      <div className="loading-screen">
        <BrandMark />
        <p>Cargando tu espacio…</p>
      </div>
    );
  if (configured && session && settingPassword)
    return (
      <div className="login-shell">
        <div className="auth-window">
          <LoginVisual />
          <div className="login-card">
            <BrandMark />
            <span className="eyebrow">CONFIGURAR ACCESO</span>
            <h2>Elige tu contraseña</h2>
            <p>Usa al menos 8 caracteres y guárdala en un lugar seguro.</p>
            <form onSubmit={setAccountPassword}>
              <label>
                Nueva contraseña
                <input
                  name="password"
                  type="password"
                  minLength={8}
                  required
                  autoComplete="new-password"
                />
              </label>
              <label>
                Repetir contraseña
                <input
                  name="confirmation"
                  type="password"
                  minLength={8}
                  required
                  autoComplete="new-password"
                />
              </label>
              <button className="button primary full" disabled={busy}>
                {busy ? "Guardando…" : "Guardar contraseña"}{" "}
                <ArrowRight size={17} />
              </button>
            </form>
          </div>
        </div>
        {toast && <div className="toast">{toast}</div>}
      </div>
    );
  if (configured && !session)
    return (
      <div className="login-shell">
        <div className="auth-window">
          <LoginVisual />
          <div className="login-card">
            <BrandMark />
            <span className="eyebrow">ACCESO PERSONAL</span>
            <h2>Bienvenida de nuevo.</h2>
            <p>Ingresa a tu espacio de trabajo.</p>
            <form id="login-form" onSubmit={signIn} autoComplete="off">
              <label>
                Usuario o correo
                <input
                  name="identity"
                  type="text"
                  required
                  autoComplete="username"
                  placeholder="Tu usuario o correo electrónico"
                  spellCheck={false}
                />
              </label>
              <label>
                Contraseña
                <span className="login-password-field">
                  <input
                    name="password"
                    type={showLoginPassword ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    placeholder="Ingresa tu contraseña"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPassword((shown) => !shown)}
                    aria-label={
                      showLoginPassword
                        ? "Ocultar contraseña"
                        : "Mostrar contraseña"
                    }
                    title={
                      showLoginPassword
                        ? "Ocultar contraseña"
                        : "Mostrar contraseña"
                    }
                  >
                    {showLoginPassword ? (
                      <EyeOff size={19} />
                    ) : (
                      <Eye size={19} />
                    )}
                  </button>
                </span>
              </label>
              <button className="button primary full" disabled={busy}>
                {busy ? "Ingresando…" : "Ingresar"} <ArrowRight size={18} />
              </button>
            </form>
            <button
              className="login-recovery-button"
              type="button"
              onClick={sendPasswordLink}
              disabled={busy}
            >
              Configurar o recuperar contraseña
            </button>
            {recoverySent && (
              <p className="login-recovery-note" role="status">
                Revisa tu correo. Abre el enlace más reciente para definir una
                contraseña nueva.
              </p>
            )}
            <span className="login-foot">
              <ShieldCheck size={16} /> Acceso privado para tu cuenta.
            </span>
          </div>
        </div>
        {toast && <div className="toast">{toast}</div>}
      </div>
    );

  return (
    <div className="app-shell">
      {mobileSettings && (
        <MobileReminders close={() => setMobileSettings(false)} />
      )}
      {mobileOpen && (
        <button
          className="mobile-scrim"
          onClick={() => setMobileOpen(false)}
          aria-label="Cerrar menú"
        />
      )}
      <aside className={`sidebar ${mobileOpen ? "open" : ""}`}>
        <div className="sidebar-top">
          <div className="brand">
            <BrandMark />
            <div>
              <strong>Gestión</strong>
              <span>de clientes</span>
            </div>
          </div>
          <button
            className="icon-button mobile-close"
            onClick={() => setMobileOpen(false)}
            aria-label="Cerrar menú"
          >
            <X size={20} />
          </button>
        </div>
        <span className="nav-caption">ESPACIO DE TRABAJO</span>
        <nav>
          {nav.map((item) => (
            <button
              key={item.id}
              className={`nav-item ${view === item.id ? "active" : ""}`}
              onClick={() => openView(item.id)}
            >
              <item.icon size={19} strokeWidth={1.8} />
              {item.label}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="profile-area">
            <div className="sidebar-profile">
              <button
                className="avatar"
                title="Cambiar foto de perfil"
                aria-label="Opciones de foto de perfil"
                onClick={() => setProfileOpen((open) => !open)}
              >
                {avatar ? (
                  <img src={avatar} alt="Foto de perfil" />
                ) : (
                  <ImagePlus size={17} />
                )}
              </button>
              <div>
                <strong>Mi espacio</strong>
                <span>{session?.user.email ?? "Vista previa"}</span>
              </div>
            </div>
            {profileOpen && (
              <div className="profile-menu">
                <button onClick={() => avatarInput.current?.click()}>
                  <ImagePlus size={15} />{" "}
                  {avatar ? "Cambiar foto" : "Subir foto"}
                </button>
                {avatar && (
                  <button onClick={() => void saveAvatar(null)} disabled={busy}>
                    <Trash2 size={15} /> Eliminar foto
                  </button>
                )}
              </div>
            )}
            <input
              ref={avatarInput}
              className="visually-hidden"
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={(event) => void chooseAvatar(event)}
              aria-label="Seleccionar foto de perfil"
            />
            <button
              className="logout-button"
              onClick={() => {
                setMobileOpen(false);
                setMobileSettings(true);
              }}
              aria-label="Aplicación y recordatorios"
            >
              <Bell size={16} /> Aplicación y recordatorios
            </button>
            <button
              className="logout-button"
              onClick={() => void signOut()}
              disabled={busy || !session}
              title={
                session
                  ? "Cerrar sesión"
                  : "Disponible después de iniciar sesión"
              }
            >
              <LogOut size={16} /> Cerrar sesión
            </button>
          </div>
        </div>
      </aside>
      <main className="main-area">
        {!configured && (
          <div className="demo-banner">
            <CircleAlert size={16} />
            <span>
              Vista previa con datos ficticios. Configura Supabase para guardar
              información real.
            </span>
            <a
              href="https://supabase.com/dashboard"
              target="_blank"
              rel="noreferrer"
            >
              Configurar <ArrowUpRight size={14} />
            </a>
          </div>
        )}
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="icon-button menu-button"
              onClick={() => setMobileOpen(true)}
              aria-label="Abrir menú"
            >
              <Menu size={21} />
            </button>
            <div className="breadcrumb">
              Mi espacio <ChevronRight size={15} />{" "}
              <strong>{nav.find((n) => n.id === view)?.label}</strong>
              {view === "others" && otherView !== "menu" && (
                <>
                  <ChevronRight size={15} />
                  <strong>
                    {otherView === "branding" ? "Mi branding" : "Invitaciones"}
                  </strong>
                </>
              )}
            </div>
          </div>
          <div className="topbar-right">
            <span className="top-date">
              {prettyDate(today(), {
                weekday: "long",
                day: "numeric",
                month: "long",
              })}
            </span>
            <button
              className={`notification-button ${alerts.length ? "has-alerts" : ""}`}
              title="Ver avisos"
              onClick={() => {
                openView("calendar");
                setShowAlerts(true);
              }}
            >
              <Bell size={19} />
              {alerts.length > 0 && <i />}
            </button>
          </div>
        </header>
        <div className="page-content">
          {view === "qr-card" && (
            <iframe
              className="qr-card-preview"
              title="Tarjeta QR de Datnya Monzón"
              src="/tarjeta-qr/index.html#integrada"
            />
          )}
          {view === "overview" && (
            <div className="work-home">
              <div className="work-pair">
                <button
                  className="panel work-stat"
                  onClick={() => {
                    openView("clients");
                    setClientView("registered");
                    setOnlyActive(true);
                  }}
                >
                  <span>
                    <UsersRound size={19} />
                    Clientes activos
                    <ArrowUpRight size={17} />
                  </span>
                  <strong>{activeIds.size}</strong>
                </button>
                <div
                  className="panel work-stat income-card"
                  title="Ingresos de Finanzas y cobros anuales menos los costos de hosting y dominio. Cada moneda se muestra por separado."
                >
                  <span>
                    <Wallet size={19} />
                    Ingresos netos · {prettyDate(day, { month: "long" })}
                  </span>
                  <strong>
                    {money(net.PEN)}
                    {net.USD !== 0 && <small> + {money(net.USD, "USD")}</small>}
                  </strong>
                  {!!net.pending && (
                    <small>
                      {net.pending} cobro(s) pendientes de conciliar. Revisa las
                      fechas y los costos anuales.
                    </small>
                  )}
                </div>
              </div>
              {dayList(day, currentEvents)}
              <button
                className="work-back"
                onClick={() => openView("calendar")}
              >
                <CalendarDays size={16} />
                Ver calendario completo
                <ArrowRight size={15} />
              </button>
            </div>
          )}
          {view === "others" &&
            (otherView === "menu" ? (
              <div className="work-pair">
                <button
                  type="button"
                  className="panel entry-card"
                  onClick={() => setOtherView("branding")}
                >
                  <ImagePlus />
                  <strong>Mi branding</strong>
                  <span>Documentos e identidad visual</span>
                  <ArrowRight />
                </button>
                <button
                  type="button"
                  className="panel entry-card"
                  onClick={() => setOtherView("invitations")}
                >
                  <CalendarDays />
                  <strong>Invitaciones</strong>
                  <span>Diseños y gestión de invitaciones</span>
                  <ArrowRight />
                </button>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  className="work-back"
                  onClick={() => setOtherView("menu")}
                >
                  <ChevronLeft size={16} /> Otros
                </button>
                {otherView === "branding" ? (
                  <BrandingLibrary />
                ) : (
                  <InvitationManager clients={data.clients} />
                )}
              </>
            ))}
          {view === "clients" &&
            (clientView === "menu" ? (
              <div className="work-pair">
                <button
                  className="panel entry-card"
                  onClick={() => setClientView("crm")}
                >
                  <BriefcaseBusiness />
                  <strong>Ingresar a CRM de prospectos</strong>
                  <span>Oportunidades y seguimientos</span>
                  <ArrowRight />
                </button>
                <button
                  className="panel entry-card"
                  onClick={() => setClientView("registered")}
                >
                  <UsersRound />
                  <strong>Ingresar a clientes registrados</strong>
                  <span>
                    {data.clients.length} clientes · {activeIds.size} activos
                  </span>
                  <ArrowRight />
                </button>
              </div>
            ) : (
              <>
                <button
                  className="work-back"
                  onClick={() => {
                    if (selectedClient) {
                      setSelectedClientId(null);
                      setRevealed({});
                    } else openView("clients");
                  }}
                >
                  <ChevronLeft size={16} />
                  {selectedClient ? "Clientes registrados" : "Clientes"}
                </button>
                {clientView === "crm" ? (
                  <Prospects
                    key={session?.user.id ?? "preview"}
                    owner={session?.user.id}
                    store={crm}
                    selectedId={prospectToOpen}
                    onOpened={() => setProspectToOpen(null)}
                  />
                ) : !selectedClient ? (
                  <>
                    <div className="page-head">
                      <h1>Clientes registrados</h1>
                      <button
                        className="button primary"
                        onClick={() => setEditor({ kind: "client" })}
                      >
                        <Plus size={17} /> Nuevo cliente
                      </button>
                    </div>
                    <section className="panel directory">
                      <div className="list-toolbar">
                        <label className="search-field">
                          <Search size={17} />
                          <input
                            type="search"
                            placeholder="Empresa, contacto, teléfono o RUC"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                          />
                        </label>
                        <select
                          aria-label="Filtrar por rubro"
                          value={industryFilter}
                          onChange={(e) => setIndustryFilter(e.target.value)}
                        >
                          <option value="">Todos los rubros</option>
                          {rubros.map((r) => (
                            <option key={r}>{r}</option>
                          ))}
                        </select>
                        <label className="active-filter">
                          <input
                            type="checkbox"
                            checked={onlyActive}
                            onChange={(e) => setOnlyActive(e.target.checked)}
                          />
                          Solo activos
                        </label>
                      </div>
                      <div className="client-list">
                        {filtered.map((client) => (
                          <button
                            className="client-row"
                            key={client.id}
                            onClick={() => {
                              setSelectedClientId(client.id);
                              window.scrollTo(0, 0);
                            }}
                          >
                            <div className="company-avatar">
                              {client.company_name.slice(0, 2).toUpperCase()}
                            </div>
                            <div className="client-row-main">
                              <strong>{client.company_name}</strong>
                              <span>
                                {[client.contact_name, client.phone]
                                  .filter(Boolean)
                                  .join(" · ") || client.industry}
                              </span>
                            </div>
                            <span className="row-sector">
                              {client.industry}
                            </span>
                            <span
                              className={
                                activeIds.has(client.id)
                                  ? "active-mark"
                                  : "past-mark"
                              }
                            >
                              {activeIds.has(client.id) ? "Activo" : "Inactivo"}
                            </span>
                            <ChevronRight size={16} />
                          </button>
                        ))}
                      </div>
                      {!filtered.length && (
                        <Empty
                          icon={UsersRound}
                          title="Sin clientes para mostrar"
                          text="Revisa los filtros o agrega un nuevo cliente."
                        />
                      )}
                    </section>
                  </>
                ) : (
                  <section
                    className="panel detail-panel client-sheet"
                    key={selectedClient.id}
                  >
                    <div className="detail-head">
                      <div className="company-avatar large">
                        {selectedClient.company_name.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <span className="eyebrow">FICHA DEL CLIENTE</span>
                        <h2>{selectedClient.company_name}</h2>
                        <span>
                          {[
                            selectedClient.legal_name,
                            activeIds.has(selectedClient.id)
                              ? "Activo"
                              : "Inactivo",
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </div>
                      <button
                        className="icon-button"
                        title="Editar cliente"
                        onClick={() =>
                          setEditor({ kind: "client", item: selectedClient })
                        }
                      >
                        <Pencil size={18} />
                      </button>
                    </div>
                    <div className="due-strip">
                      {(["hosting", "domain"] as const).map((kind) => {
                        const items = renewalsSorted.filter(
                          (r) =>
                            r.client_id === selectedClient.id &&
                            r.kind === kind,
                        );
                        return items.length ? (
                          items.map((r) => (
                            <strong key={r.id}>
                              {items.length > 1 ? r.label : kindLabel[kind]} ·{" "}
                              {r.due_date < day ? "Venció el" : "Vence el"}{" "}
                              {prettyDate(r.due_date)}
                            </strong>
                          ))
                        ) : (
                          <span key={kind}>{kindLabel[kind]} sin fecha</span>
                        );
                      })}
                    </div>
                    <div className="detail-info">
                      <Info
                        label="Contacto"
                        value={selectedClient.contact_name}
                        onCopy={copyText}
                      />
                      <Info
                        label="Teléfono"
                        value={selectedClient.phone}
                        onCopy={copyText}
                        link={
                          selectedClient.phone
                            ? `tel:${selectedClient.phone}`
                            : undefined
                        }
                      />
                      <Info
                        label="Correo"
                        value={selectedClient.email}
                        onCopy={copyText}
                        link={
                          selectedClient.email
                            ? `mailto:${selectedClient.email}`
                            : undefined
                        }
                      />
                      <Info
                        label="RUC"
                        value={selectedClient.tax_id}
                        onCopy={copyText}
                      />
                      <Info
                        label="Rubro"
                        value={selectedClient.industry}
                        onCopy={copyText}
                      />
                      <Info
                        label="Página web"
                        value={selectedClient.website}
                        onCopy={copyText}
                        link={
                          selectedClient.website
                            ? hrefFor(selectedClient.website)
                            : undefined
                        }
                      />
                    </div>
                    {readNotes(selectedClient.notes).notes && (
                      <p className="detail-note">
                        {readNotes(selectedClient.notes).notes}
                      </p>
                    )}
                    <details>
                      <summary>Servicios y vencimientos</summary>
                      <div className="detail-section-head">
                        <button
                          className="small-add"
                          onClick={() =>
                            setEditor({
                              kind: "renewal",
                              clientId: selectedClient.id,
                            })
                          }
                        >
                          <Plus size={15} /> Agregar
                        </button>
                      </div>

                      {data.renewals.filter(
                        (r) => r.client_id === selectedClient.id,
                      ).length ? (
                        data.renewals
                          .filter((r) => r.client_id === selectedClient.id)
                          .sort((a, b) => a.due_date.localeCompare(b.due_date))
                          .map((renewal) => {
                            const history = data.renewalPayments.filter(
                              (payment) => payment.renewal_id === renewal.id,
                            );
                            const costs = serviceCosts(
                              renewal,
                              history,
                              data.annualBilling.filter(
                                (b) => b.client_id === renewal.client_id,
                              ),
                              selectedRenewals,
                            );
                            const { notes: serviceNote, setup } = readService(
                              renewal.notes,
                            );
                            const receipt = setup.receipt;
                            return (
                              <div className="service-card" key={renewal.id}>
                                <div className="detail-item">
                                  <div className="service-icon">
                                    <Globe2 size={17} />
                                  </div>
                                  <div>
                                    <strong>{renewal.label}</strong>
                                    <span>{kindLabel[renewal.kind]}</span>
                                  </div>
                                  <button
                                    className="icon-button"
                                    title="Editar servicio"
                                    onClick={() =>
                                      setEditor({
                                        kind: "renewal",
                                        item: renewal,
                                      })
                                    }
                                  >
                                    <Pencil size={16} />
                                  </button>
                                </div>
                                <div className="service-dates">
                                  <span>
                                    Primera compra:{" "}
                                    <strong>
                                      {renewal.first_purchased_on
                                        ? prettyDate(renewal.first_purchased_on)
                                        : "Sin registrar"}
                                    </strong>
                                  </span>
                                  <span>
                                    Próximo vencimiento:{" "}
                                    <strong>
                                      {prettyDate(renewal.due_date)}
                                    </strong>
                                  </span>
                                </div>
                                <div className="price-pair">
                                  <div>
                                    <span>
                                      {!renewal.first_purchased_on
                                        ? "Primer registro"
                                        : renewal.billing_months === 12
                                          ? "Primer año"
                                          : "Primer periodo"}{" "}
                                      ·{" "}
                                      {costs.initialPaid
                                        ? "pagado"
                                        : "estimado"}
                                    </span>
                                    <strong>
                                      {costs.initial
                                        ? money(
                                            costs.initial.amount,
                                            costs.initial.currency,
                                          )
                                        : "Sin registrar"}
                                    </strong>
                                  </div>
                                  <div>
                                    <span>
                                      {renewal.billing_months === 12
                                        ? "Desde el segundo año"
                                        : "Próximo periodo"}{" "}
                                      · estimado
                                    </span>
                                    <strong>
                                      {costs.renewal
                                        ? money(
                                            costs.renewal.amount,
                                            costs.renewal.currency,
                                          )
                                        : "Sin registrar"}
                                    </strong>
                                  </div>
                                  <button
                                    className="button subtle small service-paid-button"
                                    onClick={() => markPaid(renewal)}
                                  >
                                    <Check size={14} /> Registrar renovación
                                  </button>
                                </div>
                                {receipt && (
                                  <p className="receipt-line">
                                    <Check size={15} /> Cobro anterior ·{" "}
                                    {prettyDate(receipt.date)}{" "}
                                    {receipt.amount != null &&
                                      " · " +
                                        money(receipt.amount, receipt.currency)}
                                  </p>
                                )}
                                {serviceNote && (
                                  <p className="service-note">
                                    <strong>Observaciones:</strong>{" "}
                                    {serviceNote}
                                  </p>
                                )}
                              </div>
                            );
                          })
                      ) : (
                        <p className="muted-small">
                          Aún no hay servicios registrados.
                        </p>
                      )}
                    </details>
                    <details>
                      <summary>Historial de cobros</summary>
                      <ReceiptHistory
                        renewals={selectedRenewals}
                        receipts={clientReceipts(
                          data.transactions,
                          selectedClient.id,
                        )}
                        billing={data.annualBilling.filter(
                          (item) => item.client_id === selectedClient.id,
                        )}
                        onAdd={() =>
                          setEditor({
                            kind: "clientReceipt",
                            clientId: selectedClient.id,
                          })
                        }
                        onEdit={(item) =>
                          setEditor({
                            kind: receiptDetails(item.description)
                              ? "clientReceipt"
                              : "transaction",
                            item,
                          })
                        }
                        onLegacy={(item) =>
                          setEditor({
                            kind: "annualBilling",
                            item,
                            clientId: selectedClient.id,
                            billingYear: item.billing_year,
                          })
                        }
                        onService={(item) =>
                          setEditor({ kind: "renewal", item, historical: true })
                        }
                        onDelete={(year, items, legacy) =>
                          void deleteReceiptYear(year, items, legacy)
                        }
                      />
                    </details>

                    <details
                      onToggle={(e) => {
                        if (!e.currentTarget.open) {
                          setRevealed({});
                        }
                      }}
                    >
                      <summary>Accesos</summary>
                      {configured && !passphrase && (
                        <form className="trust-form" onSubmit={unlockVault}>
                          <strong>
                            {vaultVerifier
                              ? "Acceso rápido en este navegador"
                              : "Configura tu clave maestra"}
                          </strong>
                          <p>
                            {vaultVerifier
                              ? "Ingresa tu clave maestra una vez para ver y copiar las contraseñas guardadas."
                              : "Elige una clave de al menos 12 caracteres y guárdala para configurar otros dispositivos."}
                          </p>
                          <Field
                            name="passphrase"
                            label="Clave maestra"
                            type="password"
                            autoComplete={
                              vaultVerifier
                                ? "current-password"
                                : "new-password"
                            }
                            minLength={12}
                            required
                          />
                          {!vaultVerifier && (
                            <Field
                              name="confirm"
                              label="Repetir clave"
                              type="password"
                              autoComplete="new-password"
                              required
                            />
                          )}
                          <label className="checkbox-field">
                            <input
                              type="checkbox"
                              name="remember"
                              defaultChecked
                            />
                            Recordar en este navegador. Úsalo solo en tu
                            dispositivo personal.
                          </label>
                          <button
                            className="button primary small"
                            disabled={busy}
                          >
                            {vaultVerifier
                              ? "Activar acceso rápido"
                              : "Guardar clave"}
                          </button>
                        </form>
                      )}
                      <div className="detail-section-head">
                        {remembered && (
                          <button className="small-add" onClick={removeTrust}>
                            Olvidar este navegador
                          </button>
                        )}
                        <button
                          className="small-add"
                          onClick={() =>
                            setEditor({
                              kind: "credential",
                              clientId: selectedClient.id,
                            })
                          }
                        >
                          <Plus size={15} /> Agregar
                        </button>
                      </div>
                      {data.credentials.filter(
                        (c) => c.client_id === selectedClient.id,
                      ).length ? (
                        data.credentials
                          .filter((c) => c.client_id === selectedClient.id)
                          .sort(
                            (first, second) =>
                              credentialPriority(first.service) -
                              credentialPriority(second.service),
                          )
                          .map((credential) => (
                            <div
                              className="credential-item"
                              key={credential.id}
                            >
                              <div className="credential-title">
                                <LockKeyhole size={17} />
                                <strong>{credential.service}</strong>
                                <button
                                  className="small-add copy-all"
                                  disabled={
                                    !!(
                                      configured &&
                                      credential.encrypted_password &&
                                      !passphrase
                                    )
                                  }
                                  onClick={() =>
                                    void copyCredential(credential, true)
                                  }
                                >
                                  <Copy size={15} />
                                  Copiar todo
                                </button>
                                <button
                                  className="icon-button"
                                  title="Editar acceso"
                                  onClick={() =>
                                    setEditor({
                                      kind: "credential",
                                      item: credential,
                                    })
                                  }
                                >
                                  <Pencil size={15} />
                                </button>
                              </div>
                              {credential.login_email && (
                                <div className="credential-field">
                                  <span>
                                    Correo:{" "}
                                    <strong>{credential.login_email}</strong>
                                  </span>
                                  <button
                                    className="icon-button copy-button"
                                    title="Copiar correo"
                                    aria-label="Copiar correo"
                                    onClick={() =>
                                      void copyText(
                                        credential.login_email!,
                                        "Correo",
                                      )
                                    }
                                  >
                                    <Copy size={15} />
                                  </button>
                                </div>
                              )}
                              {credential.username && (
                                <div className="credential-field">
                                  <span>
                                    Usuario:{" "}
                                    <strong>{credential.username}</strong>
                                  </span>
                                  <button
                                    className="icon-button copy-button"
                                    title="Copiar usuario"
                                    aria-label="Copiar usuario"
                                    onClick={() =>
                                      void copyText(
                                        credential.username!,
                                        "Usuario",
                                      )
                                    }
                                  >
                                    <Copy size={15} />
                                  </button>
                                </div>
                              )}
                              {(!configured ||
                                credential.encrypted_password) && (
                                <div className="secret-row">
                                  <span>
                                    Contraseña:{" "}
                                    {revealed[credential.id] ? (
                                      <code>{revealed[credential.id]}</code>
                                    ) : (
                                      "••••••••"
                                    )}
                                  </span>
                                  <button
                                    className="icon-button"
                                    title={
                                      revealed[credential.id]
                                        ? "Ocultar"
                                        : "Mostrar"
                                    }
                                    disabled={configured && !passphrase}
                                    aria-label={
                                      revealed[credential.id]
                                        ? "Ocultar contraseña"
                                        : "Mostrar contraseña"
                                    }
                                    onClick={() => void reveal(credential)}
                                  >
                                    {revealed[credential.id] ? (
                                      <EyeOff size={16} />
                                    ) : (
                                      <Eye size={16} />
                                    )}
                                  </button>
                                  <button
                                    className="icon-button copy-button"
                                    title="Copiar contraseña"
                                    aria-label="Copiar contraseña"
                                    disabled={configured && !passphrase}
                                    onClick={() =>
                                      void copyCredential(credential)
                                    }
                                  >
                                    <Copy size={16} />
                                  </button>
                                </div>
                              )}
                              {credential.login_url && (
                                <div className="credential-field credential-link">
                                  <a
                                    href={hrefFor(credential.login_url)}
                                    target="_blank"
                                    rel="noreferrer"
                                  >
                                    {credential.login_url}{" "}
                                    <ExternalLink size={14} />
                                  </a>
                                  <button
                                    className="icon-button copy-button"
                                    title="Copiar enlace"
                                    aria-label="Copiar enlace"
                                    onClick={() =>
                                      void copyText(
                                        credential.login_url!,
                                        "Enlace",
                                      )
                                    }
                                  >
                                    <Copy size={15} />
                                  </button>
                                </div>
                              )}
                            </div>
                          ))
                      ) : (
                        <p className="muted-small">
                          Aún no hay accesos guardados.
                        </p>
                      )}
                    </details>
                    <button
                      className="delete-link"
                      onClick={() =>
                        void remove(
                          "clients",
                          selectedClient.id,
                          `el cliente ${selectedClient.company_name} y todos sus datos`,
                        )
                      }
                    >
                      <Trash2 size={15} /> Eliminar cliente
                    </button>
                  </section>
                )}
              </>
            ))}
          {view === "finances" && (
            <>
              <div className="page-head">
                <div>
                  <span className="eyebrow">CONTROL FINANCIERO</span>
                  <h1>
                    Finanzas<span className="period">.</span>
                  </h1>
                </div>
                <button
                  className="button primary new-movement"
                  onClick={() => setEditor({ kind: "transaction" })}
                >
                  <Plus size={17} /> Nuevo movimiento
                </button>
              </div>
              <div className="period-controls">
                <select
                  aria-label="Mes o año completo"
                  value={financeMonth}
                  onChange={(e) =>
                    setPeriod(
                      String(financeYear) +
                        (e.target.value ? "-" + e.target.value : ""),
                    )
                  }
                >
                  <option value="">Todo el año</option>
                  {Array.from({ length: 12 }, (_, i) => (
                    <option key={i} value={String(i + 1).padStart(2, "0")}>
                      {monthLabel(i, financeYear).split(" ")[0]}
                    </option>
                  ))}
                </select>
                <div className="year-controls">
                  <button
                    className="icon-button"
                    aria-label="Año anterior"
                    onClick={() =>
                      setPeriod(
                        String(financeYear - 1) + selectedPeriod.slice(4),
                      )
                    }
                  >
                    <ChevronLeft size={17} />
                  </button>
                  <span>{financeYear}</span>
                  <button
                    className="icon-button"
                    aria-label="Año siguiente"
                    onClick={() =>
                      setPeriod(
                        String(financeYear + 1) + selectedPeriod.slice(4),
                      )
                    }
                  >
                    <ChevronRight size={17} />
                  </button>
                </div>
                <button className="small-add" onClick={() => setPeriod(null)}>
                  Este mes
                </button>
              </div>
              <div className="finance-stats">
                {(["PEN", "USD"] as Currency[])
                  .filter(
                    (currency) =>
                      (currency === "PEN" && !annualRecords.length) ||
                      annualRecords.some((t) => t.currency === currency),
                  )
                  .map((currency) => {
                    const { income, expense, balance } = periodTotals(
                      records,
                      currency,
                    );
                    return (
                      <div className="finance-currency" key={currency}>
                        <span className="currency-title">
                          {currency === "PEN"
                            ? "Soles peruanos"
                            : "Dólares estadounidenses"}{" "}
                          · {periodName}
                        </span>
                        <div className="finance-mini-grid">
                          <div>
                            <span>
                              <ArrowDownLeft size={16} /> Ingresos
                            </span>
                            <strong>{money(income, currency)}</strong>
                          </div>
                          <div>
                            <span>
                              <ArrowUpRight size={16} /> Gastos
                            </span>
                            <strong>{money(expense, currency)}</strong>
                          </div>
                          <div>
                            <span>
                              <Wallet size={16} />{" "}
                              {income >= expense ? "Ahorro" : "Déficit"}
                            </span>
                            <strong
                              className={income - expense < 0 ? "negative" : ""}
                            >
                              {money(balance, currency)}
                            </strong>
                          </div>
                        </div>
                        <FinanceChart
                          records={annualRecords}
                          day={day}
                          year={financeYear}
                          selected={financeMonth}
                          currency={currency}
                          choose={setPeriod}
                        />
                      </div>
                    );
                  })}
              </div>
              <Receivables
                pending={pendingReceivables}
                day={day}
                busy={busy}
                onAdd={() => setEditor({ kind: "receivable" })}
                onEdit={(item) => setEditor({ kind: "receivable", item })}
                onCollect={(item) =>
                  setEditor({ kind: "collectReceivable", item })
                }
              />
              {!!schedules.length && (
                <details className="panel scheduled">
                  <summary>Pagos recurrentes ({schedules.length})</summary>
                  {schedules.map((e) => {
                    const rule = readNotes(e.notes).rule;
                    return (
                      <button key={e.id} onClick={() => editSchedule(e)}>
                        <span>
                          {e.title}
                          <small>
                            {rule?.frequency === "yearly" ? "Anual" : "Mensual"}{" "}
                            · Desde el {prettyDate(e.event_date)}
                            {rule?.end
                              ? " hasta el " + prettyDate(rule.end)
                              : ""}
                          </small>
                        </span>
                        {rule
                          ? money(rule.amount, rule.currency)
                          : "Configurar importe"}
                        <Pencil size={14} />
                      </button>
                    );
                  })}
                </details>
              )}
              <section className="panel movements-panel">
                <div className="payment-heading">
                  <div>
                    <span className="eyebrow">DETALLE DEL PERIODO</span>
                    <h2>Movimientos</h2>
                  </div>
                  <span className="period-name">{periodName}</span>
                </div>
                {movements.length ? (
                  <div className="transaction-list">
                    {movements.map((transaction) => (
                      <div className="transaction-row" key={transaction.id}>
                        <div className={`transaction-icon ${transaction.kind}`}>
                          {transaction.kind === "income" ? (
                            <ArrowDownLeft size={19} />
                          ) : (
                            <ArrowUpRight size={19} />
                          )}
                        </div>
                        <div className="transaction-main">
                          <strong>
                            {movementTitle(transaction.description)}
                          </strong>
                          <span>
                            {transaction.occurred_on > day && "Programado · "}
                            {transaction.category} ·{" "}
                            {getClient(data, transaction.client_id)
                              ?.company_name ?? "General"}{" "}
                            · {prettyDate(transaction.occurred_on)}
                          </span>
                        </div>
                        <strong
                          className={`transaction-amount ${transaction.kind}`}
                        >
                          {transaction.kind === "income" ? "+" : "−"}
                          {money(
                            Number(transaction.amount),
                            transaction.currency,
                          )}
                        </strong>
                        {transaction.receivablePayment ? (
                          <small className="muted-small">
                            Abono registrado
                          </small>
                        ) : transaction.schedule ? (
                          <button
                            className="small-add"
                            title="Ver pago en el calendario"
                            onClick={() => {
                              openView("calendar");
                              selectDate(transaction.occurred_on);
                            }}
                          >
                            Ver pago
                          </button>
                        ) : (
                          <>
                            <button
                              className="icon-button"
                              title="Editar"
                              onClick={() =>
                                setEditor({
                                  kind: receiptDetails(transaction.description)
                                    ? "clientReceipt"
                                    : "transaction",
                                  item: transaction,
                                })
                              }
                            >
                              <Pencil size={16} />
                            </button>
                            <button
                              className="icon-button"
                              title="Eliminar"
                              onClick={() =>
                                void remove(
                                  "transactions",
                                  transaction.id,
                                  movementTitle(transaction.description),
                                )
                              }
                            >
                              <Trash2 size={16} />
                            </button>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <Empty
                    icon={Wallet}
                    title="Sin movimientos en este periodo"
                    text="Registra ingresos por proyectos o gastos de herramientas y servicios."
                    action={
                      <button
                        className="button primary"
                        onClick={() => setEditor({ kind: "transaction" })}
                      >
                        <Plus size={16} /> Registrar movimiento
                      </button>
                    }
                  />
                )}
              </section>
            </>
          )}
          {view === "calendar" && (
            <>
              {showAlerts && (
                <section className="panel reminder-list">
                  <div className="day-heading">
                    <h2>Avisos</h2>
                    <button
                      className="icon-button"
                      aria-label="Cerrar avisos"
                      onClick={() => setShowAlerts(false)}
                    >
                      <X size={16} />
                    </button>
                  </div>
                  {!alerts.length && <p>Sin avisos pendientes</p>}
                  {alerts.map((a) => (
                    <button
                      key={a.id + a.date}
                      onClick={() => {
                        selectDate(a.date);
                        setShowAlerts(false);
                      }}
                    >
                      {a.title} · {prettyDate(a.date)}
                    </button>
                  ))}
                </section>
              )}
              <div className="calendar-layout planner">
                <section className="panel calendar-panel">
                  <div className="calendar-toolbar">
                    <div className="calendar-switch">
                      <button
                        className={calendarMode === "month" ? "active" : ""}
                        onClick={() => {
                          if (calendarMode === "year")
                            selectDate(
                              year +
                                "-" +
                                String(month + 1).padStart(2, "0") +
                                "-01",
                            );
                        }}
                      >
                        Mes
                      </button>
                      <button
                        className={calendarMode === "year" ? "active" : ""}
                        onClick={() => setCalendarMode("year")}
                      >
                        Año
                      </button>
                    </div>
                    <div className="calendar-title">
                      <button
                        className="icon-button"
                        onClick={() =>
                          calendarMode === "month"
                            ? shiftMonth(-1)
                            : setYear(year - 1)
                        }
                        aria-label="Anterior"
                      >
                        <ChevronLeft size={19} />
                      </button>
                      <strong>
                        {calendarMode === "month"
                          ? monthLabel(month, year)
                          : year}
                      </strong>
                      <button
                        className="icon-button"
                        onClick={() =>
                          calendarMode === "month"
                            ? shiftMonth(1)
                            : setYear(year + 1)
                        }
                        aria-label="Siguiente"
                      >
                        <ChevronRight size={19} />
                      </button>
                    </div>
                    <button
                      className="button text-button"
                      onClick={() => {
                        selectDate(today());
                      }}
                    >
                      Hoy
                    </button>
                  </div>
                  {calendarMode === "month" ? (
                    <MonthCalendar
                      year={year}
                      month={month}
                      data={{ ...data, events: visibleEvents }}
                      receivables={pendingReceivables}
                      followUps={prospectFollowUps}
                      selected={agenda}
                      onDay={(date) => {
                        setAgenda(date);
                        if (window.innerWidth < 1100)
                          requestAnimationFrame(() =>
                            document
                              .querySelector(".planner .day-list")
                              ?.scrollIntoView({ block: "nearest" }),
                          );
                      }}
                    />
                  ) : (
                    <div className="year-grid">
                      {Array.from({ length: 12 }, (_, index) => {
                        const count =
                          agendaEvents(data.events, year, index, day).length +
                          prospectFollowUps.filter((f) =>
                            f.date.startsWith(
                              year + "-" + String(index + 1).padStart(2, "0"),
                            ),
                          ).length +
                          pendingReceivables.filter(({ item }) =>
                            item.occurred_on.startsWith(
                              year + "-" + String(index + 1).padStart(2, "0"),
                            ),
                          ).length +
                          data.renewals.filter(
                            (r) =>
                              parseDay(r.due_date).getFullYear() === year &&
                              parseDay(r.due_date).getMonth() === index,
                          ).length;
                        return (
                          <button
                            className="year-month"
                            key={index}
                            onClick={() => {
                              selectDate(
                                year +
                                  "-" +
                                  String(index + 1).padStart(2, "0") +
                                  "-01",
                              );
                              setCalendarMode("month");
                            }}
                          >
                            <span>{monthLabel(index, year).split(" ")[0]}</span>
                            <strong>{count.toString().padStart(2, "0")}</strong>
                            <small>
                              {count === 1
                                ? "fecha importante"
                                : "fechas importantes"}
                            </small>
                            <ArrowUpRight size={16} />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>
                {calendarMode === "month" && dayList(agenda, visibleEvents)}
              </div>
            </>
          )}
        </div>
      </main>

      {editor && (
        <div
          className="modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setEditor(null);
          }}
        >
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-label="Formulario"
          >
            <div className="modal-header">
              <div>
                <span className="eyebrow">
                  {editor.item?.id &&
                  editor.kind !== "paid" &&
                  editor.kind !== "collectReceivable"
                    ? "EDITAR REGISTRO"
                    : "NUEVO REGISTRO"}
                </span>
                <h2>
                  {
                    {
                      client: "Cliente",
                      renewal: "Vencimiento",
                      credential: "Acceso",
                      transaction: editor.schedule
                        ? "Pago recurrente"
                        : "Movimiento",
                      event: "Objetivo",
                      paid: "Renovación al proveedor",

                      annualBilling: "Editar cobro de servicio",
                      clientReceipt: "Cobro de cliente",
                      receivable: "Pendiente a cobrar",
                      collectReceivable: "Confirmar pago recibido",
                    }[editor.kind]
                  }
                </h2>
              </div>
              <button
                className="icon-button"
                onClick={() => setEditor(null)}
                aria-label="Cerrar"
              >
                <X size={20} />
              </button>
            </div>

            <form
              key={editor.kind}
              onSubmit={submitEditor}
              className="modal-form"
            >
              {editor.kind === "client" && (
                <ClientFields item={editor.item as Client | undefined} />
              )}
              {editor.kind === "renewal" && (
                <RenewalFields
                  item={editor.item as Renewal | undefined}
                  clients={data.clients}
                  clientId={editor.clientId}
                  historical={editor.historical}
                />
              )}
              {editor.kind === "paid" && (
                <>
                  <button
                    type="button"
                    className="previous-payment"
                    onClick={() =>
                      setEditor({
                        kind: "renewal",
                        item: editor.item,
                        historical: true,
                      })
                    }
                  >
                    ¿El cliente ya pagó? Registrar cobro anterior
                  </button>
                  <PaymentFields renewal={editor.item as Renewal} />
                </>
              )}

              {editor.kind === "clientReceipt" &&
                (() => {
                  const item = editor.item as Transaction | undefined;
                  const client = editor.clientId ?? item?.client_id;
                  const renewals = data.renewals.filter(
                    (r) => r.client_id === client,
                  );
                  return (
                    <ClientReceiptForm
                      item={item}
                      renewals={renewals}
                      payments={data.renewalPayments.filter((p) =>
                        renewals.some((r) => r.id === p.renewal_id),
                      )}
                      billing={data.annualBilling.filter(
                        (b) => b.client_id === client,
                      )}
                    />
                  );
                })()}
              {editor.kind === "annualBilling" && (
                <AnnualBillingFields
                  item={editor.item as AnnualBilling | undefined}
                  year={editor.billingYear ?? new Date().getFullYear()}
                  renewals={data.renewals.filter(
                    (renewal) =>
                      renewal.client_id ===
                      (editor.clientId ??
                        (editor.item as AnnualBilling | undefined)?.client_id),
                  )}
                  payments={data.renewalPayments}
                />
              )}
              {editor.kind === "receivable" && (
                <ReceivableFields
                  item={editor.item as Transaction | undefined}
                  clients={data.clients}
                />
              )}
              {editor.kind === "collectReceivable" && (
                <CollectionFields item={editor.item as Transaction} />
              )}
              {editor.kind === "credential" && (
                <CredentialFields
                  item={editor.item as Credential | undefined}
                  clients={data.clients}
                  clientId={editor.clientId}
                  vaultOpen={Boolean(passphrase)}
                />
              )}
              {editor.kind === "transaction" && (
                <TransactionFields
                  item={editor.item as Transaction | undefined}
                  schedule={editor.schedule}
                  clients={data.clients}
                />
              )}
              {editor.kind === "event" && (
                <EventFields
                  item={editor.item as CalendarEvent | undefined}
                  clients={data.clients}
                />
              )}
              <div className="modal-actions">
                {editor.item?.id && editor.kind !== "paid" && (
                  <button
                    type="button"
                    className="delete-link modal-delete"
                    onClick={() => void deleteEditorItem()}
                  >
                    <Trash2 size={15} /> Eliminar
                  </button>
                )}
                {editor.schedule &&
                  !readNotes(editor.schedule.notes).months?.length && (
                    <button
                      className="delete-link modal-delete"
                      type="button"
                      onClick={async () => {
                        if (
                          editor.schedule &&
                          (await remove(
                            "calendar_events",
                            editor.schedule.id,
                            "este pago recurrente",
                          ))
                        )
                          setEditor(null);
                      }}
                    >
                      <Trash2 size={15} />
                      Eliminar
                    </button>
                  )}
                <button
                  type="button"
                  className="button subtle"
                  onClick={() => setEditor(null)}
                >
                  Cancelar
                </button>
                <button className="button primary" disabled={busy}>
                  {busy
                    ? "Guardando…"
                    : editor.kind === "collectReceivable"
                      ? "Registrar ingreso"
                      : "Guardar"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {toast && (
        <div className="toast">
          <CircleAlert size={16} />
          {toast}
          <button onClick={() => setToast("")} aria-label="Cerrar aviso">
            <X size={15} />
          </button>
        </div>
      )}
    </div>
  );
}

function Info({
  label,
  value,
  link,
  onCopy,
}: {
  label: string;
  value: string | null;
  link?: string;
  onCopy: (value: string, label: string) => Promise<void>;
}) {
  return (
    <div className="info-row">
      <span>{label}</span>
      <div className="info-value">
        {value ? (
          link ? (
            <a
              href={link}
              target={link.startsWith("http") ? "_blank" : undefined}
              rel="noreferrer"
            >
              {value} {link.startsWith("http") && <ExternalLink size={13} />}
            </a>
          ) : (
            <strong>{value}</strong>
          )
        ) : (
          <em>Sin registrar</em>
        )}
        {value && (
          <button
            className="icon-button copy-button"
            title={`Copiar ${label.toLowerCase()}`}
            aria-label={`Copiar ${label.toLowerCase()}`}
            onClick={() => void onCopy(value, label)}
          >
            <Copy size={15} />
          </button>
        )}
      </div>
    </div>
  );
}

type FieldProps = {
  disabled?: boolean;
  label: string;
  name: string;
  defaultValue?: string | number | null;
  type?: string;
  placeholder?: string;
  required?: boolean;
  min?: number;
  max?: number;
  minLength?: number;
  step?: string;
  autoComplete?: string;
};
function Field({
  disabled,
  label,
  name,
  defaultValue,
  type = "text",
  placeholder,
  required,
  min,
  max,
  minLength,
  step,
  autoComplete,
}: FieldProps) {
  return (
    <label className="field">
      <span>
        {label}
        {required && <b> *</b>}
      </span>
      <input
        name={name}
        type={type}
        disabled={disabled}
        defaultValue={defaultValue ?? ""}
        placeholder={placeholder}
        required={required}
        min={min}
        max={max}
        minLength={minLength}
        step={step}
        autoComplete={autoComplete}
      />
    </label>
  );
}
function Select({
  label,
  name,
  value,
  options,
  required,
}: {
  label: string;
  name: string;
  value?: string | null;
  options: { value: string; label: string }[];
  required?: boolean;
}) {
  return (
    <label className="field">
      <span>
        {label}
        {required && <b> *</b>}
      </span>
      <select name={name} defaultValue={value ?? ""} required={required}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}
function ClientSelect({
  clients,
  value,
  required = false,
}: {
  clients: Client[];
  value?: string | null;
  required?: boolean;
}) {
  return (
    <Select
      label="Cliente"
      name="client_id"
      value={value}
      required={required}
      options={[
        ...(required
          ? [{ value: "", label: "Selecciona un cliente" }]
          : [{ value: "", label: "General · sin cliente" }]),
        ...clients.map((c) => ({ value: c.id, label: c.company_name })),
      ]}
    />
  );
}
function Notes({
  value,
  label = "Notas",
}: {
  value?: string | null;
  label?: string;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <textarea
        name="notes"
        defaultValue={value ?? ""}
        rows={3}
        placeholder="Información adicional…"
      />
    </label>
  );
}
function ClientFields({ item }: { item?: Client }) {
  const [industryChoice, setIndustryChoice] = useState(
    item?.industry && !industries.includes(item.industry)
      ? "other"
      : (item?.industry ?? ""),
  );
  return (
    <>
      <div className="form-grid">
        <Field
          label="Nombre de empresa"
          name="company_name"
          defaultValue={item?.company_name}
          required
          placeholder="Ej. Mi Empresa"
        />
        <Field
          label="Razón social"
          name="legal_name"
          defaultValue={item?.legal_name}
        />
        <Field label="RUC" name="tax_id" defaultValue={item?.tax_id} />
        <label className="field">
          <span>Rubro de la empresa</span>
          <select
            name="industry"
            value={industryChoice}
            onChange={(event) => setIndustryChoice(event.target.value)}
          >
            <option value="">Selecciona un rubro</option>
            {industries.map((industry) => (
              <option key={industry} value={industry}>
                {industry}
              </option>
            ))}
            <option value="other">Otros</option>
          </select>
        </label>
        {industryChoice === "other" && (
          <Field
            label="Especifica el rubro"
            name="industry_other"
            defaultValue={item?.industry}
            required
          />
        )}
        <Field
          label="Nombre completo del contacto"
          name="contact_name"
          defaultValue={item?.contact_name}
        />
        <Field
          label="Teléfono"
          name="phone"
          defaultValue={item?.phone}
          type="tel"
        />
        <Field
          label="Correo de contacto"
          name="email"
          defaultValue={item?.email}
          type="email"
        />
        <Field
          label="Página web"
          name="website"
          defaultValue={item?.website}
          placeholder="www.ejemplo.com o https://ejemplo.com"
        />
      </div>
      <Select
        label="Estado del cliente"
        name="activity"
        value={
          readNotes(item?.notes ?? null).activity ?? (item ? "auto" : "active")
        }
        options={[
          { value: "active", label: "Activo · proyecto o servicio en curso" },
          { value: "auto", label: "Automático según vencimientos" },
          { value: "inactive", label: "Inactivo · servicio finalizado" },
        ]}
      />
      <Notes value={readNotes(item?.notes ?? null).notes} />
    </>
  );
}
function RenewalFields({
  item,
  clients,
  clientId,
  historical = false,
}: {
  item?: Renewal;
  clients: Client[];
  clientId?: string;
  historical?: boolean;
}) {
  const { notes, setup } = readService(item?.notes);
  const preset = presetFor(item);
  const [kind, setKind] = useState<RenewalKind>(item?.kind ?? "hosting");
  const [plan, setPlan] = useState(preset.plan);
  const [label, setLabel] = useState(item?.label ?? running.name);
  const [initial, setInitial] = useState(preset.initial?.toFixed(2) ?? "");
  const [renewal, setRenewal] = useState(preset.renewal?.toFixed(2) ?? "");
  const [currency, setCurrency] = useState<Currency>(item?.currency ?? "PEN");
  const [months, setMonths] = useState(item?.billing_months ?? 12);
  const [first, setFirst] = useState(item?.first_purchased_on ?? "");
  const [manual, setManual] = useState<string | null>(item?.due_date ?? null);
  const automatic = firstDue(first, months);
  const [paid, setPaid] = useState(historical || Boolean(setup.receipt));
  const [received, setReceived] = useState<string | null>(
    setup.receipt?.date ?? null,
  );
  const [providerPaid, setProviderPaid] = useState(Boolean(setup.initialPaid));
  function applyPlan(enabled: boolean) {
    setPlan(enabled);
    setLabel(enabled ? running.name : "");
    setInitial(enabled ? running.first.toFixed(2) : "");
    setRenewal(enabled ? running.renewal.toFixed(2) : "");
    setProviderPaid(false);
    if (enabled) {
      setCurrency("PEN");
      if (months !== 12 && !item) setManual(null);
      setMonths(12);
    }
  }
  return (
    <>
      <div className="form-grid">
        <ClientSelect
          clients={clients}
          value={item?.client_id ?? clientId}
          required
        />
        <label className="field">
          <span>Tipo</span>
          <select
            name="kind"
            value={kind}
            onChange={(e) => {
              const next = e.target.value as RenewalKind;
              setKind(next);
              if (next === "hosting" && !item) applyPlan(true);
              else if (plan) applyPlan(false);
            }}
          >
            {Object.entries(kindLabel).map(([key, text]) => (
              <option key={key} value={key}>
                {text}
              </option>
            ))}
          </select>
        </label>
        {kind === "hosting" && (
          <label className="field">
            <span>Plan de hosting</span>
            <select
              name="plan"
              value={plan ? "running" : "custom"}
              onChange={(e) => applyPlan(e.target.value === "running")}
            >
              <option value="running">Plan Running</option>
              <option value="custom">Otro plan</option>
            </select>
          </label>
        )}
        {plan ? (
          <input type="hidden" name="label" value={label} />
        ) : (
          <label className="field">
            <span>
              Nombre del servicio <b>*</b>
            </span>
            <input
              name="label"
              required
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Nombre o plan contratado"
            />
          </label>
        )}
        <label className="field">
          <span>Frecuencia</span>
          <select
            name="billing_months"
            value={months}
            onChange={(e) => {
              setMonths(Number(e.target.value));
              if (first) setManual(null);
            }}
          >
            {[
              [1, "Mensual"],
              [3, "Cada 3 meses"],
              [6, "Cada 6 meses"],
              [12, "Anual"],
              [24, "Cada 2 años"],
            ].map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
            {![1, 3, 6, 12, 24].includes(months) && (
              <option value={months}>{months} meses</option>
            )}
          </select>
        </label>
        <label className="field">
          <span>Primera compra del servicio</span>
          <input
            type="date"
            name="first_purchased_on"
            value={first}
            onChange={(e) => {
              setFirst(e.target.value);
              setManual(null);
            }}
          />
        </label>
        <label className="field">
          <span>
            Próximo vencimiento <b>*</b>
          </span>
          <input
            type="date"
            name="due_date"
            value={manual ?? automatic}
            required
            onChange={(e) => setManual(e.target.value)}
          />
        </label>
      </div>
      <section className="setup-costs">
        <div className="setup-title">
          <strong>Costos del proveedor</strong>
          <select
            aria-label="Moneda del proveedor"
            name="currency"
            value={currency}
            onChange={(e) => setCurrency(e.target.value as Currency)}
          >
            <option value="PEN">Soles (PEN)</option>
            <option value="USD">Dólares (USD)</option>
          </select>
        </div>
        <div className="form-grid">
          <label className="field">
            <span>
              {months === 12 ? "Primer año" : "Primer periodo"}
              {plan ? " · IGV incluido" : ""}
            </span>
            <input
              type="number"
              min="0"
              step="0.01"
              name="initial_cost"
              value={initial}
              required={providerPaid}
              onChange={(e) => setInitial(e.target.value)}
            />
          </label>
          <label className="field">
            <span>
              {months === 12 ? "Desde el segundo año" : "Costo de renovación"}
            </span>
            <input
              type="number"
              min="0"
              step="0.01"
              name="provider_cost"
              value={renewal}
              onChange={(e) => setRenewal(e.target.value)}
            />
          </label>
        </div>
        <label className="checkbox-field">
          <input
            name="initial_paid"
            type="checkbox"
            checked={providerPaid}
            onChange={(e) => setProviderPaid(e.target.checked)}
          />
          Ya pagué el primer periodo al proveedor
        </label>
      </section>
      <section className="setup-costs">
        <label className="checkbox-field">
          <input
            name="client_paid"
            type="checkbox"
            checked={paid}
            onChange={(e) => setPaid(e.target.checked)}
          />
          El cliente ya pagó
        </label>
        {paid && (
          <div className="form-grid">
            <label className="field">
              <span>
                Fecha del cobro <b>*</b>
              </span>
              <input
                type="date"
                name="received_on"
                required
                max={today()}
                value={received ?? (first <= today() ? first : "")}
                onChange={(e) => setReceived(e.target.value)}
              />
            </label>
            <label className="field">
              <span>Importe recibido</span>
              <div className="receipt-value">
                <select
                  aria-label="Moneda del cobro"
                  name="received_currency"
                  defaultValue={setup.receipt?.currency ?? "PEN"}
                >
                  <option value="PEN">S/</option>
                  <option value="USD">US$</option>
                </select>
                <input
                  name="received_amount"
                  type="number"
                  step="0.01"
                  min="0"
                  defaultValue={setup.receipt?.amount}
                  placeholder="Opcional"
                />
              </div>
            </label>
          </div>
        )}
        {(paid || providerPaid) && (
          <p>
            Se guardará en la ficha con la fecha original, sin movimientos en
            Finanzas ni cambios adicionales al vencimiento.
          </p>
        )}
      </section>
      <Notes value={notes} label="Observaciones" />
    </>
  );
}

function PaymentFields({ renewal }: { renewal: Renewal }) {
  return (
    <>
      <p className="form-hint">
        <strong>{renewal.label}</strong> · {kindLabel[renewal.kind]} ·{" "}
        {renewal.currency}.{" "}
        {`Vence el ${prettyDate(renewal.due_date)}. Al guardar, el pago se registrará en Finanzas y el vencimiento avanzará ${renewal.billing_months} meses.`}
      </p>
      <div className="form-grid">
        <Field
          label="Fecha real de la renovación"
          name="paid_on"
          type="date"
          required
        />
        <Field
          label="Pagado al proveedor (real)"
          name="provider_cost"
          type="number"
          defaultValue={presetFor(renewal).renewal}
          min={0}
          step="0.01"
          required
        />

        <Field
          label="Costo estimado para la próxima renovación"
          name="next_provider_cost"
          type="number"
          defaultValue={presetFor(renewal).renewal}
          min={0}
          step="0.01"
        />
      </div>
      <Notes />
    </>
  );
}
type ProviderCostDraft = {
  currency: Currency;
  paid: string;
  paid_client_currency: string;
};
function providerCostDraft(
  cost: AnnualProviderCost | null | undefined,
  currency: Currency,
): ProviderCostDraft {
  return {
    currency: cost?.currency ?? currency,
    paid: cost?.paid == null ? "" : String(cost.paid),
    paid_client_currency:
      cost?.paid_client_currency == null
        ? ""
        : String(cost.paid_client_currency),
  };
}
function AnnualBillingFields({
  item,
  year,
  renewals,
  payments,
}: {
  item?: AnnualBilling;
  year: number;
  renewals: Renewal[];
  payments: RenewalPayment[];
}) {
  const [activeYear, setActiveYear] = useState(item?.billing_year ?? year);
  const [currency, setCurrency] = useState<Currency>(item?.currency ?? "PEN");
  const [receivedTotal, setReceivedTotal] = useState(
    item?.charged_total == null ? "" : String(item.charged_total),
  );
  const [selected, setSelected] = useState<Record<BillingService, boolean>>(
    () =>
      Object.fromEntries(
        billingServices.map((service) => [
          service,
          item?.cost_breakdown?.version === 2
            ? service === "support"
              ? item.cost_breakdown.support
              : item.cost_breakdown[service] !== null
            : (item?.[`quoted_${service}`] ?? null) !== null ||
              (item?.[`charged_${service}`] ?? null) !== null,
        ]),
      ) as Record<BillingService, boolean>,
  );
  const [providerDrafts, setProviderDrafts] = useState<
    Record<"hosting" | "domain", ProviderCostDraft>
  >(() => ({
    hosting: providerCostDraft(
      item?.cost_breakdown?.hosting,
      renewals.find((renewal) => renewal.kind === "hosting")?.currency ??
        item?.currency ??
        "PEN",
    ),
    domain: providerCostDraft(
      item?.cost_breakdown?.domain,
      renewals.find((renewal) => renewal.kind === "domain")?.currency ??
        item?.currency ??
        "PEN",
    ),
  }));
  const providerRenewals = renewals.filter(
    (renewal) => renewal.kind === "hosting" || renewal.kind === "domain",
  );
  const { costs } = annualBreakdown(activeYear, providerRenewals, payments);
  const toAmount = (value: string) => (value === "" ? null : Number(value));
  const toCost = (service: "hosting" | "domain"): AnnualProviderCost | null => {
    if (!selected[service]) return null;
    const draft = providerDrafts[service];
    const previous = item?.cost_breakdown?.[service];
    const keepPreviousEstimate = previous?.currency === draft.currency;
    return {
      currency: draft.currency,
      estimated: keepPreviousEstimate ? previous.estimated : null,
      paid: toAmount(draft.paid),
      estimated_client_currency: keepPreviousEstimate
        ? previous.estimated_client_currency
        : null,
      paid_client_currency: toAmount(draft.paid_client_currency),
    };
  };
  const breakdown: AnnualCostBreakdown = {
    version: 2,
    hosting: toCost("hosting"),
    domain: toCost("domain"),
    support: selected.support,
  };
  const chargedSupport = calculateSupport(
    toAmount(receivedTotal),
    breakdown,
    currency,
    "charged",
  );
  const providerSummary = (service: BillingService) => {
    const amounts = costs
      .filter(({ renewal }) => renewal.kind === service)
      .flatMap(({ history }) =>
        history.map((payment) => ({
          amount: Number(payment.provider_cost),
          currency: payment.currency,
        })),
      );
    if (!amounts.length) return "Sin registrar";
    const byCurrency = new Map<Currency, number>();
    amounts.forEach(({ amount, currency: providerCurrency }) =>
      byCurrency.set(
        providerCurrency,
        (byCurrency.get(providerCurrency) ?? 0) + amount,
      ),
    );
    return [...byCurrency]
      .map(([providerCurrency, amount]) => money(amount, providerCurrency))
      .join(" · ");
  };
  const supportText = (result: typeof chargedSupport) => {
    if (result.status === "ready") return money(result.amount, currency);
    if (result.status === "missing_total") return "Ingresa el total recibido";
    if (result.status === "missing_equivalent")
      return `Ingresa el equivalente en ${currency} de ${result.service === "hosting" ? "hosting" : "dominio"}`;
    if (result.status === "missing_cost")
      return `Ingresa el costo pagado de ${result.service === "hosting" ? "hosting" : "dominio"}`;
    return "No incluido";
  };
  const names: Record<BillingService, string> = {
    hosting: "Hosting",
    domain: "Dominio",
    support: "Soporte anual",
  };
  return (
    <>
      <p className="form-hint">
        Ingresa el total recibido del cliente y cuánto pagaste a cada proveedor.
        Si incluyes soporte, se calcula como total menos costos de hosting y
        dominio. Este balance no crea pagos ni cambia vencimientos.
      </p>
      {item && !item.cost_breakdown && (
        <p className="form-hint">
          Este registro se creó con el formulario anterior. Sus totales se
          conservaron. Revisa los costos del proveedor antes de guardar el nuevo
          cálculo; los antiguos importes por servicio eran cobros al cliente, no
          costos del proveedor.
        </p>
      )}
      <div className="form-grid">
        <label className="field">
          <span>
            Año del servicio <b>*</b>
          </span>
          <input
            name="billing_year"
            type="number"
            value={activeYear}
            onChange={(event) => setActiveYear(Number(event.target.value))}
            min={2000}
            max={2100}
            required
          />
        </label>
        <label className="field">
          <span>Moneda en que paga el cliente</span>
          <select
            name="currency"
            value={currency}
            onChange={(event) => setCurrency(event.target.value as Currency)}
          >
            <option value="PEN">Soles (PEN)</option>
            <option value="USD">Dólares (USD)</option>
          </select>
        </label>
        <label className="field">
          <span>
            Total que recibiste del cliente <b>*</b>
          </span>
          <input
            name="charged_total"
            type="number"
            min={0}
            step="0.01"
            value={receivedTotal}
            onChange={(event) => setReceivedTotal(event.target.value)}
            placeholder="Ejemplo: 230.00"
            required
          />
        </label>
      </div>
      <div className="billing-pick">
        <strong>¿Qué servicios incluye este total?</strong>
        <div>
          {billingServices.map((service) => (
            <label key={service}>
              <input
                type="checkbox"
                name={`include_${service}`}
                checked={selected[service]}
                onChange={(event) =>
                  setSelected((current) => ({
                    ...current,
                    [service]: event.target.checked,
                  }))
                }
              />
              {names[service]}
            </label>
          ))}
        </div>
      </div>
      {(["hosting", "domain"] as const)
        .filter((service) => selected[service])
        .map((service) => (
          <div className="billing-service" key={service}>
            <h4>{names[service]}</h4>
            <div className="form-grid">
              <label className="field">
                <span>Moneda del proveedor</span>
                <select
                  name={`${service}_currency`}
                  value={providerDrafts[service].currency}
                  onChange={(event) =>
                    setProviderDrafts((current) => ({
                      ...current,
                      [service]: {
                        ...current[service],
                        currency: event.target.value as Currency,
                      },
                    }))
                  }
                >
                  <option value="PEN">Soles (PEN)</option>
                  <option value="USD">Dólares (USD)</option>
                </select>
              </label>
              <span aria-hidden="true" />
              <label className="field">
                <span>Costo que pagaste al proveedor</span>
                <input
                  name={`${service}_paid`}
                  type="number"
                  min={0}
                  step="0.01"
                  value={providerDrafts[service].paid}
                  onChange={(event) =>
                    setProviderDrafts((current) => ({
                      ...current,
                      [service]: {
                        ...current[service],
                        paid: event.target.value,
                      },
                    }))
                  }
                  placeholder="0.00"
                />
              </label>
              {providerDrafts[service].currency !== currency && (
                <label className="field">
                  <span>Costo pagado equivalente en {currency}</span>
                  <input
                    name={`${service}_paid_client_currency`}
                    type="number"
                    min={0}
                    step="0.01"
                    value={providerDrafts[service].paid_client_currency}
                    onChange={(event) =>
                      setProviderDrafts((current) => ({
                        ...current,
                        [service]: {
                          ...current[service],
                          paid_client_currency: event.target.value,
                        },
                      }))
                    }
                    placeholder="0.00"
                  />
                </label>
              )}
            </div>
            <p>
              Pagado en el historial del servicio:{" "}
              <strong>{providerSummary(service)}</strong>.
            </p>
          </div>
        ))}
      {selected.support && (
        <div className="billing-totals">
          <div>
            <span>Tu ingreso por soporte (se calcula automáticamente)</span>
            <strong>{supportText(chargedSupport)}</strong>
          </div>
        </div>
      )}
      <Field
        label="Fecha en que recibiste el pago del cliente"
        name="charged_on"
        type="date"
        key={activeYear}
        defaultValue={
          item ? item.charged_on : historicalReceipt(renewals, activeYear)?.date
        }
      />
      <Notes value={item?.notes} />
    </>
  );
}
const credentialServices = [
  "CPanel",
  "Namecheap",
  "Hosting",
  "Gmail",
  "Outlook",
];
function CredentialFields({
  item,
  clients,
  clientId,
  vaultOpen,
}: {
  item?: Credential;
  clients: Client[];
  clientId?: string;
  vaultOpen: boolean;
}) {
  const knownService = credentialServices.find(
    (service) => service.toLowerCase() === item?.service.trim().toLowerCase(),
  );
  const [service, setService] = useState(
    knownService ?? (item?.service ? "other" : ""),
  );
  return (
    <>
      <div className="form-grid">
        <ClientSelect
          clients={clients}
          value={item?.client_id ?? clientId}
          required
        />
        <label className="field">
          <span>
            Servicio <b>*</b>
          </span>
          <select
            name="service"
            value={service}
            onChange={(event) => setService(event.target.value)}
            required
          >
            <option value="">Selecciona el tipo de acceso</option>
            {credentialServices.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
            <option value="other">Otros</option>
          </select>
        </label>
        {service === "other" && (
          <Field
            label="Nombre del otro acceso"
            name="service_other"
            defaultValue={knownService ? "" : item?.service}
            required
            placeholder="Escribe el tipo de acceso"
          />
        )}
        <Field
          label="Correo de acceso"
          name="login_email"
          defaultValue={item?.login_email}
          type="email"
        />
        <Field label="Usuario" name="username" defaultValue={item?.username} />
        <Field
          label="Enlace de acceso"
          name="login_url"
          defaultValue={item?.login_url}
          placeholder="https://…"
        />
        <Field
          label={item ? "Nueva contraseña (opcional)" : "Contraseña"}
          name="password"
          type="password"
          disabled={!vaultOpen}
          autoComplete="new-password"
        />
      </div>
      {!vaultOpen && (
        <p className="form-hint">
          Para guardar una contraseña, configura el acceso rápido en la sección
          Accesos de esta ficha.
        </p>
      )}
      <Notes value={item?.notes} />
    </>
  );
}
function TransactionFields({
  item,
  clients,
  schedule,
}: {
  item?: Transaction;
  clients: Client[];
  schedule?: CalendarEvent;
}) {
  const settings = readNotes(schedule?.notes ?? null);
  const rule = settings.rule;
  const [kind, setKind] = useState(
    schedule ? "expense" : (item?.kind ?? "income"),
  );
  const [frequency, setFrequency] = useState(
    rule?.frequency ?? ((schedule ? "monthly" : "once") as string),
  );
  const initialCategory = rule?.category ?? item?.category ?? "";
  const [category, setCategory] = useState(
    initialCategory && !categories.includes(initialCategory)
      ? "other"
      : initialCategory,
  );
  const recurring = kind === "expense" && frequency !== "once";
  const locked = !!settings.months?.length;

  return (
    <>
      <div className="form-grid">
        <label className="field">
          <span>Tipo</span>
          <select
            name="kind"
            value={kind}
            onChange={(e) =>
              setKind(e.target.value === "expense" ? "expense" : "income")
            }
          >
            {!schedule && <option value="income">Ingreso</option>}
            <option value="expense">Egreso</option>
          </select>
        </label>
        <ClientSelect
          clients={clients}
          value={item?.client_id ?? schedule?.client_id}
        />
        <label className="field">
          <span>
            Categoría <b>*</b>
          </span>
          <select
            name="category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            required
          >
            <option value="" disabled>
              Elige una categoría
            </option>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
            <option value="other">Otros</option>
          </select>
        </label>
        {category === "other" && (
          <Field
            label="Especifica la categoría"
            name="customCategory"
            defaultValue={
              categories.includes(initialCategory) ? "" : initialCategory
            }
            required
          />
        )}
        <Field
          label="Descripción"
          name="description"
          defaultValue={item?.description ?? schedule?.title}
          required
        />
        <Field
          label="Monto"
          name="amount"
          type="number"
          defaultValue={item?.amount ?? rule?.amount}
          min={0}
          step="0.01"
          required
        />
        <Select
          label="Moneda"
          name="currency"
          value={item?.currency ?? rule?.currency ?? "PEN"}
          options={[
            { value: "PEN", label: "Soles (PEN)" },
            { value: "USD", label: "Dólares (USD)" },
          ]}
        />
        {kind === "expense" && !item && (
          <label className="field">
            <span>Frecuencia del pago</span>
            <select
              name="frequency"
              value={frequency}
              onChange={(e) => setFrequency(e.target.value)}
            >
              {!schedule && <option value="once">Una sola vez</option>}
              <option
                value="monthly"
                disabled={locked && frequency !== "monthly"}
              >
                Mensual
              </option>
              <option
                value="yearly"
                disabled={locked && frequency !== "yearly"}
              >
                Anual
              </option>
            </select>
          </label>
        )}
        <label className="field">
          <span>
            {recurring ? "Primer vencimiento" : "Fecha"} <b>*</b>
          </span>
          <input
            name="occurred_on"
            type="date"
            required
            readOnly={locked}
            defaultValue={item?.occurred_on ?? schedule?.event_date ?? today()}
          />
        </label>
        {recurring && schedule && (
          <Field
            label="Repetir hasta"
            name="end"
            type="date"
            defaultValue={rule?.end}
          />
        )}
      </div>
      {recurring && !schedule && (
        <label className="checkbox-field">
          <input type="checkbox" name="first_paid" />
          Ya pagué el primer vencimiento
        </label>
      )}
      {recurring && (
        <p className="form-hint">
          El calendario lo repetirá cada{" "}
          {frequency === "yearly" ? "año" : "mes"} desde el primer vencimiento.
          Marca el pago para sumarlo a tus egresos.{" "}
          {schedule &&
            "Puedes indicar una fecha de fin sin perder los pagos anteriores."}
        </p>
      )}
      {kind === "income" && (
        <p className="form-hint">
          Registra el importe que te corresponde. Evita duplicar cobros ya
          registrados.
        </p>
      )}
    </>
  );
}
function EventFields({
  item,
  clients,
}: {
  item?: CalendarEvent;
  clients: Client[];
}) {
  const meta = readNotes(item?.notes ?? null);
  const [frequency, setFrequency] = useState<Frequency>(
    meta.goal?.frequency ?? "once",
  );
  const [date, setDate] = useState(item?.event_date ?? today());
  const [weekday, setWeekday] = useState(
    meta.goal?.weekday ?? parseDay(date).getDay(),
  );
  const [kind, setKind] = useState(item?.kind ?? "task");
  const [manualWeekday, setManualWeekday] = useState(
    Boolean(meta.goal?.frequency === "weekly"),
  );
  return (
    <>
      <div className="form-grid">
        <Field
          label="Título"
          name="title"
          defaultValue={item?.title}
          required
          placeholder="Ej. Entrega de página web"
        />
        <ClientSelect clients={clients} value={item?.client_id} />
        <label className="field">
          <span>Tipo</span>
          <select
            name="kind"
            value={kind}
            onChange={(event) =>
              setKind(event.target.value as CalendarEvent["kind"])
            }
          >
            {Object.entries(eventLabel).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>
            {frequency === "once" ? "Fecha" : "Comenzar desde"} <b>*</b>
          </span>
          <input
            name="event_date"
            type="date"
            min="2000-01-01"
            required
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              if (e.target.value && !manualWeekday)
                setWeekday(parseDay(e.target.value).getDay());
            }}
          />
        </label>
        {kind === "meeting" && (
          <Field
            label="Hora de Lima"
            name="event_time"
            type="time"
            defaultValue={meta.eventTime}
          />
        )}
        <label className="field">
          <span>Repetición</span>
          <select
            name="frequency"
            value={frequency}
            onChange={(e) => setFrequency(e.target.value as Frequency)}
          >
            {Object.entries(frequencyLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {frequency === "weekly" && (
          <label className="field">
            <span>Día de la semana</span>
            <select
              name="weekday"
              value={weekday}
              onChange={(e) => {
                setWeekday(Number(e.target.value));
                setManualWeekday(true);
              }}
            >
              {weekdays.map((label, index) => (
                <option key={index} value={index}>
                  {label[0].toUpperCase() + label.slice(1)}
                </option>
              ))}
            </select>
          </label>
        )}
        {frequency === "monthly" && (
          <p className="form-hint">
            Se repetirá el día {parseDay(date).getDate() || "elegido"} de cada
            mes.
          </p>
        )}
        <Field
          label="Avisar antes (días)"
          name="remind_days"
          type="number"
          defaultValue={item?.remind_days ?? (frequency === "once" ? 7 : 0)}
          min={0}
          max={365}
          required
        />
      </div>
      <Notes value={meta.notes} />
      {frequency === "once" && (
        <label className="checkbox-field">
          <input
            name="completed"
            type="checkbox"
            defaultChecked={item?.completed ?? false}
          />{" "}
          Marcar como completado
        </label>
      )}
    </>
  );
}

function MonthCalendar({
  year,
  month,
  data,
  selected,
  receivables,
  followUps,
  onDay,
}: {
  year: number;
  month: number;
  data: Data;
  selected: string;
  receivables: PendingReceivable[];
  followUps: FollowUp[];
  onDay: (date: string) => void;
}) {
  const start = new Date(year, month, 1);
  const offset = (start.getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const cells = Math.ceil((offset + days) / 7) * 7;
  const dateString = (day: number) =>
    `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return (
    <div className="calendar-grid">
      <div className="week-head">
        {["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map((day) => (
          <span key={day}>{day}</span>
        ))}
      </div>
      <div className="days-grid">
        {Array.from({ length: cells }, (_, index) => {
          const day = index - offset + 1;
          if (day < 1 || day > days)
            return <div className="calendar-day outside" key={index} />;
          const date = dateString(day);
          const renewals = data.renewals.filter((r) => r.due_date === date);
          const events = data.events.filter((e) => e.event_date === date);
          const pending = receivables.filter(
            ({ item }) => item.occurred_on === date,
          );
          const follow = followUps.filter((f) => f.date === date);
          const count =
            renewals.length + events.length + pending.length + follow.length;
          return (
            <button
              aria-pressed={selected === date}
              aria-label={prettyDate(date)}
              className={`calendar-day ${date === today() ? "today" : ""}`}
              key={index}
              onClick={() => onDay(date)}
            >
              <span className="day-number">{day}</span>
              <div className="day-items">
                {follow.slice(0, 2).map((f) => (
                  <span
                    key={f.id}
                    className={
                      "day-chip follow-up " + (f.completed ? "complete" : "")
                    }
                    title={followUpTitle(f)}
                  >
                    {[f.appointment?.time, followUpTitle(f)]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                ))}
                {pending
                  .slice(0, Math.max(0, 2 - follow.length))
                  .map(({ item, details }) => (
                    <span
                      className="day-chip receivable"
                      key={item.id}
                      title={"Cobrar a " + details.debtor}
                    >
                      Cobrar a {details.debtor}
                    </span>
                  ))}
                {renewals
                  .slice(0, Math.max(0, 2 - pending.length - follow.length))
                  .map((r) => (
                    <span
                      className="day-chip renewal"
                      key={r.id}
                      title={`${kindLabel[r.kind]} · ${getClient(data, r.client_id)?.company_name}`}
                    >
                      {kindLabel[r.kind]} ·{" "}
                      {getClient(data, r.client_id)?.company_name}
                    </span>
                  ))}
                {events
                  .slice(
                    0,
                    Math.max(
                      0,
                      2 - renewals.length - pending.length - follow.length,
                    ),
                  )
                  .map((e) => (
                    <span
                      className={`day-chip event ${e.completed ? "complete" : ""}`}
                      key={agendaKey(e)}
                      title={e.title}
                    >
                      {[readNotes(e.notes).eventTime, e.title]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  ))}
                {count > 2 && <small>+{count - 2} más</small>}
              </div>
            </button>
          );
        })}
      </div>
      <div className="calendar-legend">
        <span>
          <i className="dot orange" /> Vencimientos
        </span>
        <span>
          <i className="dot purple" /> Eventos y entregas
        </span>
        <span>
          <i className="dot receivable" /> Cobros
        </span>
        <span>
          <i className="dot follow-up" /> CRM
        </span>
      </div>
    </div>
  );
}
