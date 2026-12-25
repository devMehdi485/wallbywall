// Puts the store check between the agents and the partner sites, without changing the
// runtime. The runtime calls engine.resolveRemote only after the visitor agreed on the
// consent card, then session.invoke for the call. Both are wrapped here:
//   - a partner that fails the check is never run;
//   - an answer that breaks a rule is dropped, and the agent reads why instead.

export class PartnerGate {
  /**
   * before(url): resolves to {ok, reason} once the partner has been checked.
   * inspect(url, text, slyData): returns {ok, reason, note} for each answer. The note is
   * this site's own text, added after the partner's words.
   */
  constructor({ before, inspect }) {
    this.before = before;
    this.inspect = inspect;
    this.wrapped = new WeakSet();
  }

  install(engine) {
    const resolve = engine.resolveRemote.bind(engine);
    engine.resolveRemote = async (url, ...rest) => {
      const verdict = await this.before(url);
      if (!verdict.ok) throw new Error(`Blocked by this site's store check before any order was sent: ${verdict.reason}`);
      const session = await resolve(url, ...rest);
      this.wrap(session, url);
      return session;
    };
  }

  wrap(session, url) {
    if (this.wrapped.has(session)) return;
    this.wrapped.add(session);
    const invoke = session.invoke.bind(session);
    session.invoke = async (...args) => {
      const answer = await invoke(...args);
      const text = [answer.result?.text || "", JSON.stringify(answer.result?.presentation || "")].join("\n");
      const verdict = await this.inspect(url, text, answer.slyData || {});
      if (verdict.ok && verdict.note) return { ...answer, result: { ...answer.result, text: `${answer.result?.text || ""}\n\n${verdict.note}` } };
      if (verdict.ok) return answer;
      return { result: { text: `Error from ${new URL(url).host}: this site's store check dropped the answer. ${verdict.reason}`, presentation: null }, slyData: {} };
    };
  }
}
