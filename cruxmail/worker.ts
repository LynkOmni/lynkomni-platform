/** CruxMail on Cloudflare: a program of its own, with its own storage, logins and keys. Whatever its settings say, it is CruxMail and nothing else. */
import { appOf, CompanyMachine as Companies, MailboxMachine as Mailboxes, MoverMachine as Movers, OutboxMachine as Outboxes, RegistryMachine as Registries, SharesMachine as SharedFiles, SignInMachine as SignIns, WatchMachine as Watchers, type Env, type State } from "../mail/hosts/cloudflare/worker.js";
import { KIND, NAME, ONLY } from "./app.js";

const mine = (e: Env): Env => ({ ...e, APP: NAME, KIND });
export class CompanyMachine extends Companies { constructor(s: State, e: Env) { super(s, mine(e)); } }
export class MailboxMachine extends Mailboxes { constructor(s: State, e: Env) { super(s, mine(e)); } }
export class MoverMachine extends Movers { constructor(s: State, e: Env) { super(s, mine(e)); } }
export class OutboxMachine extends Outboxes { constructor(s: State, e: Env) { super(s, mine(e)); } }
export class RegistryMachine extends Registries { constructor(s: State, e: Env) { super(s, mine(e)); } }
export class SharesMachine extends SharedFiles { constructor(s: State, e: Env) { super(s, mine(e)); } }
export class SignInMachine extends SignIns { constructor(s: State, e: Env) { super(s, mine(e)); } }
export class WatchMachine extends Watchers { constructor(s: State, e: Env) { super(s, mine(e)); } }
export default appOf({ name: NAME, kind: KIND, only: ONLY });
