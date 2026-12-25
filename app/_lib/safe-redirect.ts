/** Aceita só caminhos internos (barra "//", "/\\" e caracteres de controle). */
export function safeRedirect(target?: string | null, fallback = "/account") {
  return target && /^\/(?![\/\\])[^\\\x00-\x1f]*$/.test(target)
    ? target
    : fallback;
}
