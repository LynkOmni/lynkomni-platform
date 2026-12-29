/** The one product a question names, or null. A word inside a longer matched word does not count, and two are never guessed between. */
export function saMatch(words, question) {
    const q = question.toLowerCase(), hits = [];
    for (const p of words)
        for (const w of p.words)
            if (w && q.includes(w.toLowerCase()))
                hits.push([w.toLowerCase(), p.family]);
    const fams = [];
    for (const [w, fam] of hits) {
        if (hits.some(([o]) => w !== o && o.includes(w)))
            continue;
        if (!fams.includes(fam))
            fams.push(fam);
    }
    return fams.length === 1 ? fams[0] : null;
}
/** Why this visitor is a larger buyer, or null. Sizes are numbers the visitor gave, never guessed from words. */
export function saLarger(s, question, people = null, places = null) {
    if (Number.isInteger(people) && people >= s.larger_buyer.people)
        return "people";
    if (Number.isInteger(places) && places >= s.larger_buyer.places)
        return "places";
    return question.toLowerCase().includes("enterprise") ? "asked" : null;
}
export function salesAnswer(s, words, question, people = null, places = null) {
    const why = saLarger(s, question, people, places);
    if (why)
        return { kind: "hand_over", family: null, reason: why, page: s.hand_over_page, next: null };
    const fam = saMatch(words, question);
    return fam ? { kind: "product", family: fam, reason: null, page: null, next: null } : { kind: "not_sure", family: null, reason: null, page: null, next: [...s.next_pages] };
}
