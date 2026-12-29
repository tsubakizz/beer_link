// ガイドの見た目（色と柄）。入り口（/guides）のカードと、本文のページの頭の面でそろえる。
import { LABEL_PALETTES, type LabelMotif, type LabelPalette } from "#/lib/brewery-label.ts";

export type GuideLook = { motif: LabelMotif; palette: LabelPalette };

const look = (motif: LabelMotif, palette: number): GuideLook => ({ motif, palette: LABEL_PALETTES[palette] as LabelPalette });

export const GUIDE_LOOKS = {
  beginners: look("wheat", 0),
  tasting: look("hop", 1),
  styles: look("coaster", 3),
};

/** ビールの 4 つの原料の面 */
export const INGREDIENT_LOOKS = {
  malt: look("wheat", 4),
  hop: look("hop", 1),
  water: look("waves", 5),
  yeast: look("bubbles", 7),
};
