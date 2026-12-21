import { useEffect, useState } from "react";
import { BellRing, Smartphone, X } from "lucide-react";
import {
  disablePush,
  enablePush,
  getPushStatus,
  isStandalone,
  supportsPush,
  testPush,
} from "../lib/push";

type InstallPrompt = Event & {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: string }>;
};
let pendingInstall: InstallPrompt | null = null;
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  pendingInstall = event as InstallPrompt;
});

export function MobileReminders({ close }: { close: () => void }) {
  const [installed, setInstalled] = useState(isStandalone);
  const [enabled, setEnabled] = useState(false);
  const [lead, setLead] = useState(120);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const supported = supportsPush();
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [close]);
  useEffect(() => {
    let active = true;
    const installedListener = () => {
      pendingInstall = null;
      setInstalled(true);
    };
    window.addEventListener("appinstalled", installedListener);
    getPushStatus()
      .then((setting) => {
        if (active && setting) {
          setEnabled(true);
          setLead(setting.lead_minutes);
        }
      })
      .catch(() => {
        if (active)
          setError("No se pudo consultar el estado de los recordatorios.");
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
      window.removeEventListener("appinstalled", installedListener);
    };
  }, []);
  async function action(work: () => Promise<void>, success: string) {
    setMessage("");
    setError("");
    setBusy(true);
    try {
      await work();
      setMessage(success);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudo completar la operación.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mobile-settings-overlay" onClick={close}>
      <section
        className="panel mobile-settings"
        role="dialog"
        aria-modal="true"
        aria-labelledby="mobile-settings-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mobile-settings-heading">
          <div>
            <h2 id="mobile-settings-title">Aplicación y recordatorios</h2>
            <p>Tu agenda siempre a mano.</p>
          </div>
          <button className="icon-button" aria-label="Cerrar" onClick={close}>
            <X size={20} />
          </button>
        </div>
        <div className="mobile-settings-block">
          <Smartphone size={20} />
          <div>
            <strong>
              {installed ? "Aplicación instalada" : "Instalar en el celular"}
            </strong>
            {!installed && (
              <p>
                En Android, abre el menú de Chrome y elige Instalar aplicación.
                En iPhone, abre Safari, toca Compartir y elige Añadir a pantalla
                de inicio.
              </p>
            )}
            {!installed && pendingInstall && (
              <button
                className="button secondary"
                onClick={() =>
                  void action(async () => {
                    await pendingInstall?.prompt();
                    const choice = await pendingInstall?.userChoice;
                    if (choice?.outcome === "accepted") setInstalled(true);
                    pendingInstall = null;
                  }, "Abre la aplicación desde tu pantalla de inicio.")
                }
              >
                Instalar aplicación
              </button>
            )}
          </div>
        </div>
        <div className="mobile-settings-block">
          <BellRing size={20} />
          <div>
            <strong>Avisos de reuniones</strong>
            <p>
              Recibe avisos en este dispositivo aunque la aplicación esté
              cerrada. Hora de Lima.
            </p>
            {!supported && (
              <p>
                En iPhone necesitas iOS 16.4 o posterior y abrir la aplicación
                desde la pantalla de inicio.
              </p>
            )}
            <label className="field">
              <span>Avisarme antes de cada reunión</span>
              <select
                value={lead}
                onChange={(e) => setLead(Number(e.target.value))}
                disabled={busy}
              >
                <option value={60}>1 hora antes</option>
                <option value={120}>2 horas antes</option>
                <option value={180}>3 horas antes</option>
              </select>
            </label>
            <div className="mobile-settings-actions">
              <button
                className="button primary"
                disabled={!supported || busy}
                onClick={() =>
                  void action(async () => {
                    await enablePush(lead);
                    setEnabled(true);
                  }, "Recordatorios activados en este dispositivo.")
                }
              >
                {enabled ? "Guardar horario" : "Activar notificaciones"}
              </button>
              {enabled && (
                <button
                  className="button secondary"
                  disabled={busy}
                  onClick={() =>
                    void action(async () => {
                      await disablePush();
                      setEnabled(false);
                    }, "Recordatorios desactivados.")
                  }
                >
                  Desactivar
                </button>
              )}
              {enabled && (
                <button
                  className="button secondary"
                  disabled={busy}
                  onClick={() =>
                    void action(
                      testPush,
                      "Aviso de prueba solicitado. Llegará en unos minutos.",
                    )
                  }
                >
                  Enviar aviso de prueba
                </button>
              )}
            </div>
          </div>
        </div>
        {message && (
          <p className="mobile-settings-feedback" role="status">
            {message}
          </p>
        )}
        {error && (
          <p className="mobile-settings-error" role="alert">
            {error}
          </p>
        )}
      </section>
    </div>
  );
}
