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
export type BrandingKey = (typeof brandingItems)[number]["key"];
export type BrandingMetadata = {
  file_key: BrandingKey;
  filename: string;
  mime_type: string;
  size_bytes: number;
};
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
  key: BrandingKey,
  signal?: AbortSignal,
): Promise<File> {
  if (!supabase)
    throw new Error("Inicia sesión para acceder a tus documentos.");
  let query = supabase.rpc("branding_get_file", { p_file_key: key });
  if (signal) query = query.abortSignal(signal);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  const result = data as FileResponse | null;
  if (
    !result ||
    typeof result.data !== "string" ||
    typeof result.filename !== "string" ||
    !["application/pdf", "image/png"].includes(result.mime_type)
  )
    throw new Error("El archivo aún no está disponible.");
  const bytes = Uint8Array.from(atob(result.data), (character) =>
    character.charCodeAt(0),
  );
  return new File([bytes], result.filename, { type: result.mime_type });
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
