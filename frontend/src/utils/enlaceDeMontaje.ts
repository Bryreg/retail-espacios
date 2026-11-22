/** Por qué un enlace no entra (401), sin preguntarle al servidor: «venció»
 *  si el token se lee y su vencimiento ya pasó; «incompleto» si no se lee
 *  entero (el cliente de correo lo cortó, o se copió a medias) o si se lee y
 *  todavía no vence (entonces le falta la firma). Antes los dos decían
 *  «vencen…» y quien tenía el enlace cortado esperaba otro que nunca iba a
 *  llegar (2026-11-22). */
export function porQueNoEntra(token: string, ahora: number = Date.now()): "vencido" | "incompleto" {
  const partes = token.split(".");
  if (partes.length !== 3 || !partes[2]) return "incompleto";
  try {
    const b64 = partes[1].replace(/-/g, "+").replace(/_/g, "/");
    const cuerpo = JSON.parse(atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4))) as { exp?: unknown };
    if (typeof cuerpo.exp === "number" && cuerpo.exp * 1000 <= ahora) return "vencido";
    return "incompleto";
  } catch {
    return "incompleto";
  }
}
