import { supabase } from "./supabase";

export const brandingItems = [
  {
    key: "manual",
    title: "Manual de marca",
    description: "Identidad visual y aplicaciones",
    format: "PDF",
  },
  {
    key: "brochure",
    title: "Brochure corporativo",
    description: "Presentación de servicios",
    format: "PDF",
  },
  {
    key: "cv",
    title: "Currículum vitae",
    description: "Experiencia y perfil profesional",
    format: "PDF",
  },
  {
    key: "firma",
    title: "Firma digital",
    description: "Imagen transparente",
    format: "PNG",
  },
  {
    key: "logo",
    title: "Logotipo DM",
    description: "Monograma oficial",
    format: "PNG",
  },
] as const;
export type BrandingKey = string;
export type BrandingMetadata = {
  file_key: BrandingKey;
  filename: string;
  mime_type: string;
  size_bytes: number;
};
const supportedTypes = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
];
const maxFileSize = 8 * 1024 * 1024;
type FileResponse = { filename: string; mime_type: string; data: string };

export async function listBranding(
  signal?: AbortSignal,
): Promise<BrandingMetadata[]> {
  if (!supabase)
    throw new Error("Inicia sesión para acceder a tus documentos.");
  let query = supabase.rpc("branding_list_files");
  if (signal) query = query.abortSignal(signal);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as BrandingMetadata[];
}

export async function loadBranding(
  meta: BrandingMetadata,
  signal?: AbortSignal,
): Promise<File> {
  if (!supabase)
    throw new Error("Inicia sesión para acceder a tus documentos.");
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) throw new Error("Inicia sesión para acceder a tus documentos.");
  const endpoint = new URL(
    import.meta.env.VITE_SUPABASE_URL + "/rest/v1/rpc/branding_get_bytes",
  );
  endpoint.searchParams.set("p_file_key", meta.file_key);
  const response = await fetch(endpoint, {
    signal,
    cache: "no-store",
    headers: {
      apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
      Authorization: "Bearer " + session.access_token,
      Accept: "application/octet-stream",
    },
  });
  if (
    response.ok &&
    response.headers.get("content-type")?.includes("application/octet-stream")
  ) {
    const bytes = await response.blob();
    if (bytes.size === meta.size_bytes) {
      return new File([bytes], meta.filename, { type: meta.mime_type });
    }
  } else if (!response.ok && ![400, 404, 406].includes(response.status)) {
    throw new Error("No se pudo abrir el archivo. Inténtalo nuevamente.");
  }

  // Compatibility with older API deployments.
  let query = supabase.rpc("branding_get_file", { p_file_key: meta.file_key });
  if (signal) query = query.abortSignal(signal);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  const result = data as FileResponse | null;
  if (
    !result ||
    typeof result.data !== "string" ||
    typeof result.filename !== "string" ||
    !supportedTypes.includes(result.mime_type)
  ) {
    throw new Error("El archivo aún no está disponible.");
  }
  const decoded = atob(result.data);
  const bytes = new Uint8Array(decoded.length);
  for (let index = 0; index < decoded.length; index++)
    bytes[index] = decoded.charCodeAt(index);
  return new File([bytes], result.filename, { type: result.mime_type });
}

export async function uploadBranding(file: File): Promise<BrandingMetadata> {
  if (!supabase) throw new Error("Inicia sesión para subir documentos.");
  const extension = file.name.split(".").pop()?.toLowerCase();
  const mimeByExtension: Record<string, string> = {
    pdf: "application/pdf",
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    webp: "image/webp",
  };
  const mime = mimeByExtension[extension ?? ""];
  if (!mime || (file.type && file.type !== mime))
    throw new Error("Selecciona un PDF, PNG, JPG o WEBP.");
  if (!file.size || file.size > maxFileSize)
    throw new Error("El archivo debe pesar como máximo 8 MB.");
  const encoded = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(new Error("No se pudo leer el archivo."));
    reader.readAsDataURL(file);
  });
  const { data, error } = await supabase.rpc("branding_upload_file", {
    p_filename: file.name,
    p_mime_type: mime,
    p_data: encoded,
  });
  if (error) throw new Error(error.message);
  if (!data || data.size_bytes !== file.size)
    throw new Error("No se confirmó la carga del archivo.");
  return data as BrandingMetadata;
}

export function downloadBranding(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export async function shareBranding(
  file: File,
): Promise<"shared" | "downloaded" | "cancelled"> {
  if (
    typeof navigator.share === "function" &&
    navigator.canShare?.({ files: [file] })
  ) {
    try {
      await navigator.share({ files: [file] });
      return "shared";
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError")
        return "cancelled";
    }
  }
  downloadBranding(file);
  return "downloaded";
}
