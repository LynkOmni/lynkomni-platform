import { newId } from "./emulator.js";
import { quickRating, rateUs } from "./peopleparts.js";
export class AfterPay {
    emit;
    surveyId = newId();
    deviceId = newId();
    afterPayment = true;
    constructor(emit) {
        this.emit = emit;
    }
    rate(n, way, language) {
        if (!this.afterPayment || !Number.isInteger(n) || n < 1 || n > 5)
            return false;
        this.emit("SurveyAnswered", { answer_id: newId(), survey_id: this.surveyId, version: 1, way, device_id: this.deviceId, language, answers: [{ q: "after_payment", number: n }] });
        return true;
    }
}
/** The rating on the customer's screen after a confirmed payment: buttons on a touch screen, the QR on a screen that only shows. */
export function afterPaymentRating(h, touch, chosen, t, icon) {
    if (!h.afterPayment)
        return "";
    return `<div class="ph-rate">${touch ? quickRating(t("ppl_rate_title"), chosen, t) : rateUs(icon, t)}</div>`;
}
