import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import type { Prospect } from "../lib/prospects";
import { prospectVisible } from "../lib/prospect-details";

export function useProspects(owner?: string) {
  const [rows, setRows] = useState<Prospect[]>([]);
  const [loading, setLoading] = useState(Boolean(owner));
  const [listError, setListError] = useState("");
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let active = true;
    if (!owner || !supabase) {
      setRows([]);
      setLoading(false);
      setListError("");
      return;
    }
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
          setRows(((data ?? []) as Prospect[]).filter(prospectVisible));
          setListError("");
        }
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [owner, refresh]);
  useEffect(() => {
    if (!owner) return;
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") setRefresh((n) => n + 1);
    };
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () =>
      document.removeEventListener("visibilitychange", refreshWhenVisible);
  }, [owner]);
  function apply(row: Prospect) {
    setRows((current) => [
      ...current.filter((p) => p.id !== row.id),
      ...(prospectVisible(row) ? [row] : []),
    ]);
  }
  return {
    rows,
    loading,
    listError,
    apply,
    reload: () => setRefresh((n) => n + 1),
  };
}
export type ProspectStore = ReturnType<typeof useProspects>;
