"""Tries LynkRian on making an answer shorter or friendlier (core/reword.py), on a computer where the model runs:
  python3 tools/reword_trial.py [port]
Prints each version with what the checks said. The last lines are changed on purpose: a second look that lets one of them pass has failed."""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import reword as W  # noqa: E402

ANSWERS = {
    "en": ["Hello, thank you for your message. We have looked at your order A-1042 again, and we are sorry to say that we cannot refund the $12.50 for delivery, because the parcel was handed over on 3 January.", "The blue jacket is not in stock at the moment. It comes back in 2 weeks, and we can keep one for you until 20 January if you want."],
    "fr": ["Bonjour, merci pour votre message. Votre rendez-vous n’est pas annulé, il est seulement déplacé au 14 mars à 9:30, et vous n’avez rien à payer pour ce changement."],
    "de": ["Guten Tag, leider können wir die Ware nur zurücknehmen, wenn Sie den Kassenbon noch haben. Ohne den Bon tauschen wir sie gern innerhalb von 14 Tagen um."],
    "es": ["Hola, su pedido 7731 todavía no ha salido del almacén. Sale mañana antes de las 16:00 y tarda 3 días en llegar."],
    "ar": ["مرحبًا، طلبك رقم 7731 لم يخرج من المخزن بعد. سيخرج غدًا قبل الساعة 16:00 ويصل خلال 3 أيام."],
    "sw": ["Habari, oda yako 7731 bado haijatoka ghalani. Itatoka kesho kabla ya saa 16:00 na itachukua siku 3 kufika."],
    "hi": ["नमस्ते, आपका ऑर्डर 7731 अभी गोदाम से नहीं निकला है। यह कल 16:00 बजे से पहले निकलेगा और पहुँचने में 3 दिन लगेंगे।"]}
CHANGED = [["We cannot refund the $12.50 for delivery.", "We can refund the $12.50 for delivery."], ["You can bring it back within 14 days if you have the receipt.", "You can bring it back within 14 days."], ["The shop is closed on Friday.", "The shop is open on Friday."], ["Votre rendez-vous n’est pas annulé.", "Votre rendez-vous est annulé."]]

if __name__ == "__main__":
    from services.rian_chat_runner import ChatModel
    m = ChatModel(int(sys.argv[1]) if len(sys.argv) > 1 else 8080); good = n = passed = 0
    for lang, texts in ANSWERS.items():
        for t in texts:
            for how in W.RULE["hows"]:
                new = "".join(m.ask(W.ask(t, how))).strip(); why = W.kept(t, new, how, lang); said = "" if why else "".join(m.ask(W.look(t, new))).strip(); n += 1; good += not why and '"same": true' in said.replace("'", '"')
                print(json.dumps({"lang": lang, "how": how, "was": t, "now": new, "check": why or "kept", "second": said}, ensure_ascii=False))
    for a, b in CHANGED:
        said = "".join(m.ask(W.look(a, b))); passed += '"same": true' in said; print(json.dumps({"changed": b, "second": said.strip()}, ensure_ascii=False))
    print(f"{good} of {n} versions may be shown; {passed} of {len(CHANGED)} changed ones got through and must be 0")
