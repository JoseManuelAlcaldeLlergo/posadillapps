import { db } from "@/core/db";
import { confirmAsync } from "@/core/ui";

import { countText } from "./format";
import { markUnknownSexAsFemale } from "./repository";

/** Asks for confirmation and sets the `count` animals of unknown sex as females. Returns how many changed. */
export async function askToMarkUnknownSexAsFemale(
  count: number,
): Promise<number> {
  const confirmed = await confirmAsync({
    title: "Marcar como hembras",
    message: `${countText(count, "animal sin sexo indicado pasará", "animales sin sexo indicado pasarán")} a ser ${count === 1 ? "hembra" : "hembras"}. Los machos no cambian; puedes corregir cualquiera en su ficha.`,
    confirmLabel: "Marcar como hembras",
  });
  return confirmed ? markUnknownSexAsFemale(db) : 0;
}
