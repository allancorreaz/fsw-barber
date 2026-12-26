"use server";

import {
  MANAGEMENT,
  OWNER_ONLY,
  assertBarbershopRole,
} from "@/app/_lib/access";
import { runAction, text } from "@/app/_lib/actions";
import { createDemo, deleteDemo } from "@/app/_lib/demo";
import { importRows } from "@/app/_lib/import";
import {
  decodeFile,
  isImportType,
  MAX_BYTES,
  parseCsv,
} from "@/app/_lib/import-format";
import { db } from "@/app/_lib/prisma";

const path = (barbershopId: string) => `/dashboard/${barbershopId}/import`;

export async function importData(barbershopId: string, form: FormData) {
  await runAction(path(barbershopId), async () => {
    const { user } = await assertBarbershopRole(barbershopId, MANAGEMENT);
    const type = text(form, "type", 20);
    if (!isImportType(type)) throw new Error("Escolha o que importar.");
    const file = form.get("file");
    if (!(file instanceof File) || !file.size)
      throw new Error("Selecione o arquivo CSV.");
    if (file.size > MAX_BYTES)
      throw new Error("Arquivo muito grande (máximo 200 KB).");
    const rows = parseCsv(type, decodeFile(await file.arrayBuffer()));
    const result = await db.$transaction(
      (tx) => importRows({ tx, barbershopId, userId: user.id }, type, rows),
      { maxWait: 10_000, timeout: 45_000 },
    );
    const skipped = result.skipped
      ? ` ${result.skipped} já existiam e foram ignorados.`
      : "";
    return `${result.label}: ${result.created} importados.${skipped}`;
  });
}

export async function startDemo(barbershopId: string) {
  await runAction(path(barbershopId), async () => {
    const { user } = await assertBarbershopRole(barbershopId, OWNER_ONLY);
    const demoId = await createDemo(user.id);
    return { redirectTo: `/dashboard/${demoId}` };
  });
}

export async function removeDemo(barbershopId: string) {
  await runAction(path(barbershopId), async () => {
    await assertBarbershopRole(barbershopId, OWNER_ONLY, {
      allowSuspended: true,
    });
    const shop = await db.barbershop.findUnique({
      where: { id: barbershopId },
      select: { demoExpiresAt: true },
    });
    if (!shop?.demoExpiresAt)
      throw new Error("Esta não é uma barbearia de demonstração.");
    await deleteDemo(barbershopId);
    return { redirectTo: "/account" };
  });
}
