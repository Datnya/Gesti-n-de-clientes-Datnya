export function credentialPriority(service: string) {
  const normalized = service.trim().toLocaleLowerCase().replace(/\s+/g, "");
  if (normalized === "cpanel") return 0;
  if (normalized === "namecheap") return 1;
  return 2;
}

import type { Credential } from "./types";
export function credentialText(c: Credential, password: string) {
  return [
    c.login_email && "Correo: " + c.login_email,
    c.username && "Usuario: " + c.username,
    password && "Contraseña: " + password,
    c.login_url,
  ]
    .filter(Boolean)
    .join("\n");
}
const escapeHtml = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
export function credentialHtml(c: Credential, password: string) {
  const url = c.login_url || "";
  const link = /^www\./i.test(url) ? "https://" + url : url;
  const label = "<strong>" + escapeHtml(url) + "</strong>";
  return [
    c.login_email &&
      "Correo: <strong>" + escapeHtml(c.login_email) + "</strong>",
    c.username && "Usuario: <strong>" + escapeHtml(c.username) + "</strong>",
    password &&
      "Contraseña: <span style='white-space:pre-wrap'>" +
        escapeHtml(password) +
        "</span>",
    url &&
      (/^https?:\/\//i.test(link)
        ? '<a href="' + escapeHtml(link) + '">' + label + "</a>"
        : label),
  ]
    .filter(Boolean)
    .join("<br>");
}
