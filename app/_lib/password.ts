/** Regra única de senha, usada no cadastro, na troca e na redefinição. */
export const PASSWORD_HINT =
  "A senha deve ter de 10 a 128 caracteres, incluindo letras maiúsculas, minúsculas e números.";

export function isStrongPassword(password: string) {
  return (
    password.length >= 10 &&
    password.length <= 128 &&
    /[a-z]/.test(password) &&
    /[A-Z]/.test(password) &&
    /\d/.test(password)
  );
}
