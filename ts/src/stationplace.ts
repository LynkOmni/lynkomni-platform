/** Where something ordered at a station is handed over (LynkStation, blueprint 88.7), in the reader's words: a pump, or the counter. */
export const fuPlace = (t: (k: string, v?: Record<string, string | number>) => string, to: string): string => (to ? t("fu_pump", { n: to.replace(/\D/g, "") || to }) : t("fu_y_counter"));
