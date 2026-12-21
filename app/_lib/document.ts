/** Valida CPF (11 dígitos) ou CNPJ (14 dígitos) pelos dígitos verificadores. */
export function isValidCpfCnpj(value: string) {
  const digits = value.replace(/\D/g, "");
  if (digits.length === 11) {
    if (/^(\d)\1{10}$/.test(digits)) return false;
    const check = (length: number) => {
      const sum = digits
        .slice(0, length)
        .split("")
        .reduce(
          (acc, digit, index) => acc + Number(digit) * (length + 1 - index),
          0,
        );
      const rest = (sum * 10) % 11;
      return rest === 10 ? 0 : rest;
    };
    return check(9) === Number(digits[9]) && check(10) === Number(digits[10]);
  }
  if (digits.length === 14) {
    if (/^(\d)\1{13}$/.test(digits)) return false;
    const check = (length: number) => {
      const weights =
        length === 12
          ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
          : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
      const sum = digits
        .slice(0, length)
        .split("")
        .reduce((acc, digit, index) => acc + Number(digit) * weights[index], 0);
      const rest = sum % 11;
      return rest < 2 ? 0 : 11 - rest;
    };
    return check(12) === Number(digits[12]) && check(13) === Number(digits[13]);
  }
  return false;
}

/** Normaliza e valida o documento quando o provedor exige; devolve só os dígitos. */
export function requirePayerDocument(
  value: string | null | undefined,
  required: boolean,
) {
  const digits = (value ?? "").replace(/\D/g, "");
  if (!required) return digits || undefined;
  if (!isValidCpfCnpj(digits))
    throw new Error("Informe um CPF (ou CNPJ) válido para gerar a cobrança.");
  return digits;
}
