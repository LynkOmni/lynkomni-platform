/** The record of actions sorted into a few kinds a person can choose from, and the endings of files that can run something. */
export const KINDS: Record<string, string[]> = {
  signin: ["in.password", "in.second", "in.passkey", "in.first", "in.back", "me.device.out", "me.out.everywhere", "me.password", "me.codes", "me.way.remove", "me.back", "me.back.stop", "me.totp.finish", "me.key.finish", "run.person.reopen", "run.device.out"],
  people: ["run.person.new", "run.person.land", "run.person.add", "run.person.left", "run.details.set", "run.admin", "run.roles.save", "run.roles.drop", "run.roles.give"],
  access: ["run.access.give", "run.access.take", "help.give", "help.take", "cal.share", "copy", "files.link", "files.door", "run.follow", "run.record.file"],
  boxes: ["run.box.new", "run.box.add", "run.box.state", "run.alias.add", "run.alias.drop", "run.team.add", "run.team.members", "run.team.drop", "run.domain.add", "run.domain.look", "run.domain.drop", "run.catch_all", "run.step.add", "run.step.drop"],
  rules: ["rules.add", "rules.change", "rules.drop", "run.flows.save", "run.turns.set", "run.smart.set", "run.flows.drop", "run.keeping.save", "run.keeping.drop", "kept.over", "run.pull", "run.pull.back", "run.stops.set", "run.master.save", "run.sign_rules", "run.master.drop", "run.master.give", "many.start", "mail.work.make", "move.go", "move.undo", "run.must.send", "run.must.remind", "run.must.over", "run.must.file", "run.record.onward.set"], refused: ["refused"] };
/** The same list as the engine's own; mail/test/running.test.ts keeps them alike. */
export const RISKY = ["apk", "bat", "chm", "cmd", "com", "cpl", "dll", "dmg", "exe", "hta", "img", "iso", "jar", "js", "jse", "lnk", "msi", "msp", "pif", "pkg", "ps1", "reg", "scr", "vbe", "vbs", "vhd", "wsf"];
